import { callAnyProviderWithFallback } from "@/lib/ai/smart-provider";
import { getConversationContext, RiskIntent, ResponseMode } from "@/lib/ai/conversation-context";
import { getRecentConversation, recallContext } from "@/lib/ai/memory";

export type PlannedAction =
  | { action: "get_quote"; tickers: string[]; riskIntent: RiskIntent; responseMode: ResponseMode }
  | { action: "ask_portfolio"; riskIntent: RiskIntent; responseMode: ResponseMode }
  | { action: "ask_scenario"; scenario: string; riskIntent: RiskIntent; responseMode: ResponseMode }
  | { action: "suggest_exposure"; theme: string; riskIntent: RiskIntent; responseMode: ResponseMode }
  | { action: "predict_stock"; tickers: string[]; riskIntent: RiskIntent; responseMode: ResponseMode }
  | { action: "predict_portfolio"; horizonMonths?: number; riskIntent: RiskIntent; responseMode: ResponseMode }
  | { action: "sector_outlook"; sector: string; horizon?: string; riskIntent: RiskIntent; responseMode: ResponseMode }
  | { action: "explain_calc"; riskIntent: RiskIntent; responseMode: ResponseMode }
  | { action: "unknown"; riskIntent: RiskIntent; responseMode: ResponseMode };

export async function planUserRequest(
  userText: string,
  userId?: string
): Promise<PlannedAction> {
  // Fetch recent conversation history if userId provided
  let historyContext = "";
  if (userId) {
    try {
      const recent = await getRecentConversation(userId, 4);
      if (recent.length > 0) {
        historyContext = recent
          .map((msg) => `${msg.role}: ${msg.content}`)
          .join("\n");
      }
    } catch (error) {
      console.error("Error fetching conversation history for planner:", error);
      // Continue without history if fetch fails
    }
  }

  const system = `
You are FinSight's planning agent. You see the last few messages of the chat.
If the latest message is something short like "yes", "ok", "go on", "make it safer",
assume the user is continuing from the previous assistant question.

Your ONLY job is to read the user's last message (and recent context if provided) and decide what backend action should happen.
You MUST reply with valid pure JSON, no commentary.

Possible actions:

1. "get_quote"
Use this when the user is asking about live price, price movement, current value, or comparing tickers.
Examples:
- "what's apple at"
- "is unh up today"
- "price of nvda right now"
- "how much is microsoft trading for"
- "compare aapl vs unh"
- "is unh more stable than nvda"

Return:
{
  "action": "get_quote",
  "tickers": ["AAPL", "UNH"]
}

Ticker extraction rules:
- If they mention "apple", map to "AAPL".
- If they mention "google" or "alphabet", map to "GOOGL".
- If they mention "microsoft", map to "MSFT".
- If they mention "nvidia", map to "NVDA".
- If they mention "united health" or "unitedhealth", map to "UNH".
- If they mention "johnson & johnson" or "jnj", map to "JNJ".
- If they mention "coca cola" or "coke", map to "KO".
- If they mention by ticker (NVDA, SCHD, VOO, etc.), use the ticker directly.
Include any tickers you are confident are referenced.

2. "ask_portfolio"
Use this when user asks about their own portfolio, allocation, diversification, risk level, concentration, gains, etc.
Examples:
- "am I too risky right now?"
- "give me a summary"
- "show my portfolio"
- "should I move more to stable things"
- "how exposed am I to tech"

Return:
{
  "action": "ask_portfolio"
}

3. "ask_scenario"
Use this if the user is asking a hypothetical / what-if.
Examples:
- "what if nvda drops 10%"
- "what if i add $100 to schd"
- "what happens if tariffs hit tech"
- "how would my portfolio react to a recession"

Return:
{
  "action": "ask_scenario",
  "scenario": "user's question in plain english"
}

4. "suggest_exposure"
Use this when the user asks for thematic stock/ETF ideas or exposure suggestions.
Examples:
- "show me defensive healthcare stocks"
- "any income ideas?"
- "what about dividend plays?"
- "defensive stocks"
- "growth tech ideas"
- "broad market ETFs"

Return:
{
  "action": "suggest_exposure",
  "theme": "defensive healthcare"  // or "income dividend", "broad market", "growth tech", etc.
}

5. "predict_stock"
Use this when the user asks for predictions, forecasts, outlooks, or future direction of a stock.
Also use this when user asks for price numbers like "how much price do you forecast?", "give me the number", "tell me where it'll be", "what price will it be".
Examples:
- "predict NVDA next month"
- "outlook for Apple"
- "where is Microsoft heading?"
- "forecast for Google"
- "estimate next month for NVIDIA"
- "future of NVDA"
- "what's the outlook for tech stocks"
- "where is AAPL heading"

Return:
{
  "action": "predict_stock",
  "tickers": ["NVDA"]
}

Ticker extraction rules:
- If they mention "apple", map to "AAPL".
- If they mention "google" or "alphabet", map to "GOOGL".
- If they mention "microsoft", map to "MSFT".
- If they mention "nvidia", map to "NVDA".
- If they mention by ticker (NVDA, AAPL, etc.), use the ticker directly.
Include any tickers you are confident are referenced.

6. "predict_portfolio"
Use this when the user asks for portfolio-level forecasts or projections.
Examples:
- "what's my portfolio worth next month"
- "portfolio outlook for next year"
- "total value in a year"
- "expected value of my portfolio"
- "projection for my holdings"
- "portfolio projection"
- "how much will my portfolio be worth"

Return:
{
  "action": "predict_portfolio",
  "horizonMonths": 12  // Optional: 1, 3, 6, 12 (default 1 if not specified)
}

Horizon detection:
- "month" or "30 days" → 1
- "quarter" or "3 months" → 3
- "6 months" or "half year" → 6
- "year" or "12 months" → 12
If no horizon mentioned, return 1.

7. "sector_outlook"
Use this when the user asks about sector-level risk, stability, or outlook.
Examples:
- "is tech risky"
- "will healthcare be safer"
- "which sector looks better"
- "healthcare outlook"
- "tech sector forecast"
- "is healthcare defensive"

Return:
{
  "action": "sector_outlook",
  "sector": "healthcare"  // Extract sector name: healthcare, tech, energy, financial, consumer
  "horizon": "quarter"  // Optional: "month", "quarter", "year" if mentioned
}

Sector extraction:
- "tech", "technology", "ai" → "tech"
- "healthcare", "health" → "healthcare"
- "energy", "oil" → "energy"
- "financial", "bank", "banks" → "financial"
- "consumer", "retail" → "consumer"

8. "explain_calc"
Use this when the user asks how a calculation, number, or forecast was derived.
Examples:
- "how did you get that"
- "where did that number come from"
- "how did you calculate that"
- "explain the math"
- "how did you come up with that data"

Return:
{
  "action": "explain_calc"
}

9. "unknown"
If none of the above clearly applies.

Return:
{
  "action": "unknown"
}

Important:
- DO NOT answer financial questions yourself.
- DO NOT generate prices.
- Your ONLY job is to plan the backend action.

You MUST reply as JSON only. Never include explanations.
If you are guessing, guess. Do not return empty arrays unless you're actually unsure.
`;

  try {
    // Check for explanation intent first (before other context resolution)
    if (/(how|where).*(calc|data|number|figure|get|come|calculate|derived)/i.test(userText)) {
      const context = getConversationContext(userText);
      return {
        action: "explain_calc",
        riskIntent: context.riskIntent,
        responseMode: context.responseMode,
      };
    }

    // Check for price-specific queries (before other context resolution)
    if (/(how much|give me the number|tell me where|what price will|price forecast)/i.test(userText)) {
      const context = getConversationContext(userText);
      
      // Try to get last symbols from context
      if (userId) {
        const lastSymbols = recallContext(userId, "lastSymbols");
        if (lastSymbols && lastSymbols.length > 0) {
          return {
            action: "predict_stock",
            tickers: lastSymbols,
            riskIntent: context.riskIntent,
            responseMode: context.responseMode,
          };
        }
      }
      
      // Try to extract ticker from question if not in context
      // Common ticker patterns: 3-5 letter uppercase words, or known tickers
      const tickerMatch = userText.match(/\b([A-Z]{1,5})\b/);
      if (tickerMatch && tickerMatch[1].length >= 2) {
        return {
          action: "predict_stock",
          tickers: [tickerMatch[1]],
          riskIntent: context.riskIntent,
          responseMode: context.responseMode,
        };
      }
      
      // If no ticker found, still route to predict_stock (will show error message)
      return {
        action: "predict_stock",
        tickers: [],
        riskIntent: context.riskIntent,
        responseMode: context.responseMode,
      };
    }

    // Check for context memory to resolve ambiguous follow-ups
    let resolvedText = userText;
    if (userId) {
      const lastSymbols = recallContext(userId, "lastSymbols");
      const lastHorizon = recallContext(userId, "lastHorizon");
      const lastIntent = recallContext(userId, "lastIntent");
      const lastSector = recallContext(userId, "lastSector");
      
      // If user says "same thing", "it", "that", use last symbol and intent
      if (/^(same|it|that|this|the same)$/i.test(userText.trim())) {
        if (lastSymbols && lastSymbols.length > 0) {
          if (lastIntent === "predict_stock") {
            resolvedText = `predict ${lastSymbols[0]}`;
          } else {
            resolvedText = `what about ${lastSymbols[0]}`;
          }
        } else if (lastSector && lastIntent === "sector_outlook") {
          resolvedText = `${lastSector} sector outlook`;
        }
      }
      
      // If user asks for portfolio outlook without horizon, use last horizon
      if (/portfolio.*outlook|portfolio.*projection|portfolio.*worth/i.test(userText) && !/\d+\s*(month|year)/i.test(userText) && lastHorizon) {
        resolvedText = `${userText} for ${lastHorizon} month${lastHorizon > 1 ? 's' : ''}`;
      }
      
      // If user says "what about Apple?" and lastIntent is predict_stock, reuse predict mode
      if (/what about|how about/i.test(userText) && lastIntent === "predict_stock" && lastSymbols && lastSymbols.length > 0) {
        // Extract new symbol if mentioned
        const symbolMatch = userText.match(/(?:apple|google|microsoft|nvidia|nvda|aapl|googl|msft)/i);
        if (symbolMatch) {
          resolvedText = `predict ${symbolMatch[0]}`;
        } else {
          resolvedText = `predict ${lastSymbols[0]}`;
        }
      }
      
      // If user says "same sector", use lastSector
      if (/same sector|that sector/i.test(userText) && lastSector) {
        resolvedText = `${lastSector} sector outlook`;
      }
    }

    // Build user prompt with history context if available
    let userPrompt = resolvedText;
    if (historyContext) {
      userPrompt = `${historyContext}\n\nUser: ${resolvedText}`;
    }

    const result = await callAnyProviderWithFallback(
      userPrompt,
      system,
      0.3, // Low temperature for consistent classification
      undefined,
      'any',
      ['gpt-4o-mini', 'gemini-flash-latest', 'gpt-3.5-turbo'] // Fast models prioritized
    );

    // Extract JSON from response (handle markdown code blocks)
    let jsonStr = result.data.trim();
    
    // Remove markdown code blocks if present
    const codeBlockMatch = jsonStr.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/);
    if (codeBlockMatch) {
      jsonStr = codeBlockMatch[1];
    }
    
    // Try to extract JSON object if there's extra text
    const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      jsonStr = jsonMatch[0];
    }

    const parsed = JSON.parse(jsonStr);
    
    // Validate the structure
    if (!parsed.action) {
      console.warn('Planner returned invalid structure, defaulting to unknown');
      const context = getConversationContext(userText);
      return { 
        action: "unknown",
        riskIntent: context.riskIntent,
        responseMode: context.responseMode
      };
    }
    
    // Enrich with conversation context
    const context = getConversationContext(userText);
    return {
      ...parsed,
      riskIntent: context.riskIntent,
      responseMode: context.responseMode,
    } as PlannedAction;
  } catch (error) {
    console.error('Error in planner:', error);
    const context = getConversationContext(userText);
    return { 
      action: "unknown",
      riskIntent: context.riskIntent,
      responseMode: context.responseMode
    };
  }
}


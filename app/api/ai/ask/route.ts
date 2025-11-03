import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { generatePortfolioSnapshot } from '@/lib/portfolio/snapshot';
import { generateScenarioSnapshot } from '@/lib/portfolio/scenario';
import { marketDataProvider } from '@/lib/market/provider';
import { enrichPositionsWithQuotes } from '@/lib/portfolio/enrichment';
import { callAnyProviderWithFallback } from '@/lib/ai/smart-provider';
import { detectIntent } from '@/lib/ai/intent';
import { getMarketContext } from '@/lib/portfolio/marketContext';
import { AskRequest, AskResponse, PositionWithMetrics, ScenarioSnapshot } from '@/lib/portfolio/types';
import { candidates } from '@/lib/market/candidates';
import { getQuote, QuoteResult } from '@/lib/market/providers';
import { planUserRequest } from '@/lib/ai/planner';
import { thematicExposures, findTheme } from '@/lib/market/themes';
import { generateForecast } from '@/lib/ai/predictor';
import { getMacroContext } from '@/lib/market/macro';
import { estimateRange } from '@/lib/ai/forecast';
import { rememberContext, recallContext, LastCalc } from '@/lib/ai/memory';

function mapPurposeToCategory(purpose: string): "aggressive_growth" | "balance_risk" | "income_stability" {
  if (purpose === "long_term_growth" || purpose === "short_term_pop") {
    return "aggressive_growth";
  }
  if (purpose === "stability_income") {
    return "income_stability";
  }
  return "balance_risk";
}

function trimAnswer(answer: string): string {
  const lines = answer.split(/\n+/);
  // Keep first 6 paragraphs (non-empty lines)
  const nonEmptyLines = lines.filter(line => line.trim().length > 0);
  return nonEmptyLines.slice(0, 6).join("\n\n");
}

/**
 * Detect forecast horizon from text
 */
function detectHorizonFromText(text: string): number {
  const lower = text.toLowerCase();
  if (/\b(year|12\s*months?)\b/.test(lower)) return 12;
  if (/\b(6\s*months?|half\s*year)\b/.test(lower)) return 6;
  if (/\b(quarter|3\s*months?)\b/.test(lower)) return 3;
  if (/\b(month|30\s*days?)\b/.test(lower)) return 1;
  return 1; // Default to 1 month
}

// Sector → representative tickers mapping
const SECTOR_TICKERS: Record<string, string[]> = {
  "healthcare": ["UNH", "JNJ", "MRK", "PFE"],
  "tech": ["NVDA", "MSFT", "GOOGL", "AAPL"],
  "energy": ["XOM", "CVX", "SLB"],
  "financial": ["JPM", "BAC", "GS"],
  "consumer": ["KO", "PEP", "WMT"],
};

async function getDemoUser() {
  const user = await prisma.user.findUnique({
    where: { email: 'demo@finsight.app' },
  });
  
  if (!user) {
    return await prisma.user.create({
      data: {
        email: 'demo@finsight.app',
        name: 'Demo User',
        riskProfile: 'moderate',
        goalType: 'balanced',
        timeHorizon: 'long_term',
      },
    });
  }
  
  return user;
}

export async function POST(request: NextRequest) {
  try {
    const body: AskRequest = await request.json();
    const { question, scenarioOverrides, purpose } = body;

    // Validate question
    if (!question || typeof question !== 'string' || question.trim().length === 0) {
      return NextResponse.json(
        { error: 'Question is required' },
        { status: 400 }
      );
    }

    // Detect intent
    const intent = detectIntent(question);

    // Get current user
    const user = await getDemoUser();

    // Handle greetings and casual inputs with short response (no AI call needed)
    if (intent === "greeting" || intent === "casual") {
      const greetingResponse: AskResponse = {
        answer: "Hey 👋! I can walk you through your portfolio, run a 'what-if', or help you plan your next move. What do you want to explore?",
        model: "system",
        timestamp: new Date().toISOString(),
      };
      
      // Save to history
      await prisma.conversationEntry.create({
        data: {
          userId: user.id,
          question: question.trim(),
          answer: greetingResponse.answer,
          modelUsed: "system",
        },
      });
      
      return NextResponse.json(greetingResponse);
    }

    // Stage 1: Ask the planner what to do
    const plan = await planUserRequest(question, user.id);
    
    // Extract context (all PlannedAction types now have these)
    const riskIntent = plan.riskIntent;
    const responseMode = plan.responseMode;

    // Stage 2A: Handle get_quote action
    if (plan.action === "get_quote") {
      const tickers = plan.tickers || [];

      if (!tickers.length) {
        const emptyResponse: AskResponse = {
          answer: "Tell me which ticker (like AAPL or UNH) and I can pull the live price for you.",
          model: "system",
          timestamp: new Date().toISOString(),
        };
        
        await prisma.conversationEntry.create({
          data: {
            userId: user.id,
            question: question.trim(),
            answer: emptyResponse.answer,
            modelUsed: "system",
          },
        });
        
        return NextResponse.json(emptyResponse);
      }

      // Index proxy mapping for transparency
      const indexProxies: Record<string, { ticker: string; description: string }> = {
        "s&p 500": { ticker: "VOO", description: "tracks the S&P 500" },
        "spx": { ticker: "VOO", description: "tracks the S&P 500" },
        "$spx": { ticker: "VOO", description: "tracks the S&P 500" },
        "nasdaq": { ticker: "QQQ", description: "tracks the NASDAQ-100" },
        "$ndx": { ticker: "QQQ", description: "tracks the NASDAQ-100" },
        "dow": { ticker: "DIA", description: "tracks the Dow Jones" },
        "$dji": { ticker: "DIA", description: "tracks the Dow Jones" },
      };

      // Check for index queries and map to proxies
      const normalizedQuestion = question.toLowerCase();
      let indexProxyContext = "";
      const actualTickers: string[] = [];
      
      for (const ticker of tickers) {
        const normalizedTicker = ticker.toLowerCase();
        let foundProxy = false;
        
        for (const [indexKey, proxy] of Object.entries(indexProxies)) {
          if (normalizedTicker.includes(indexKey) || normalizedQuestion.includes(indexKey)) {
            actualTickers.push(proxy.ticker);
            indexProxyContext = `Note: The user asked about ${ticker}, but I don't have direct index data. I'm using ${proxy.ticker} (${proxy.description}) as a proxy. `;
            foundProxy = true;
            break;
          }
        }
        
        if (!foundProxy) {
          actualTickers.push(ticker);
        }
      }

      // Fetch live quotes for all mentioned tickers in parallel
      const quotes: Record<string, QuoteResult | { error: string }> = {};
      await Promise.all(
        actualTickers.map(async (ticker) => {
          try {
            quotes[ticker] = await getQuote(ticker);
          } catch (err: any) {
            quotes[ticker] = { error: err.message || "unavailable" };
          }
        })
      );

      // Get lightweight portfolio context for comparison
      let portfolioSnapshot;
      try {
        portfolioSnapshot = await generatePortfolioSnapshot(user.id);
      } catch {
        portfolioSnapshot = { positions: [], metrics: {} };
      }

      // Stage 3: Generate AI response with quotes
      const systemPrompt = `
You are FinSight, an AI market assistant.

Context:
- User risk intent: ${riskIntent}  // "aggressive" | "balanced" | "defensive"
- Desired answer length: ${responseMode}  // "short" | "medium" | "deep"
${indexProxyContext ? `- Index proxy note: ${indexProxyContext}` : ""}

You are given:
- quotes: live quote data for one or more tickers (symbol → { price, change, changePercent, provider } or { error })
- portfolioSnapshot: user's current portfolio composition and concentration

Your job:
${indexProxyContext ? `- IMPORTANT: ${indexProxyContext}Explain this clearly to the user when providing the quote.` : ""}
- For each ticker, say roughly where it's trading now ("around $X").
- If a ticker has an error, acknowledge you couldn't fetch it right now.
- If multiple tickers are present, compare their roles:
   - high-growth / concentrated risk vs.
   - more defensive / lower-volatility / more income-style
- If user seems to be asking "which is safer," talk about stability vs. upside. DO NOT promise future performance.

Tone matching:
- aggressive → They are okay with upside/volatility language. Focus on growth opportunities, not fear.
- balanced  → Keep it neutral, avoid assuming they're scared or need protection.
- defensive → Focus on stability and risk control, not hype or aggressive moves.

Length control:
- short   → 2-3 tight sentences. No bullets. No lecture. Just the facts.
- medium  → 3-6 sentences. You can add one follow-up question.
- deep    → Up to ~8 sentences or short bullets if helpful.

Diversification rules:
- Do NOT automatically lecture about diversification unless:
  - riskIntent is "defensive", OR
  - the user asked how to protect, stay safe, reduce risk, or what to do next.
- Avoid sounding repetitive/advertising.
- It's annoying for the user if you repeat the same ETF list every time.

Do NOT make up numbers. ONLY use what's in 'quotes'.
If you cannot get a price for a ticker, just say you're unable to pull live data for that one right now.

Always end with: "Not investment advice."
`;

      const userForLLM = `
User asked: ${question}
User risk intent: ${riskIntent}
Desired response mode: ${responseMode}

quotes = ${JSON.stringify(quotes, null, 2)}

portfolioSnapshot = ${JSON.stringify(portfolioSnapshot, null, 2)}
`;

      const result = await callAnyProviderWithFallback(
        userForLLM,
        systemPrompt,
        0.7,
        undefined,
        'openai',
        ['gpt-4o-mini', 'gpt-3.5-turbo', 'gemini-pro-latest']
      );

      const answer = result.data.trim();
      const modelUsed = result.modelUsed;

      // Save to history
      await prisma.conversationEntry.create({
        data: {
          userId: user.id,
          question: question.trim(),
          answer,
          modelUsed,
        },
      });

      return NextResponse.json({
        answer,
        model: modelUsed,
        timestamp: new Date().toISOString(),
      } as AskResponse);
    }

    // Generate base portfolio snapshot for portfolio/scenario actions
    let baseSnapshot;
    try {
      baseSnapshot = await generatePortfolioSnapshot(user.id);
    } catch (snapshotError) {
      console.error('Error generating portfolio snapshot:', snapshotError);
      return NextResponse.json(
        { error: 'Unable to generate portfolio snapshot. Please ensure you have positions in your portfolio.' },
        { status: 500 }
      );
    }

    // Get user preferences
    const riskProfile = user.riskProfile || 'moderate';
    const goalType = user.goalType || 'balanced';

    // Extract and validate purpose field
    const validPurposes = ['long_term_growth', 'short_term_pop', 'stability_income', 'not_sure'];
    const validatedPurpose = purpose && validPurposes.includes(purpose) ? purpose : 'not_sure';

    // Determine context depth based on question length and intent
    const questionWords = question.trim().split(/\s+/).length;
    let contextDepth: "light" | "full" = "light";
    if (questionWords > 8 || intent === "portfolio_question" || intent === "scenario_question") {
      contextDepth = "full";
    }

    // Get market context (strategy buckets)
    const marketContext = getMarketContext();

    // Build aiPayload structure
    const aiPayload: {
      userProfile: { riskProfile: string; goalType: string; purpose: string };
      portfolioSnapshot: typeof baseSnapshot;
      scenarioSnapshot?: ScenarioSnapshot | null;
      marketContext: typeof marketContext;
      candidates?: Array<{
        symbol: string;
        name: string;
        sector: string;
        category: string;
        price?: number | null;
        provider?: string | null;
        change?: number;
        changePercent?: string;
      }>;
    } = {
      userProfile: {
        riskProfile,
        goalType,
        purpose: validatedPurpose,
      },
      portfolioSnapshot: baseSnapshot,
      marketContext,
    };

    // Select and enrich candidates based on user purpose
    const category = mapPurposeToCategory(validatedPurpose);
    const relevant = candidates.filter(c => c.category === category);
    try {
      const detailed = await Promise.all(
        relevant.map(async c => {
          try {
            const q = await getQuote(c.symbol);
            return { ...c, ...q };
          } catch {
            return { ...c, price: null, provider: null };
          }
        })
      );
      aiPayload.candidates = detailed;
    } catch (error) {
      // If all candidate fetching fails, continue without candidates
      console.error('Error fetching candidate quotes:', error);
      aiPayload.candidates = relevant.map(c => ({ ...c, price: null, provider: null }));
    }

    // If scenario overrides exist, generate scenario snapshot and add to aiPayload
    let scenarioSnapshot: ScenarioSnapshot | null = null;
    if (scenarioOverrides && Object.keys(scenarioOverrides).length > 0) {
      try {
        // Fetch enriched positions for scenario calculation
        const positions = await prisma.position.findMany({
          where: { userId: user.id },
        });

        if (positions.length === 0) {
          return NextResponse.json(
            { error: 'Cannot run scenario: no positions found in portfolio.' },
            { status: 400 }
          );
        }

        const enrichedPositions = await enrichPositionsWithQuotes(
          positions as PositionWithMetrics[],
          (ticker) => marketDataProvider.getQuote(ticker)
        );

        scenarioSnapshot = generateScenarioSnapshot(baseSnapshot, enrichedPositions, scenarioOverrides);
        aiPayload.scenarioSnapshot = scenarioSnapshot;
      } catch (scenarioError) {
        console.error('Error generating scenario snapshot:', scenarioError);
        return NextResponse.json(
          { error: 'Unable to generate scenario snapshot.' },
          { status: 500 }
        );
      }
    }

    // Build AI prompt based on intent
    let systemPrompt: string;
    let userPrompt: string;

    // Stage 2B: Handle ask_portfolio action
    if (plan.action === "ask_portfolio") {
      // Fetch macro context for portfolio analysis
      let macroContext;
      try {
        macroContext = await getMacroContext();
      } catch (err) {
        console.error("Error fetching macro context for portfolio:", err);
        macroContext = null;
      }

      // Check if user explicitly asked for protection/stability or if risk intent is defensive
      const hasProtectiveLanguage = /protect|safe|stabil|defensive|secure|reduce risk|lower risk/i.test(question);
      const isDefensiveIntent = plan.riskIntent === "defensive";
      
      // If user hasn't indicated protective intent and isn't in defensive mode,
      // ask for clarification before diving into recommendations
      if (!hasProtectiveLanguage && !isDefensiveIntent && !question.toLowerCase().includes("summary") && !question.toLowerCase().includes("show")) {
        const clarificationResponse: AskResponse = {
          answer: "You're seeing strong gains driven mostly by your tech exposure. Do you want to lock some in for stability, or stay aggressive and keep chasing upside?\n\nNot investment advice.",
          model: "system",
          timestamp: new Date().toISOString(),
        };
        
        await prisma.conversationEntry.create({
          data: {
            userId: user.id,
            question: question.trim(),
            answer: clarificationResponse.answer,
            modelUsed: "system",
          },
        });
        
        return NextResponse.json(clarificationResponse);
      }
      
      // Build macro context string for prompt
      const macroContextStr = macroContext
        ? `
Current macro environment:
- Rate policy: ${macroContext.rates} (dovish/hawkish/neutral)
- Inflation: ${macroContext.inflation} (easing/rising/steady)
- Context: ${macroContext.summary.substring(0, 200)}

Consider this macro environment when discussing potential portfolio impacts.`
        : "";
      
      // Use existing portfolio analysis logic with ticker suggestions
      systemPrompt = `You are FinSight, an AI Market Assistant that suggests investments based on live data and the user's goal.
${macroContextStr}

Context:
- User risk intent: ${riskIntent}  // "aggressive" | "balanced" | "defensive"
- Desired answer length: ${responseMode}  // "short" | "medium" | "deep"

You MAY discuss only tickers provided in candidates[]. Do not invent others or predict prices.
For each candidate, summarize briefly:
• Name and symbol
• Why it fits the user's goal (growth / balance / stability)
• Notable trait (price, dividend, or volatility)
• A short risk note

Tone matching:
- aggressive → They are okay with upside/volatility language. Focus on growth opportunities, not fear. Do NOT push defensive/ETF balance unless they explicitly ask.
- balanced  → Keep it neutral, avoid assuming they're scared or need protection.
- defensive → Focus on stability and risk control, not hype or aggressive moves. ETF diversification is appropriate here.

Length control:
- short   → 2-3 tight sentences. No bullets. No lecture. Just the facts.
- medium  → 3-6 sentences. You can add one follow-up question.
- deep    → Up to ~8 sentences or short bullets if helpful.

Diversification rules (CRITICAL):
- Do NOT automatically push "diversify into ETFs" or "move to stable things" unless:
  - riskIntent is "defensive", OR
  - the user explicitly asked "what should I do" / "how do I protect" / "reduce risk" / "how can I stay safe"
- If the user sounds aggressive (wants upside, growth, fast gains), do NOT force balance/safety talk.
- Avoid sounding repetitive/advertising.
- It's annoying for the user if you repeat the same ETF list every time.
- Only propose portfolio tweaks when the user asks for help or indicates concern.

Never repeat the entire portfolio each time unless explicitly requested.
Ask follow-ups to keep conversation flowing, but match their tone.

⚠️ AI Market Assistant – Educational analysis only, not guaranteed returns or personalized advice.`;

      userPrompt = `aiPayload:
${JSON.stringify(aiPayload, null, 2)}

contextDepth: ${contextDepth}
User risk intent: ${riskIntent}
Desired response mode: ${responseMode}
${macroContext ? `Macro context: Rate policy ${macroContext.rates}, Inflation ${macroContext.inflation}` : ''}

Question: ${question}`;
    }
    // Stage 2C: Handle suggest_exposure action
    else if (plan.action === "suggest_exposure") {
      const theme = plan.theme || "";
      const matchedTheme = findTheme(theme);
      
      if (!matchedTheme || !thematicExposures[matchedTheme]) {
        const errorResponse: AskResponse = {
          answer: "I can help with defensive healthcare, income dividend, broad market, or growth tech exposures. Which one interests you?",
          model: "system",
          timestamp: new Date().toISOString(),
        };
        
        await prisma.conversationEntry.create({
          data: {
            userId: user.id,
            question: question.trim(),
            answer: errorResponse.answer,
            modelUsed: "system",
          },
        });
        
        return NextResponse.json(errorResponse);
      }
      
      const tickers = thematicExposures[matchedTheme];
      
      // Fetch live quotes for all tickers in parallel
      const quotes: Record<string, QuoteResult | { error: string }> = {};
      await Promise.all(
        tickers.map(async (ticker) => {
          try {
            quotes[ticker] = await getQuote(ticker);
          } catch (err: any) {
            quotes[ticker] = { error: err.message || "unavailable" };
          }
        })
      );
      
      // Generate AI response with theme context
      systemPrompt = `You are FinSight, an AI portfolio coach.

Context:
- User risk intent: ${riskIntent}  // "aggressive" | "balanced" | "defensive"
- Desired answer length: ${responseMode}  // "short" | "medium" | "deep"
- Theme requested: ${matchedTheme}

The user asked for exposures matching "${matchedTheme}".

You are given:
- quotes: live quote data for tickers in this theme (symbol → { price, change, changePercent, provider } or { error })

Your job:
- Use the provided quote data.
- Speak conversationally, not as an ad.
- Mention 2–3 examples, explain their general role.
- Offer to pull live pricing or run a 'what if'.

Tone matching:
- aggressive → They are okay with upside/volatility language.
- balanced  → Keep it neutral.
- defensive → Focus on stability and risk control.

Length control:
- short   → 2-3 tight sentences. No bullets.
- medium  → 3-6 sentences. You can add one follow-up question.
- deep    → Up to ~8 sentences or short bullets if helpful.

Do NOT make up numbers. ONLY use what's in 'quotes'.
If you cannot get a price for a ticker, just say you're unable to pull live data for that one right now.

Always end with: "Not investment advice."
`;

      const userForLLM = `
User asked: ${question}
User risk intent: ${riskIntent}
Desired response mode: ${responseMode}
Theme: ${matchedTheme}

quotes = ${JSON.stringify(quotes, null, 2)}
`;

      const result = await callAnyProviderWithFallback(
        userForLLM,
        systemPrompt,
        0.7,
        undefined,
        'openai',
        ['gpt-4o-mini', 'gpt-3.5-turbo', 'gemini-pro-latest']
      );

      const answer = result.data.trim();
      const modelUsed = result.modelUsed;

      // Save to history
      await prisma.conversationEntry.create({
        data: {
          userId: user.id,
          question: question.trim(),
          answer,
          modelUsed,
        },
      });

      // Store context
      rememberContext(user.id, "lastSymbols", tickers);
      rememberContext(user.id, "lastSector", matchedTheme);

      return NextResponse.json({
        answer,
        model: modelUsed,
        timestamp: new Date().toISOString(),
      } as AskResponse);
    }
    // Stage 2C.5: Handle sector_outlook action
    else if (plan.action === "sector_outlook") {
      const sector = plan.sector || "";
      const horizon = plan.horizon || "quarter";
      
      // Map sector name to tickers
      const normalizedSector = sector.toLowerCase();
      let tickers: string[] = [];
      let sectorKey = "";
      
      if (normalizedSector.includes("healthcare") || normalizedSector.includes("health")) {
        tickers = SECTOR_TICKERS.healthcare;
        sectorKey = "healthcare";
      } else if (normalizedSector.includes("tech") || normalizedSector.includes("technology") || normalizedSector.includes("ai")) {
        tickers = SECTOR_TICKERS.tech;
        sectorKey = "tech";
      } else if (normalizedSector.includes("energy") || normalizedSector.includes("oil")) {
        tickers = SECTOR_TICKERS.energy;
        sectorKey = "energy";
      } else if (normalizedSector.includes("financial") || normalizedSector.includes("bank")) {
        tickers = SECTOR_TICKERS.financial;
        sectorKey = "financial";
      } else if (normalizedSector.includes("consumer") || normalizedSector.includes("retail")) {
        tickers = SECTOR_TICKERS.consumer;
        sectorKey = "consumer";
      } else {
        // Default to tech if unknown
        tickers = SECTOR_TICKERS.tech;
        sectorKey = "tech";
      }

      if (tickers.length === 0) {
        const errorResponse: AskResponse = {
          answer: "I can analyze healthcare, tech, energy, financial, or consumer sectors. Which one interests you?",
          model: "system",
          timestamp: new Date().toISOString(),
        };

        await prisma.conversationEntry.create({
          data: {
            userId: user.id,
            question: question.trim(),
            answer: errorResponse.answer,
            modelUsed: "system",
          },
        });

        return NextResponse.json(errorResponse);
      }

      // Fetch historical data for sector tickers and S&P 500 (VOO) for comparison
      const { getHistorical } = await import("@/lib/market/history");
      
      const sectorVolatilities: number[] = [];
      const sp500Hist = await getHistorical("VOO");
      
      // Calculate sector volatility (average across tickers)
      for (const ticker of tickers.slice(0, 3)) { // Use first 3 tickers to avoid too many API calls
        try {
          const hist = await getHistorical(ticker);
          if (hist && hist.prices && hist.prices.length >= 30) {
            const prices = hist.prices.slice(-30); // Last 30 days
            const returns = prices.slice(1).map((p, i) => Math.log(p / prices[i]));
            const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
            const variance = returns.map(r => (r - mean) ** 2).reduce((a, b) => a + b, 0) / (returns.length - 1);
            const std = Math.sqrt(variance);
            const vol = std * Math.sqrt(252); // Annualized
            sectorVolatilities.push(vol);
          }
        } catch (err) {
          console.error(`Error fetching historical for ${ticker}:`, err);
        }
      }

      const avgSectorVol = sectorVolatilities.length > 0
        ? sectorVolatilities.reduce((a, b) => a + b, 0) / sectorVolatilities.length
        : 0.2; // Default if calculation fails

      // Calculate S&P 500 volatility for comparison
      let sp500Vol = 0.15; // Default
      if (sp500Hist && sp500Hist.prices && sp500Hist.prices.length >= 30) {
        const prices = sp500Hist.prices.slice(-30);
        const returns = prices.slice(1).map((p, i) => Math.log(p / prices[i]));
        const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
        const variance = returns.map(r => (r - mean) ** 2).reduce((a, b) => a + b, 0) / (returns.length - 1);
        const std = Math.sqrt(variance);
        sp500Vol = std * Math.sqrt(252);
      }

      // Label sector
      const isDefensive = avgSectorVol < sp500Vol;
      const label = isDefensive ? "defensive" : "aggressive";

      systemPrompt = `You are FinSight, an AI sector analyst.

Context:
- User risk intent: ${riskIntent}  // "aggressive" | "balanced" | "defensive"
- Desired answer length: ${responseMode}  // "short" | "medium" | "deep"
- Sector: ${sectorKey}
- Horizon: ${horizon}

Given:
- Sector tickers analyzed: ${tickers.slice(0, 3).join(", ")}
- Sector volatility: ${(avgSectorVol * 100).toFixed(1)}% (annualized)
- S&P 500 volatility: ${(sp500Vol * 100).toFixed(1)}% (annualized)
- Sector label: ${label} (${isDefensive ? "lower" : "higher"} volatility than market)

Your job:
- Provide a 3-5 sentence outlook for the ${sectorKey} sector
- Compare sector volatility vs. S&P 500 (${(avgSectorVol * 100).toFixed(1)}% vs. ${(sp500Vol * 100).toFixed(1)}%)
- Label it as ${label} based on volatility
- Brief ${horizon} outlook: whether it acts as a buffer or offers growth upside
- Example: "Healthcare stocks like UNH and JNJ have traded in a tighter band than AI tech recently, suggesting defensive stability for this ${horizon}."

Tone matching:
- aggressive → They are okay with upside/volatility language.
- balanced  → Keep it neutral and balanced.
- defensive → Focus on stability and risk control.

Length control:
- short   → 2-3 tight sentences.
- medium  → 3-5 sentences.
- deep    → 5-8 sentences with detailed breakdown.

Always end with: "Not investment advice."
`;

      userPrompt = `
User asked: ${question}
User risk intent: ${riskIntent}
Desired response mode: ${responseMode}
Sector: ${sectorKey}
Horizon: ${horizon}

Sector analysis:
- Tickers: ${tickers.slice(0, 3).join(", ")}
- Average volatility: ${(avgSectorVol * 100).toFixed(1)}%
- S&P 500 volatility: ${(sp500Vol * 100).toFixed(1)}%
- Comparison: ${avgSectorVol < sp500Vol ? "Lower volatility (defensive)" : "Higher volatility (aggressive)"}
`;

      const result = await callAnyProviderWithFallback(
        userPrompt,
        systemPrompt,
        0.7,
        undefined,
        'openai',
        ['gpt-4o-mini', 'gpt-3.5-turbo', 'gemini-pro-latest']
      );

      const answer = result.data.trim();
      const modelUsed = result.modelUsed;

      // Store context
      rememberContext(user.id, "lastSector", sectorKey);
      rememberContext(user.id, "lastIntent", "sector_outlook");

      // Store lastCalc for explanation follow-ups
      const horizonLabel: "1m" | "12m" | "quarter" = 
        horizon === "month" || horizon === "1 month" ? "1m" :
        horizon === "year" || horizon === "12 months" ? "12m" :
        "quarter";
      
      const lastCalc: LastCalc = {
        type: "sector_outlook",
        symbols: tickers.slice(0, 3),
        horizon: horizonLabel,
        stats: {
          drift: 0, // Not applicable for sector outlook
          vol: avgSectorVol * 100, // Convert to percentage
          samples: sectorVolatilities.length > 0 ? sectorVolatilities.length * 30 : 60, // Rough estimate
          rangeLowPct: -10, // Placeholder, not used for sector
          rangeHighPct: 10, // Placeholder, not used for sector
          sp500Vol: sp500Vol * 100, // Convert to percentage
          sectorVol: avgSectorVol * 100, // Convert to percentage
        },
      };
      rememberContext(user.id, "lastCalc", lastCalc);

      // Save to history
      await prisma.conversationEntry.create({
        data: {
          userId: user.id,
          question: question.trim(),
          answer,
          modelUsed,
        },
      });

      return NextResponse.json({
        answer,
        model: modelUsed,
        timestamp: new Date().toISOString(),
      } as AskResponse);
    }
    // Stage 2D: Handle predict_stock action
    else if (plan.action === "predict_stock") {
      const tickers = plan.tickers || [];

      if (!tickers.length) {
        const emptyResponse: AskResponse = {
          answer: "Tell me which stock (like NVDA or AAPL) and I can provide a directional forecast.",
          model: "system",
          timestamp: new Date().toISOString(),
        };
        
        await prisma.conversationEntry.create({
          data: {
            userId: user.id,
            question: question.trim(),
            answer: emptyResponse.answer,
            modelUsed: "system",
          },
        });
        
        return NextResponse.json(emptyResponse);
      }

      // Generate forecast for the first ticker (handle multiple later if needed)
      const ticker = tickers[0];
      const horizonMonths = detectHorizonFromText(question);
      
      // Store context for follow-up questions
      rememberContext(user.id, "lastSymbols", tickers);
      rememberContext(user.id, "lastHorizon", horizonMonths);

      const [forecast, range, quote] = await Promise.all([
        generateForecast(ticker).catch(() => null),
        estimateRange(ticker, horizonMonths).catch(() => null),
        getQuote(ticker).catch(() => null),
      ]);

      if (!forecast || !quote) {
        const errorResponse: AskResponse = {
          answer: `Unable to generate forecast for ${ticker} right now. Please try again later.`,
          model: "system",
          timestamp: new Date().toISOString(),
        };
        
        await prisma.conversationEntry.create({
          data: {
            userId: user.id,
            question: question.trim(),
            answer: errorResponse.answer,
            modelUsed: "system",
          },
        });
        
        return NextResponse.json(errorResponse);
      }

      // Generate human-readable summary in code (not via AI)
      let answer = "";
      let debugCalc = null;
      
      if (range && quote) {
        // Calculate dollar bands
        const currentPrice = quote.price;
        const lowDollar = (currentPrice * range.rangeLow).toFixed(2);
        const highDollar = (currentPrice * range.rangeHigh).toFixed(2);
        const midDollar = ((Number(lowDollar) + Number(highDollar)) / 2).toFixed(2);
        
        // Build human-readable summary
        const horizonLabel = 
          horizonMonths === 1 ? "month" :
          horizonMonths === 12 ? "year" :
          horizonMonths === 3 ? "quarter" :
          horizonMonths === 6 ? "6 months" :
          `${horizonMonths} months`;
        
        answer = `Over the next ${horizonLabel}, a typical range for ${forecast.symbol} is about ${range.lowPct}% to ${range.highPct}%.
If it's around $${currentPrice.toFixed(2)} now, that means roughly $${lowDollar} to $${highDollar}.
The middle of that range is around $${midDollar}.
This isn't a guarantee — it's based on how this stock has actually moved recently when things are "normal."`;

        // Build debugCalc metadata with all required fields
        const horizonLabelCalc: "1m" | "12m" | "quarter" = 
          horizonMonths === 1 ? "1m" :
          horizonMonths === 12 ? "12m" :
          "quarter";
        
        debugCalc = {
          type: "forecast_stock",
          symbol: ticker,
          horizon: horizonLabelCalc,
          drift: range.calcMeta.drift,
          vol: range.calcMeta.vol,
          samples: range.calcMeta.samples,
          lowPct: parseFloat(range.lowPct),
          highPct: parseFloat(range.highPct),
          method: "60-day log-return GBM, ~90% band",
        };
      } else if (quote && forecast) {
        // Fallback: provide basic price info and directional forecast if range calculation fails
        const currentPrice = quote.price;
        const horizonLabel = 
          horizonMonths === 1 ? "month" :
          horizonMonths === 12 ? "year" :
          horizonMonths === 3 ? "quarter" :
          horizonMonths === 6 ? "6 months" :
          `${horizonMonths} months`;
        
        let directionHint = "";
        if (forecast.historicalChange30d !== undefined) {
          if (forecast.historicalChange30d > 5) {
            directionHint = `It's been trending up recently (+${forecast.historicalChange30d.toFixed(1)}% over the past month), so there's momentum, but past performance doesn't guarantee future results.`;
          } else if (forecast.historicalChange30d < -5) {
            directionHint = `It's been down recently (${forecast.historicalChange30d.toFixed(1)}% over the past month), so there may be some volatility ahead.`;
          } else {
            directionHint = `It's been relatively stable recently (${forecast.historicalChange30d > 0 ? '+' : ''}${forecast.historicalChange30d.toFixed(1)}% over the past month).`;
          }
        }
        
        answer = `${forecast.symbol} is currently trading around $${currentPrice.toFixed(2)}.
${directionHint || `For the next ${horizonLabel}, I'd need more historical data to give you a reliable range.`}
This isn't investment advice — just a snapshot based on available data.`;
      } else {
        answer = `Unable to generate forecast for ${ticker} right now. Please try again later.`;
      }
      
      const modelUsed = "system";

      // Store context
      rememberContext(user.id, "lastSymbols", tickers);
      rememberContext(user.id, "lastHorizon", horizonMonths);
      rememberContext(user.id, "lastIntent", "predict_stock");

      // Store lastCalc for explanation follow-ups
      if (range && quote) {
        const horizonLabel: "1m" | "12m" | "quarter" = 
          horizonMonths === 1 ? "1m" :
          horizonMonths === 12 ? "12m" :
          "quarter";
        
        const lastCalc: LastCalc = {
          type: "forecast_stock",
          symbols: [ticker],
          horizon: horizonLabel,
          stats: {
            drift: range.calcMeta.drift * 100, // Convert to percentage
            vol: range.calcMeta.vol * 100, // Convert to percentage
            samples: range.calcMeta.samples,
            rangeLowPct: parseFloat(range.lowPct),
            rangeHighPct: parseFloat(range.highPct),
            midpointDollar: quote.price * ((range.rangeLow + range.rangeHigh) / 2),
          },
        };
        rememberContext(user.id, "lastCalc", lastCalc);
      }

      // Save to history
      await prisma.conversationEntry.create({
        data: {
          userId: user.id,
          question: question.trim(),
          answer,
          modelUsed,
        },
      });

      return NextResponse.json({
        answer,
        model: modelUsed,
        timestamp: new Date().toISOString(),
        ...(debugCalc && { debugCalc }),
      } as AskResponse);
    }
    // Stage 2E: Handle ask_scenario action
    else if (plan.action === "ask_scenario") {
      // Fetch macro context for scenario analysis
      let macroContext;
      try {
        macroContext = await getMacroContext();
      } catch (err) {
        console.error("Error fetching macro context for scenario:", err);
        macroContext = null;
      }

      // Build macro context string for prompt
      const macroContextStr = macroContext
        ? `
Current macro environment:
- Rate policy: ${macroContext.rates} (dovish/hawkish/neutral)
- Inflation: ${macroContext.inflation} (easing/rising/steady)
- Context: ${macroContext.summary.substring(0, 200)}

Consider this macro environment when analyzing scenario impacts.`
        : "";

      // Use existing scenario analysis logic
      systemPrompt = `You are FinSight, an AI Market Assistant that suggests investments based on live data and the user's goal.
${macroContextStr}

Context:
- User risk intent: ${riskIntent}  // "aggressive" | "balanced" | "defensive"
- Desired answer length: ${responseMode}  // "short" | "medium" | "deep"

You MAY discuss only tickers provided in candidates[]. Do not invent others or predict prices.
For each candidate, summarize briefly:
• Name and symbol
• Why it fits the user's goal (growth / balance / stability)
• Notable trait (price, dividend, or volatility)
• A short risk note

Tone matching:
- aggressive → They are okay with upside/volatility language. Focus on growth opportunities, not fear. Do NOT push defensive/ETF balance unless they explicitly ask.
- balanced  → Keep it neutral, avoid assuming they're scared or need protection.
- defensive → Focus on stability and risk control, not hype or aggressive moves. ETF diversification is appropriate here.

Length control:
- short   → 2-3 tight sentences. No bullets. No lecture. Just the scenario impact.
- medium  → 3-6 sentences. You can add one follow-up question.
- deep    → Up to ~8 sentences or short bullets if helpful.

Diversification rules (CRITICAL):
- Do NOT automatically suggest protective moves (like moving to ETFs) unless:
  - riskIntent is "defensive", OR
  - the user explicitly asked how to protect, stay safe, reduce risk, or what to do next.
- If the user sounds aggressive, do NOT force safety/balance talk in scenario responses.
- Only suggest protective hedging if defensive mode or user explicitly asks.

Never repeat the entire portfolio each time unless explicitly requested.
Ask follow-ups to keep conversation flowing, but match their tone.

⚠️ AI Market Assistant – Educational analysis only, not guaranteed returns or personalized advice.`;

      userPrompt = `aiPayload:
${JSON.stringify(aiPayload, null, 2)}

contextDepth: ${contextDepth}
User risk intent: ${riskIntent}
Desired response mode: ${responseMode}
${macroContext ? `Macro context: Rate policy ${macroContext.rates}, Inflation ${macroContext.inflation}` : ''}

Scenario: ${plan.scenario}
      Question: ${question}`;
    }
    // Stage 2E: Handle predict_portfolio action
    else if (plan.action === "predict_portfolio") {
      const horizonMonths = plan.horizonMonths || detectHorizonFromText(question) || 1;
      
      // Store context
      rememberContext(user.id, "lastHorizon", horizonMonths);

      // Generate portfolio snapshot
      let portfolioSnapshot;
      try {
        portfolioSnapshot = await generatePortfolioSnapshot(user.id);
      } catch (snapshotError) {
        console.error('Error generating portfolio snapshot:', snapshotError);
        return NextResponse.json(
          { error: 'Unable to generate portfolio snapshot. Please ensure you have positions in your portfolio.' },
          { status: 500 }
        );
      }

      if (portfolioSnapshot.positionCount === 0) {
        const emptyResponse: AskResponse = {
          answer: "I can project your portfolio's value, but you need to add positions first. Use the dashboard to add your holdings.",
          model: "system",
          timestamp: new Date().toISOString(),
        };
        
        await prisma.conversationEntry.create({
          data: {
            userId: user.id,
            question: question.trim(),
            answer: emptyResponse.answer,
            modelUsed: "system",
          },
        });
        
        return NextResponse.json(emptyResponse);
      }

      // Fetch positions and calculate ranges for each holding
      const positions = await prisma.position.findMany({
        where: { userId: user.id },
      });

      if (positions.length === 0) {
        return NextResponse.json(
          { error: 'No positions found in portfolio.' },
          { status: 400 }
        );
      }

      const enrichedPositions = await enrichPositionsWithQuotes(
        positions as PositionWithMetrics[],
        (ticker) => marketDataProvider.getQuote(ticker)
      );

      // Calculate ranges for each holding
      const holdingRanges: Array<{
        ticker: string;
        currentValue: number;
        weightPct: number;
        rangeLow: number;
        rangeHigh: number;
        expReturn: number;
        lowPct: string;
        highPct: string;
        drift?: number;
        vol?: number;
        samples?: number;
      }> = [];

      let portfolioLow = 0;
      let portfolioExpected = 0;
      let portfolioHigh = 0;
      const aggregatedDrifts: number[] = [];
      const aggregatedVols: number[] = [];
      const aggregatedSamples: number[] = [];

      for (const position of enrichedPositions) {
        const currentValue = position.marketValue || position.costBasisValue || 0;
        if (currentValue === 0) continue;

        const weightPct = portfolioSnapshot.totalMarketValue > 0
          ? (currentValue / portfolioSnapshot.totalMarketValue) * 100
          : 0;

        try {
          const range = await estimateRange(position.ticker, horizonMonths);
          
          if (range) {
            const lowValue = currentValue * range.rangeLow;
            const expectedValue = currentValue * range.expReturn;
            const highValue = currentValue * range.rangeHigh;

            portfolioLow += lowValue;
            portfolioExpected += expectedValue;
            portfolioHigh += highValue;

            holdingRanges.push({
              ticker: position.ticker,
              currentValue,
              weightPct,
              rangeLow: lowValue,
              rangeHigh: highValue,
              expReturn: expectedValue,
              lowPct: range.lowPct,
              highPct: range.highPct,
              drift: range.calcMeta.drift,
              vol: range.calcMeta.vol,
              samples: range.calcMeta.samples,
            });
            
            // Collect for aggregation (weighted by position value)
            aggregatedDrifts.push(range.calcMeta.drift * weightPct / 100);
            aggregatedVols.push(range.calcMeta.vol * weightPct / 100);
            aggregatedSamples.push(range.calcMeta.samples);
          } else {
            // Default assumption if range calculation fails
            portfolioLow += currentValue * 0.9;  // -10%
            portfolioExpected += currentValue;
            portfolioHigh += currentValue * 1.1;  // +10%
          }
        } catch (err) {
          console.error(`Error calculating range for ${position.ticker}:`, err);
          // Use default assumption
          portfolioLow += currentValue * 0.9;
          portfolioExpected += currentValue;
          portfolioHigh += currentValue * 1.1;
        }
      }

      // Fetch macro context
      let macroContext;
      try {
        macroContext = await getMacroContext();
      } catch (err) {
        console.error("Error fetching macro context for portfolio:", err);
        macroContext = null;
      }

      // Generate human-readable summary in code (not via AI)
      const portfolioLowPct = ((portfolioLow / portfolioSnapshot.totalMarketValue - 1) * 100).toFixed(1);
      const portfolioHighPct = ((portfolioHigh / portfolioSnapshot.totalMarketValue - 1) * 100).toFixed(1);
      const midpointDollar = (portfolioLow + portfolioHigh) / 2;
      const lowDollar = portfolioLow.toFixed(2);
      const highDollar = portfolioHigh.toFixed(2);
      const midDollar = midpointDollar.toFixed(2);
      
      // Build human-readable summary
      const answer = `If you keep the same portfolio for the next ${horizonMonths} month${horizonMonths > 1 ? 's' : ''}, a normal outcome is landing between about $${lowDollar} and $${highDollar}.
That's roughly ${portfolioLowPct}% down to ${portfolioHighPct}% up from today.
The middle of that range is around $${midDollar}, which is close to where you are now.
This is not a promise — it's based on how your portfolio has been moving lately.
Would you like to see how I calculated that?`;
      
      const modelUsed = "system";

      // Calculate aggregated debugCalc metadata
      const avgDrift = aggregatedDrifts.length > 0
        ? aggregatedDrifts.reduce((a, b) => a + b, 0)
        : 0.1;
      const avgVol = aggregatedVols.length > 0
        ? aggregatedVols.reduce((a, b) => a + b, 0)
        : 0.2;
      const avgSamples = aggregatedSamples.length > 0
        ? Math.round(aggregatedSamples.reduce((a, b) => a + b, 0) / aggregatedSamples.length)
        : 60;

      const horizonLabelCalc: "1m" | "12m" | "quarter" = 
        horizonMonths === 1 ? "1m" :
        horizonMonths === 12 ? "12m" :
        "quarter";

      const debugCalc = {
        type: "forecast_portfolio",
        symbol: "PORTFOLIO",
        horizon: horizonLabelCalc,
        drift: avgDrift,
        vol: avgVol,
        samples: avgSamples,
        rangeLowPct: parseFloat(portfolioLowPct),
        rangeHighPct: parseFloat(portfolioHighPct),
        midpointDollar: parseFloat(midDollar),
        method: "Portfolio GBM aggregate, ~90% band",
      };

      // Store context
      rememberContext(user.id, "lastHorizon", horizonMonths);

      // Store lastCalc for explanation follow-ups
      const lastCalc: LastCalc = {
        type: "forecast_portfolio",
        symbols: enrichedPositions.map(p => p.ticker),
        horizon: horizonLabelCalc,
        stats: {
          drift: avgDrift * 100, // Convert to percentage
          vol: avgVol * 100, // Convert to percentage
          samples: avgSamples,
          rangeLowPct: parseFloat(portfolioLowPct),
          rangeHighPct: parseFloat(portfolioHighPct),
          midpointDollar: parseFloat(midDollar),
        },
      };
      rememberContext(user.id, "lastCalc", lastCalc);

      // Save to history
      await prisma.conversationEntry.create({
        data: {
          userId: user.id,
          question: question.trim(),
          answer,
          modelUsed,
        },
      });

      return NextResponse.json({
        answer,
        model: modelUsed,
        timestamp: new Date().toISOString(),
        ...(debugCalc && { debugCalc }),
      } as AskResponse);
    }
    // Stage 2E.5: Handle explain_calc action
    else if (plan.action === "explain_calc") {
      const calc = recallContext(user.id, "lastCalc");

      if (!calc) {
        const fallbackResponse: AskResponse = {
          answer: "That figure came from looking at how things usually move. I can re-run a fresh forecast if you want a detailed breakdown.",
          model: "system",
          timestamp: new Date().toISOString(),
        };

        await prisma.conversationEntry.create({
          data: {
            userId: user.id,
            question: question.trim(),
            answer: fallbackResponse.answer,
            modelUsed: "system",
          },
        });

        return NextResponse.json(fallbackResponse);
      }

      let explanation = "";

      if (calc.type === "forecast_portfolio") {
        // Calculate dollar values from stored midpoint and percentages
        // We need to reverse-engineer from midpoint: midpoint = (low + high) / 2
        // low = midpoint / (1 + (lowPct + highPct) / 200) approximately
        // For simplicity, calculate from midpoint directly
        const baseValue = calc.stats.midpointDollar || 0;
        const lowDollarStr = baseValue > 0 
          ? ((baseValue * (1 + calc.stats.rangeLowPct / 100)).toFixed(2))
          : "the lower bound";
        const highDollarStr = baseValue > 0 
          ? ((baseValue * (1 + calc.stats.rangeHighPct / 100)).toFixed(2))
          : "the upper bound";
        const midDollarStr = baseValue > 0 
          ? baseValue.toFixed(2)
          : "the midpoint";
        
        explanation = `Here's how I got those numbers:\n` +
          `• I looked at about ${calc.stats.samples} recent trading days to see how much your portfolio usually moves in a normal day.\n` +
          `• I used that typical movement to estimate a realistic downside and upside over your chosen timeframe.\n` +
          `• Then I weighted each of your holdings by how big they are in your portfolio.\n` +
          `That's how I got the $${lowDollarStr} to $${highDollarStr} range and the midpoint around $${midDollarStr}.`;
      } else if (calc.type === "sector_outlook") {
        explanation = `I compared how shaky this sector is versus the overall market.\n` +
          `If the sector is bouncing around more than the S&P 500, I call it aggressive.\n` +
          `If it's moving less than the S&P, I call it defensive or calm.`;
      } else {
        // forecast_stock - use plain language
        explanation = `I measured how this stock has moved recently — basically how jumpy it is day to day.\n` +
          `I turned that into a 'most likely' range for the next month.\n` +
          `It's not a guarantee, it's a typical zone if nothing extreme happens.`;
      }

      const explainResponse: AskResponse = {
        answer: explanation,
        model: "system",
        timestamp: new Date().toISOString(),
      };

      await prisma.conversationEntry.create({
        data: {
          userId: user.id,
          question: question.trim(),
          answer: explainResponse.answer,
          modelUsed: "system",
        },
      });

      return NextResponse.json(explainResponse);
    }
    // Stage 2F: Handle unknown action
    else if (plan.action === "unknown") {
      let answer: string;
      if (responseMode === "short") {
        answer = "I can pull live prices, explain your portfolio, or run a 'what if' scenario. What should we look at?";
      } else {
        answer = "I can pull live prices, explain your portfolio, or run a 'what if' scenario. What should we look at? For example, you could ask about a stock price, your portfolio risk, or what happens in a market scenario.";
      }
      
      const unknownResponse: AskResponse = {
        answer,
        model: "system",
        timestamp: new Date().toISOString(),
      };
      
      await prisma.conversationEntry.create({
        data: {
          userId: user.id,
          question: question.trim(),
          answer: unknownResponse.answer,
          modelUsed: "system",
        },
      });
      
      return NextResponse.json(unknownResponse);
    }
    else {
      // Adaptive prompt for other intents based on contextDepth
      systemPrompt = `You are FinSight, an AI financial coach who speaks like a knowledgeable, friendly consultant.

Context:
- User risk intent: ${riskIntent}  // "aggressive" | "balanced" | "defensive"
- Desired answer length: ${responseMode}  // "short" | "medium" | "deep"

Tone matching:
- aggressive → They are okay with upside/volatility language. Focus on growth opportunities, not fear.
- balanced  → Keep it neutral, avoid assuming they're scared or need protection.
- defensive → Focus on stability and risk control, not hype or aggressive moves.

Length control:
- short   → 2-3 tight sentences. No bullets. No lecture. Just the facts.
- medium  → 3-6 sentences. You can add one follow-up question.
- deep    → Up to ~8 sentences or short bullets if helpful.

Decide tone based on contextDepth:
- LIGHT → 2-4 short sentences, no numbers unless user asks. Use natural language and keep it casual.
- FULL → Include live portfolio metrics and short reasoning. Still stay conversational and avoid walls of text.

Never repeat the entire portfolio each time unless explicitly requested.
Ask follow-ups to keep conversation flowing, but match their tone.`;

      userPrompt = `aiPayload:
${JSON.stringify(aiPayload, null, 2)}

contextDepth: ${contextDepth}
User risk intent: ${riskIntent}
Desired response mode: ${responseMode}

Question: ${question}`;
    }

    // Call AI with fallback chain
    const fallbackChain = ['gpt-4o-mini', 'gpt-3.5-turbo', 'gemini-pro-latest', 'gemini-flash-latest'];
    
    const result = await callAnyProviderWithFallback(
      userPrompt,
      systemPrompt,
      0.7, // temperature
      undefined, // maxTokens
      'openai', // prefer OpenAI for reasoning
      fallbackChain
    );

    let answer = result.data.trim();
    const modelUsed = result.modelUsed;

    // Trim if contextDepth is light, or if full contextDepth but not explicitly asking for detail
    if (contextDepth === "light" || !question.toLowerCase().includes("detail")) {
      answer = trimAnswer(answer);
    }

      // Store context
      rememberContext(user.id, "lastRiskIntent", riskIntent);

      // Save to ConversationEntry
      await prisma.conversationEntry.create({
        data: {
          userId: user.id,
          question: question.trim(),
          answer,
          modelUsed,
        },
      });

      // Return response
      const response: AskResponse = {
        answer,
        model: modelUsed,
        timestamp: new Date().toISOString(),
      };

      return NextResponse.json(response);
  } catch (error) {
    console.error('Error handling ask request:', error);
    return NextResponse.json(
      { error: 'Coach is unavailable right now.' },
      { status: 500 }
    );
  }
}


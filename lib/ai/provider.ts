import {
  AITaskType,
  AIParseInputRequest,
  AIParseInputResponse,
  AIPortfolioInsightRequest,
  AIPortfolioInsightResponse,
  AIScenarioSummaryRequest,
  AIScenarioSummaryResponse,
  AIChatRequest,
  AIChatResponse,
} from './types';
import {
  callGeminiWithFallback,
  callOpenAIWithFallback,
  callAnyProviderWithFallback,
} from './smart-provider';

// Re-export for convenience
export { AITaskType } from './types';

// Fallback chains for each task type
const PARSE_INPUT_FALLBACK_CHAIN = [
  'gemini-flash-latest',
  'gemini-pro-latest',
  'gemini-2.0-flash',
  'gemini-2.5-flash',
  'gpt-4o-mini',
  'gpt-3.5-turbo',
];

const INSIGHT_FALLBACK_CHAIN = [
  'gpt-4o-mini',
  'gpt-3.5-turbo',
  'gpt-4o',
  'gemini-pro-latest',
  'gemini-flash-latest',
  'gemini-2.0-flash',
];

const SCENARIO_FALLBACK_CHAIN = [
  'gpt-4o-mini',
  'gpt-3.5-turbo',
  'gpt-4o',
  'gemini-pro-latest',
  'gemini-flash-latest',
];

const CHAT_FALLBACK_CHAIN = [
  'gpt-4o-mini',
  'gpt-3.5-turbo',
  'gpt-4o',
  'gemini-pro-latest',
  'gemini-flash-latest',
];

async function parseInputWithFallback(text: string): Promise<AIParseInputResponse> {
  const prompt = `Parse the following user input about a stock position and extract structured data. Return ONLY a valid JSON object with these fields: nameGuess (company/ticker name), tickerSymbol (if user explicitly provided a ticker like "NVDA" or "AAPL", otherwise null), shares (number), avgCost (number), intent (optional), accountType (optional: "taxable" or "retirement"), confidence (0-1).

Important:
- If the user explicitly mentions a ticker symbol (e.g., "NVDA", "AAPL", "MSFT"), extract it in tickerSymbol field
- If the user only mentions a company name (e.g., "nvidia", "apple"), put it in nameGuess field
- Recognize common ticker patterns: 1-5 uppercase letters, sometimes with numbers

User input: "${text}"

Example response formats:
Input: "2.3 shares NVDA at 180 avg cost"
{
  "nameGuess": "nvidia",
  "tickerSymbol": "NVDA",
  "shares": 2.3,
  "avgCost": 180,
  "intent": null,
  "accountType": "taxable",
  "confidence": 0.95
}

Input: "2.3 shares nvidia at 180 avg cost"
{
  "nameGuess": "nvidia",
  "tickerSymbol": null,
  "shares": 2.3,
  "avgCost": 180,
  "intent": null,
  "accountType": "taxable",
  "confidence": 0.9
}

Return ONLY the JSON, no other text.`;

  try {
    // Try Gemini first (cheaper, faster for parsing)
    const result = await callGeminiWithFallback(
      prompt,
      undefined,
      0.3, // Lower temperature for more consistent parsing
      PARSE_INPUT_FALLBACK_CHAIN.filter(m => !m.includes('gpt'))
    );

    const jsonText = result.data.trim();
    
    // Extract JSON from markdown code blocks if present
    const jsonMatch = jsonText.match(/```(?:json)?\s*(\{[\s\S]*\})\s*```/) || jsonText.match(/(\{[\s\S]*\})/);
    const jsonStr = jsonMatch ? jsonMatch[1] : jsonText;
    
    const parsed = JSON.parse(jsonStr);
    
    // Add metadata
    return {
      ...parsed,
      _metadata: {
        modelUsed: result.modelUsed,
        attempts: result.attempts,
      },
    };
  } catch (error) {
    // If Gemini fails, try OpenAI fallback
    console.warn('Gemini parsing failed, trying OpenAI fallback...');
    
    const result = await callOpenAIWithFallback(
      prompt,
      'You are a JSON parser. Extract structured data from user input. Return ONLY valid JSON.',
      0.3,
      undefined,
      PARSE_INPUT_FALLBACK_CHAIN.filter(m => m.includes('gpt'))
    );

    const jsonText = result.data.trim();
    const jsonMatch = jsonText.match(/```(?:json)?\s*(\{[\s\S]*\})\s*```/) || jsonText.match(/(\{[\s\S]*\})/);
    const jsonStr = jsonMatch ? jsonMatch[1] : jsonText;
    
    const parsed = JSON.parse(jsonStr);
    
    return {
      ...parsed,
      _metadata: {
        modelUsed: result.modelUsed,
        attempts: result.attempts,
      },
    };
  }
}

async function generateInsightWithFallback(
  request: AIPortfolioInsightRequest
): Promise<AIPortfolioInsightResponse> {
  const prompt = `You are a calm, factual, risk-aware portfolio coach. Analyze this portfolio and provide insights focusing on:
- Concentration risk
- Alignment with stated goals
- Cash drag
- Dividend stability
- Downside exposure

Be protective and honest. Avoid hype or guaranteed predictions. Use plain English, short paragraphs.

Portfolio data:
${JSON.stringify(request.portfolioSnapshot, null, 2)}

Provide a JSON response with:
- insights: array of specific insight strings
- summary: a brief overall summary paragraph`;

  const systemPrompt = 'You are a professional portfolio analyst. Return only valid JSON.';

  const result = await callAnyProviderWithFallback(
    prompt,
    systemPrompt,
    0.7,
    undefined,
    'openai', // Prefer OpenAI for better reasoning
    INSIGHT_FALLBACK_CHAIN
  );

  const jsonText = result.data.trim();
  const jsonMatch = jsonText.match(/```(?:json)?\s*(\{[\s\S]*\})\s*```/) || jsonText.match(/(\{[\s\S]*\})/);
  const jsonStr = jsonMatch ? jsonMatch[1] : jsonText;
  
  const parsed = JSON.parse(jsonStr);
  
  return {
    insights: parsed.insights || [],
    summary: parsed.summary || '',
    _metadata: {
      modelUsed: result.modelUsed,
      attempts: result.attempts,
    },
  };
}

async function generateScenarioSummaryWithFallback(
  request: AIScenarioSummaryRequest
): Promise<AIScenarioSummaryResponse> {
  const prompt = `Explain this portfolio scenario in plain English. Be factual and risk-aware.

Scenario: ${request.scenario}

Before: ${JSON.stringify(request.before, null, 2)}
After: ${JSON.stringify(request.after, null, 2)}

Return JSON with:
- summary: a clear explanation paragraph
- keyChanges: array of key change points`;

  const systemPrompt = 'You are a portfolio analyst. Return only valid JSON.';

  const result = await callAnyProviderWithFallback(
    prompt,
    systemPrompt,
    0.7,
    undefined,
    'openai', // Prefer OpenAI for better reasoning
    SCENARIO_FALLBACK_CHAIN
  );

  const jsonText = result.data.trim();
  const jsonMatch = jsonText.match(/```(?:json)?\s*(\{[\s\S]*\})\s*```/) || jsonText.match(/(\{[\s\S]*\})/);
  const jsonStr = jsonMatch ? jsonMatch[1] : jsonText;
  
  const parsed = JSON.parse(jsonStr);
  
  return {
    summary: parsed.summary || '',
    keyChanges: parsed.keyChanges || [],
    _metadata: {
      modelUsed: result.modelUsed,
      attempts: result.attempts,
    },
  };
}

async function generateChatResponseWithFallback(
  request: AIChatRequest
): Promise<AIChatResponse> {
  const prompt = `Answer this question about the user's portfolio. Be factual, calm, and protective. Focus on risk, concentration, and alignment with goals.

Question: ${request.question}

Context:
${JSON.stringify(request.context, null, 2)}

Provide a clear, concise answer in plain English.`;

  const systemPrompt = 'You are a portfolio coach. Answer in plain English, be protective and honest.';

  const result = await callAnyProviderWithFallback(
    prompt,
    systemPrompt,
    0.7,
    undefined,
    'openai', // Prefer OpenAI for better reasoning
    CHAT_FALLBACK_CHAIN
  );

  return {
    answer: result.data,
    _metadata: {
      modelUsed: result.modelUsed,
      attempts: result.attempts,
    },
  };
}

export async function callAI<T>(
  taskType: AITaskType,
  request: any
): Promise<T> {
  switch (taskType) {
    case AITaskType.PARSE_INPUT:
      return parseInputWithFallback(request.text) as Promise<T>;
    
    case AITaskType.PORTFOLIO_INSIGHT:
      return generateInsightWithFallback(request) as Promise<T>;
    
    case AITaskType.SCENARIO_SUMMARY:
      return generateScenarioSummaryWithFallback(request) as Promise<T>;
    
    case AITaskType.CHAT_RESPONSE:
      return generateChatResponseWithFallback(request) as Promise<T>;
    
    default:
      throw new Error(`Unknown task type: ${taskType}`);
  }
}

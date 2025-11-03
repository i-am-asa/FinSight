import { GoogleGenerativeAI } from '@google/generative-ai';
import OpenAI from 'openai';
import { ModelInfo, getModelById } from './model-discovery';

export interface ModelAttempt {
  modelId: string;
  provider: 'gemini' | 'openai';
  success: boolean;
  error?: string;
}

export interface SmartProviderResult<T> {
  data: T;
  modelUsed: string;
  attempts: ModelAttempt[];
}

export interface ProviderCall {
  modelId: string;
  prompt: string;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
}

function isQuotaError(error: any): boolean {
  const message = error?.message || '';
  const status = error?.status || error?.response?.status;
  
  return (
    status === 429 ||
    status === 402 ||
    message.includes('quota') ||
    message.includes('insufficient_quota') ||
    message.includes('billing') ||
    message.includes('exceeded')
  );
}

function isModelNotFoundError(error: any): boolean {
  const message = error?.message || '';
  const status = error?.status || error?.response?.status;
  
  return (
    status === 404 ||
    message.includes('not found') ||
    message.includes('model_not_found') ||
    message.includes('does not exist')
  );
}

async function callGeminiModel(
  modelId: string,
  prompt: string,
  systemPrompt?: string,
  temperature?: number
): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Gemini API key not configured');
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  
  // Remove 'models/' prefix if present
  const cleanModelId = modelId.replace('models/', '');
  const model = genAI.getGenerativeModel({ 
    model: cleanModelId,
    ...(temperature !== undefined && { generationConfig: { temperature } })
  });

  // Combine system prompt and user prompt if provided
  const fullPrompt = systemPrompt 
    ? `${systemPrompt}\n\n${prompt}`
    : prompt;

  const result = await model.generateContent(fullPrompt);
  const response = result.response;
  return response.text();
}

async function callOpenAIModel(
  modelId: string,
  prompt: string,
  systemPrompt?: string,
  temperature?: number,
  maxTokens?: number
): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error('OpenAI API key not configured');
  }

  const openai = new OpenAI({ apiKey });
  
  const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
  
  if (systemPrompt) {
    messages.push({ role: 'system', content: systemPrompt });
  }
  
  messages.push({ role: 'user', content: prompt });

  const completion = await openai.chat.completions.create({
    model: modelId,
    messages,
    temperature: temperature ?? 0.7,
    ...(maxTokens && { max_tokens: maxTokens }),
  });

  const content = completion.choices[0]?.message?.content;
  if (!content) {
    throw new Error('No response from OpenAI');
  }

  return content;
}

export async function tryWithFallback<T>(
  fallbackChain: string[],
  callFn: (modelId: string) => Promise<T>,
  options?: {
    extractJson?: boolean;
    parseJson?: (text: string) => T;
  }
): Promise<SmartProviderResult<T>> {
  const attempts: ModelAttempt[] = [];
  let lastError: any = null;

  for (const modelId of fallbackChain) {
    const modelInfo = getModelById(modelId);
    const provider = modelInfo?.provider || (modelId.includes('gpt') ? 'openai' : 'gemini');
    
    attempts.push({
      modelId,
      provider,
      success: false,
    });

    try {
      const result = await callFn(modelId);
      
      // If we need to extract JSON, do it here
      let finalResult: T = result;
      if (options?.extractJson && typeof result === 'string') {
        const jsonMatch = result.match(/```(?:json)?\s*(\{[\s\S]*\})\s*```/) || result.match(/(\{[\s\S]*\})/);
        const jsonStr = jsonMatch ? jsonMatch[1] : result;
        finalResult = options.parseJson ? options.parseJson(jsonStr) : JSON.parse(jsonStr);
      }

      attempts[attempts.length - 1].success = true;
      
      return {
        data: finalResult,
        modelUsed: modelId,
        attempts,
      };
    } catch (error: any) {
      lastError = error;
      attempts[attempts.length - 1].error = error.message || 'Unknown error';

      // If it's a quota error, continue to next model
      if (isQuotaError(error)) {
        console.warn(`Quota error with ${modelId}, trying next model...`);
        continue;
      }

      // If it's a model not found error, continue to next model
      if (isModelNotFoundError(error)) {
        console.warn(`Model ${modelId} not found, trying next model...`);
        continue;
      }

      // For other errors, we might want to retry or fail
      // For now, continue to next model
      console.warn(`Error with ${modelId}: ${error.message}, trying next model...`);
      continue;
    }
  }

  // All models failed
  throw new Error(
    `All models in fallback chain failed. Last error: ${lastError?.message || 'Unknown error'}. Attempts: ${attempts.map(a => `${a.modelId} (${a.error})`).join(', ')}`
  );
}

export async function callGeminiWithFallback(
  prompt: string,
  systemPrompt?: string,
  temperature?: number,
  fallbackChain: string[] = ['gemini-flash-latest', 'gemini-pro-latest', 'gemini-2.0-flash', 'gemini-2.5-flash']
): Promise<SmartProviderResult<string>> {
  return tryWithFallback(
    fallbackChain,
    (modelId) => callGeminiModel(modelId, prompt, systemPrompt, temperature)
  );
}

export async function callOpenAIWithFallback(
  prompt: string,
  systemPrompt?: string,
  temperature?: number,
  maxTokens?: number,
  fallbackChain: string[] = ['gpt-4o-mini', 'gpt-3.5-turbo', 'gpt-4o', 'gpt-4-turbo']
): Promise<SmartProviderResult<string>> {
  return tryWithFallback(
    fallbackChain,
    (modelId) => callOpenAIModel(modelId, prompt, systemPrompt, temperature, maxTokens)
  );
}

export async function callAnyProviderWithFallback(
  prompt: string,
  systemPrompt?: string,
  temperature?: number,
  maxTokens?: number,
  preferProvider: 'gemini' | 'openai' | 'any' = 'any',
  fallbackChain?: string[]
): Promise<SmartProviderResult<string>> {
  const geminiChain = ['gemini-flash-latest', 'gemini-pro-latest', 'gemini-2.0-flash', 'gemini-2.5-flash'];
  const openaiChain = ['gpt-4o-mini', 'gpt-3.5-turbo', 'gpt-4o', 'gpt-4-turbo'];

  let fullChain: string[];
  
  if (fallbackChain) {
    fullChain = fallbackChain;
  } else if (preferProvider === 'gemini') {
    fullChain = [...geminiChain, ...openaiChain];
  } else if (preferProvider === 'openai') {
    fullChain = [...openaiChain, ...geminiChain];
  } else {
    // Interleave: try cheapest from each provider first
    fullChain = [
      geminiChain[0], openaiChain[0], // Flash from each
      geminiChain[1], openaiChain[1], // Pro from each
      ...geminiChain.slice(2),
      ...openaiChain.slice(2),
    ];
  }

  return tryWithFallback(
    fullChain,
    async (modelId) => {
      if (modelId.includes('gpt') || modelId.includes('openai')) {
        return callOpenAIModel(modelId, prompt, systemPrompt, temperature, maxTokens);
      } else {
        return callGeminiModel(modelId, prompt, systemPrompt, temperature);
      }
    }
  );
}


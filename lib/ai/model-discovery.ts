import { GoogleGenerativeAI } from '@google/generative-ai';
import OpenAI from 'openai';

export interface ModelInfo {
  id: string;
  provider: 'gemini' | 'openai';
  name: string;
  supportsGenerateContent: boolean;
  supportsChatCompletions: boolean;
  costTier: 'low' | 'medium' | 'high';
  performanceTier: 'basic' | 'standard' | 'advanced';
}

interface ModelCache {
  models: ModelInfo[];
  timestamp: number;
  ttl: number; // 24 hours in ms
}

let modelCache: ModelCache | null = null;
const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours

async function discoverGeminiModels(apiKey: string): Promise<ModelInfo[]> {
  const models: ModelInfo[] = [];
  
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`
    );
    
    if (!response.ok) {
      console.warn('Failed to fetch Gemini models:', response.status);
      return models;
    }

    const data = await response.json();
    
    if (data.models) {
      for (const model of data.models) {
        const supportsGenerateContent = model.supportedGenerationMethods?.includes('generateContent') || false;
        
        if (supportsGenerateContent) {
          const name = model.name.replace('models/', '');
          
          // Determine cost and performance tiers
          let costTier: 'low' | 'medium' | 'high' = 'medium';
          let performanceTier: 'basic' | 'standard' | 'advanced' = 'standard';
          
          if (name.includes('flash') || name.includes('lite')) {
            costTier = 'low';
            performanceTier = name.includes('flash') ? 'standard' : 'basic';
          } else if (name.includes('pro')) {
            costTier = name.includes('flash') ? 'low' : 'high';
            performanceTier = 'advanced';
          }
          
          models.push({
            id: name,
            provider: 'gemini',
            name: model.displayName || name,
            supportsGenerateContent,
            supportsChatCompletions: false, // Gemini uses generateContent, not chat
            costTier,
            performanceTier,
          });
        }
      }
    }
  } catch (error) {
    console.warn('Error discovering Gemini models:', error);
  }
  
  return models;
}

async function discoverOpenAIModels(apiKey: string): Promise<ModelInfo[]> {
  const models: ModelInfo[] = [];
  
  try {
    const openai = new OpenAI({ apiKey });
    
    // OpenAI doesn't have a direct list models endpoint for chat completions
    // So we'll use known models and test availability
    const knownModels = [
      { id: 'gpt-4o-mini', name: 'GPT-4o Mini', costTier: 'low' as const, performanceTier: 'standard' as const },
      { id: 'gpt-4o', name: 'GPT-4o', costTier: 'medium' as const, performanceTier: 'advanced' as const },
      { id: 'gpt-4-turbo', name: 'GPT-4 Turbo', costTier: 'high' as const, performanceTier: 'advanced' as const },
      { id: 'gpt-3.5-turbo', name: 'GPT-3.5 Turbo', costTier: 'low' as const, performanceTier: 'basic' as const },
      { id: 'gpt-4', name: 'GPT-4', costTier: 'high' as const, performanceTier: 'advanced' as const },
    ];
    
    // Test each model availability with a minimal request
    for (const modelInfo of knownModels) {
      try {
        // Try to create a completion to verify model exists
        // We'll catch errors but not throw - just skip unavailable models
        await openai.chat.completions.create({
          model: modelInfo.id,
          messages: [{ role: 'user', content: 'test' }],
          max_tokens: 1,
        });
        
        models.push({
          id: modelInfo.id,
          provider: 'openai',
          name: modelInfo.name,
          supportsGenerateContent: false,
          supportsChatCompletions: true,
          costTier: modelInfo.costTier,
          performanceTier: modelInfo.performanceTier,
        });
      } catch (error: any) {
        // Skip models that don't exist or have quota issues
        // We'll still try them in fallback chains
        if (!error.message?.includes('404') && !error.message?.includes('model_not_found')) {
          // If it's not a 404, model exists but might have quota issues
          // Include it anyway - we'll handle quota errors in fallback logic
          models.push({
            id: modelInfo.id,
            provider: 'openai',
            name: modelInfo.name,
            supportsGenerateContent: false,
            supportsChatCompletions: true,
            costTier: modelInfo.costTier,
            performanceTier: modelInfo.performanceTier,
          });
        }
      }
    }
  } catch (error) {
    console.warn('Error discovering OpenAI models:', error);
  }
  
  return models;
}

export async function discoverAvailableModels(): Promise<ModelInfo[]> {
  // Check cache first
  if (modelCache && Date.now() - modelCache.timestamp < modelCache.ttl) {
    return modelCache.models;
  }

  const geminiApiKey = process.env.GEMINI_API_KEY;
  const openaiApiKey = process.env.OPENAI_API_KEY;

  const allModels: ModelInfo[] = [];

  if (geminiApiKey) {
    const geminiModels = await discoverGeminiModels(geminiApiKey);
    allModels.push(...geminiModels);
  }

  if (openaiApiKey) {
    const openaiModels = await discoverOpenAIModels(openaiApiKey);
    allModels.push(...openaiModels);
  }

  // Sort by: availability → cost → performance
  allModels.sort((a, b) => {
    if (a.costTier !== b.costTier) {
      const costOrder = { low: 0, medium: 1, high: 2 };
      return costOrder[a.costTier] - costOrder[b.costTier];
    }
    const perfOrder = { basic: 0, standard: 1, advanced: 2 };
    return perfOrder[b.performanceTier] - perfOrder[a.performanceTier];
  });

  // Cache results
  modelCache = {
    models: allModels,
    timestamp: Date.now(),
    ttl: CACHE_TTL,
  };

  return allModels;
}

export function getModelById(modelId: string): ModelInfo | undefined {
  if (!modelCache) return undefined;
  return modelCache.models.find(m => m.id === modelId || m.id.includes(modelId));
}

export function clearModelCache(): void {
  modelCache = null;
}




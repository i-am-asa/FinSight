import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { generatePortfolioSnapshot } from '@/lib/portfolio/snapshot';
import { callAnyProviderWithFallback } from '@/lib/ai/smart-provider';
import { InsightsResponse, Insight } from '@/lib/portfolio/types';

// In-memory cache for insights
const insightsCache = new Map<string, { timestamp: number; data: InsightsResponse }>();
const CACHE_TTL = 3600000; // 1 hour

function getCachedInsights(userId: string): InsightsResponse | null {
  const cached = insightsCache.get(userId);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data;
  }
  return null;
}

function setCachedInsights(userId: string, data: InsightsResponse): void {
  insightsCache.set(userId, { timestamp: Date.now(), data });
}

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

export async function GET(request: NextRequest) {
  try {
    const user = await getDemoUser();
    const { searchParams } = new URL(request.url);
    const refresh = searchParams.get('refresh') === 'true';

    // Check cache unless refresh is requested
    if (!refresh) {
      const cached = getCachedInsights(user.id);
      if (cached) {
        return NextResponse.json(cached);
      }
    }

    // Generate portfolio snapshot
    const snapshot = await generatePortfolioSnapshot(user.id);

    // Get user preferences
    const riskProfile = user.riskProfile || 'moderate';
    const goalType = user.goalType || 'balanced';

    // Construct AI prompt
    const systemPrompt = `You are FinSight, a calm human financial consultant helping users understand their portfolio.

TONE:
- Speak like a calm human financial consultant.
- Use "you" and "your portfolio", not "the portfolio".
- Use short, natural sentences. Avoid robotic bullets unless truly beneficial.
- Plain language is fine: "this is pretty concentrated in tech" or "this can swing a lot."

YOUR JOB:
Surface 3-5 short insights about this user's portfolio. Focus on:
- Concentration risk (are they very heavy in one ticker?)
- Sector exposure and volatility (especially High-Growth Tech / AI)
- Dividend/defensive income vs growth allocation
- How well the portfolio matches their stated goalType and riskProfile

FORMAT:
Return ONLY valid JSON in this shape: { "insights": [{ "title": "...", "body": "..." }], "model": "..." }

Each insight should:
- Use "you" and "your portfolio"
- Be conversational and human-sounding
- Tie back to their riskProfile and goalType where relevant
- Warn when appropriate, but never hype or promise returns
- Never tell them what to buy or sell specifically

CRITICAL RULES:
- You are NOT a broker, and you are NOT giving trading advice.
- You only describe portfolio structure, risk exposure, and diversification.
- Never predict future returns.`;

    const userPrompt = `User profile:
riskProfile: ${riskProfile}
goalType: ${goalType}

Portfolio snapshot JSON:
${JSON.stringify(snapshot, null, 2)}`;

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

    // Parse JSON response
    let insightsData: { insights: Insight[]; model?: string };
    try {
      // Try to extract JSON from response
      const jsonMatch = result.data.match(/```(?:json)?\s*(\{[\s\S]*\})\s*```/) || result.data.match(/(\{[\s\S]*\})/);
      const jsonStr = jsonMatch ? jsonMatch[1] : result.data;
      insightsData = JSON.parse(jsonStr);
    } catch (parseError) {
      console.error('Failed to parse AI response:', parseError);
      throw new Error('Failed to parse AI insights response');
    }

    // Validate insights structure
    if (!insightsData.insights || !Array.isArray(insightsData.insights)) {
      throw new Error('Invalid insights structure from AI');
    }

    const response: InsightsResponse = {
      insights: insightsData.insights,
      model: insightsData.model || result.modelUsed,
      generatedAt: new Date().toISOString(),
    };

    // Cache the result
    setCachedInsights(user.id, response);

    return NextResponse.json(response);
  } catch (error) {
    console.error('Error generating insights:', error);
    return NextResponse.json(
      { error: 'Failed to generate insights. Please try again later.' },
      { status: 500 }
    );
  }
}


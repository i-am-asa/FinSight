import { prisma } from "@/lib/db";

export interface ConversationMessage {
  role: "user" | "assistant";
  content: string;
}

export type LastCalc = {
  type: "forecast_stock" | "forecast_portfolio" | "sector_outlook";
  symbols: string[];
  horizon: "1m" | "12m" | "quarter";
  stats: {
    drift: number;
    vol: number;
    samples: number;
    rangeLowPct: number;
    rangeHighPct: number;
    midpointDollar?: number;
    sp500Vol?: number;
    sectorVol?: number;
  };
};

// In-memory context cache for short-term context (last 3 turns)
const contextCache = new Map<string, Record<string, any>>();

/**
 * Store context value for a user (short-term memory)
 * @param userId User ID
 * @param key Context key (e.g., "lastSymbols", "lastSector", "lastIntent", "lastHorizon")
 * @param value Context value to store
 */
export function rememberContext(userId: string, key: string, value: any): void {
  const userContext = contextCache.get(userId) || {};
  userContext[key] = value;
  contextCache.set(userId, userContext);
}

/**
 * Recall context value for a user
 * @param userId User ID
 * @param key Context key
 * @returns Stored context value or undefined if not found
 */
export function recallContext(userId: string, key: string): any {
  const userContext = contextCache.get(userId) || {};
  return userContext[key];
}

/**
 * Store multiple context values at once (batch update)
 * @param userId User ID
 * @param context Partial context object with keys like lastSymbols, lastIntent, lastSector, lastRiskIntent, lastHorizon
 */
export function rememberFullContext(userId: string, context: Record<string, any>): void {
  const userContext = contextCache.get(userId) || {};
  Object.assign(userContext, context);
  contextCache.set(userId, userContext);
}

/**
 * Clear all context for a user (optional cleanup)
 * @param userId User ID
 */
export function clearOldContext(userId: string): void {
  contextCache.delete(userId);
}

export async function getRecentConversation(
  userId: string,
  limit = 4
): Promise<ConversationMessage[]> {
  try {
    const entries = await prisma.conversationEntry.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: limit * 2, // Get user + assistant pairs
    });

    // Reverse so oldest appears first (chronological order)
    const reversed = entries.reverse();

    // Map to role/content format
    const messages: ConversationMessage[] = [];
    for (const entry of reversed) {
      messages.push({ role: "user", content: entry.question });
      messages.push({ role: "assistant", content: entry.answer });
    }

    return messages;
  } catch (error) {
    console.error("Error fetching conversation history:", error);
    return [];
  }
}


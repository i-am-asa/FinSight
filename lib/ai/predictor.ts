import { getQuote } from "@/lib/market/providers";
import { getMacroContext, MacroContext } from "@/lib/market/macro";
import { getHistorical, HistoricalData } from "@/lib/market/history";

export interface Forecast {
  symbol: string;
  currentPrice: number;
  trend: "uptrend" | "downtrend" | "flat";
  macroSummary: string;
  rateSentiment: "dovish" | "hawkish" | "neutral";
  inflationSentiment: "easing" | "rising" | "steady";
  historicalChange30d?: number;
}

export async function generateForecast(symbol: string): Promise<Forecast> {
  // Fetch all data in parallel for speed
  const [quoteResult, historicalResult, macroResult] = await Promise.all([
    getQuote(symbol).catch(() => null),
    getHistorical(symbol).catch(() => null),
    getMacroContext().catch(() => null),
  ]);

  // Extract current price
  const currentPrice = quoteResult?.price || 0;

  // Extract historical trend
  const historical = historicalResult || {
    change30d: 0,
    trend: "flat" as const,
  };

  // Extract macro context
  const macro: MacroContext = macroResult || {
    summary: "Macro context unavailable.",
    rates: "neutral",
    inflation: "steady",
  };

  return {
    symbol: symbol.toUpperCase(),
    currentPrice,
    trend: historical.trend,
    macroSummary: macro.summary,
    rateSentiment: macro.rates,
    inflationSentiment: macro.inflation,
    historicalChange30d: historical.change30d,
  };
}



import { NextRequest, NextResponse } from "next/server";
import { generateForecast } from "@/lib/ai/predictor";
import { callAnyProviderWithFallback } from "@/lib/ai/smart-provider";
import { RiskIntent, ResponseMode } from "@/lib/ai/conversation-context";
import { estimateRange } from "@/lib/ai/forecast";
import { rememberContext, LastCalc } from "@/lib/ai/memory";

/**
 * Detect forecast horizon from text or parameter
 */
function detectHorizon(text?: string, horizonMonths?: number): number {
  if (horizonMonths && [1, 3, 6, 12].includes(horizonMonths)) {
    return horizonMonths;
  }

  if (text) {
    const lower = text.toLowerCase();
    if (/\b(year|12\s*months?)\b/.test(lower)) return 12;
    if (/\b(6\s*months?|half\s*year)\b/.test(lower)) return 6;
    if (/\b(quarter|3\s*months?)\b/.test(lower)) return 3;
    if (/\b(month|30\s*days?)\b/.test(lower)) return 1;
  }

  return 1; // Default to 1 month
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { 
      symbol, 
      riskIntent = "balanced", 
      responseMode = "medium",
      horizonMonths,
      question
    }: { 
      symbol: string; 
      riskIntent?: RiskIntent;
      responseMode?: ResponseMode;
      horizonMonths?: number;
      question?: string;
    } = body;

    if (!symbol || typeof symbol !== "string") {
      return NextResponse.json(
        { error: "Symbol is required" },
        { status: 400 }
      );
    }

    // Detect horizon from question or parameter
    const detectedHorizon = detectHorizon(question, horizonMonths);

    const [forecast, range] = await Promise.all([
      generateForecast(symbol),
      estimateRange(symbol, detectedHorizon)
    ]);

    // Generate human-readable summary in code (not via AI)
    let answer = "";
    let rangeData = null;
    let debugCalc = null;
    
    if (range) {
      // Calculate dollar bands
      const currentPrice = forecast.currentPrice;
      const lowDollar = (currentPrice * range.rangeLow).toFixed(2);
      const highDollar = (currentPrice * range.rangeHigh).toFixed(2);
      const midDollar = ((Number(lowDollar) + Number(highDollar)) / 2).toFixed(2);
      
      // Build human-readable summary
      const horizonLabel = 
        detectedHorizon === 1 ? "month" :
        detectedHorizon === 12 ? "year" :
        detectedHorizon === 3 ? "quarter" :
        detectedHorizon === 6 ? "6 months" :
        `${detectedHorizon} months`;
      
      answer = `Over the next ${horizonLabel}, a typical range for ${forecast.symbol} is about ${range.lowPct}% to ${range.highPct}%.
If it's around $${currentPrice.toFixed(2)} now, that means roughly $${lowDollar} to $${highDollar}.
The middle of that range is around $${midDollar}.
This isn't a guarantee — it's based on how this stock has actually moved recently when things are "normal."`;

      rangeData = {
        horizonMonths: detectedHorizon,
        lowPercent: parseFloat(range.lowPct),
        highPercent: parseFloat(range.highPct),
        expectedPercent: parseFloat(((range.expReturn - 1) * 100).toFixed(1)),
        midPercent: parseFloat(range.midPct),
      };

      // Build debugCalc metadata with all required fields
      const horizonLabelCalc: "1m" | "12m" | "quarter" = 
        detectedHorizon === 1 ? "1m" :
        detectedHorizon === 12 ? "12m" :
        "quarter";
      
      debugCalc = {
        type: "forecast_stock",
        symbol: forecast.symbol,
        horizon: horizonLabelCalc,
        drift: range.calcMeta.drift,
        vol: range.calcMeta.vol,
        samples: range.calcMeta.samples,
        lowPct: parseFloat(range.lowPct),
        highPct: parseFloat(range.highPct),
        method: "60-day log-return GBM, ~90% band",
      };
    } else {
      // Fallback if no range available
      answer = `I couldn't generate a forecast range for ${forecast.symbol} right now. Please try again later.`;
    }

    // Store lastCalc for explanation follow-ups (if userId is available from request)
    // Note: predict route doesn't typically have userId, but we'll try to get it from body
    const { userId } = body as { userId?: string };
    if (userId && range) {
      const horizonLabel: "1m" | "12m" | "quarter" = 
        detectedHorizon === 1 ? "1m" :
        detectedHorizon === 12 ? "12m" :
        "quarter";
      
      const lastCalc: LastCalc = {
        type: "forecast_stock",
        symbols: [symbol],
        horizon: horizonLabel,
        stats: {
          drift: range.calcMeta.drift * 100, // Convert to percentage
          vol: range.calcMeta.vol * 100, // Convert to percentage
          samples: range.calcMeta.samples,
          rangeLowPct: parseFloat(range.lowPct),
          rangeHighPct: parseFloat(range.highPct),
          midpointDollar: forecast.currentPrice * ((range.rangeLow + range.rangeHigh) / 2),
        },
      };
      rememberContext(userId, "lastCalc", lastCalc);
    }

    return NextResponse.json({
      answer,
      model: "system",
      timestamp: new Date().toISOString(),
      ...(rangeData && { range: rangeData }),
      ...(debugCalc && { debugCalc }),
    });
  } catch (error) {
    console.error("Error generating forecast:", error);
    return NextResponse.json(
      { error: "Unable to generate forecast. Please try again later." },
      { status: 500 }
    );
  }
}


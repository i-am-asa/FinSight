"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export interface DebugCalc {
  type?: "forecast_stock" | "forecast_portfolio" | "sector_outlook";
  symbol?: string;
  horizon?: "1m" | "12m" | "quarter";
  horizonMonths?: number;
  drift: number;
  vol: number;
  samples: number;
  lowPct?: number;
  highPct?: number;
  midpointDollar?: number;
  method: string;
}

interface ForecastBlockProps {
  answer: string;
  debugCalc?: DebugCalc;
  timestamp: string;
}

export function ForecastBlock({ answer, debugCalc, timestamp }: ForecastBlockProps) {
  const [showCalculation, setShowCalculation] = useState(false);

  // Parse answer to bold percent bands (e.g., "≈ –10% to +10%")
  const formatAnswer = (text: string): JSX.Element => {
    // Look for percent band patterns: ≈, ±, –, -, + followed by number and %
    const percentBandRegex = /(≈\s*[-–+]?\d+\.?\d*\s*%\s*to\s*[-–+]?\d+\.?\d*\s*%)/gi;
    const parts: (string | JSX.Element)[] = [];
    let lastIndex = 0;
    let match;

    while ((match = percentBandRegex.exec(text)) !== null) {
      // Add text before match
      if (match.index > lastIndex) {
        parts.push(text.substring(lastIndex, match.index));
      }
      // Add bold band
      parts.push(
        <strong key={match.index} className="font-semibold">
          {match[0]}
        </strong>
      );
      lastIndex = match.index + match[0].length;
    }

    // Add remaining text
    if (lastIndex < text.length) {
      parts.push(text.substring(lastIndex));
    }

    // If no matches, return original text
    if (parts.length === 0) {
      return <>{text}</>;
    }

    return <>{parts}</>;
  };

  // Format calculation explanation
  const formatCalculationExplanation = (calc: DebugCalc): string => {
    const horizon = calc.horizonMonths 
      ? `${calc.horizonMonths} month${calc.horizonMonths > 1 ? 's' : ''}`
      : "the forecast period";
    
    // Convert annualized drift and vol to daily percentages for display
    // calc.drift and calc.vol are annualized as decimals (e.g., 0.15 = 15%)
    // Convert to daily: divide by 252 trading days per year
    const dailyDriftPct = ((calc.drift / 252) * 100).toFixed(3);
    const dailyVolPct = ((calc.vol / Math.sqrt(252)) * 100).toFixed(2);

    return `We looked at ${calc.samples} trading days of returns, estimated average daily drift ≈ ${dailyDriftPct}% and volatility ≈ ${dailyVolPct}%, scaled to ${horizon} using a GBM-style model to form a 90% confidence band.`;
  };

  return (
    <div className="space-y-2">
      {/* Answer text with formatted bands */}
      <div className="text-sm whitespace-pre-wrap">
        {formatAnswer(answer)}
      </div>

      {/* Transparency button */}
      {debugCalc && (
        <div className="space-y-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowCalculation(!showCalculation)}
            className="h-auto p-0 text-xs text-muted-foreground hover:text-foreground underline"
          >
            {showCalculation ? "Hide calculation details" : "Show how this was calculated"}
          </Button>

          {/* Calculation explanation bubble */}
          {showCalculation && (
            <div className="bg-muted/50 rounded-lg p-3 text-xs text-muted-foreground border border-border/50">
              <p>{formatCalculationExplanation(debugCalc)}</p>
            </div>
          )}
        </div>
      )}

      {/* Timestamp */}
      <p className="text-xs text-muted-foreground mt-2">
        {new Date(timestamp).toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        })}
      </p>
    </div>
  );
}


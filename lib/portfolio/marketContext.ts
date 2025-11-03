export interface StrategyBucket {
  id: "aggressive_growth" | "balance_risk" | "income_stability";
  label: string;
  description: string;
}

export function getMarketContext(): StrategyBucket[] {
  return [
    {
      id: "aggressive_growth",
      label: "Aggressive Growth / High-Volatility Tech",
      description:
        "High-growth, AI-heavy exposure. Bigger upside, bigger swings. Increases concentration risk."
    },
    {
      id: "balance_risk",
      label: "Balanced Diversification",
      description:
        "Adds exposure outside your main high-growth positions to smooth volatility."
    },
    {
      id: "income_stability",
      label: "Income / Stability",
      description:
        "Dividend or defensive style exposure — steadier, typically slower-moving."
    }
  ];
}




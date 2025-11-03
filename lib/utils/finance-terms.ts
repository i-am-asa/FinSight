export interface FinanceTerm {
  term: string;
  definition: string;
}

export const FINANCE_TERMS: Record<string, FinanceTerm> = {
  portfolioValue: {
    term: "Portfolio Value",
    definition: "Total current market value of all your holdings. This is what your portfolio is worth right now based on latest market prices.",
  },
  unrealizedGain: {
    term: "Unrealized Gain/Loss",
    definition: "Profit or loss on investments you haven't sold yet. This changes with market prices and becomes 'realized' only when you sell the position.",
  },
  marketValue: {
    term: "Market Value",
    definition: "Current worth of your position based on the latest market price. Calculated as: shares × current price per share.",
  },
  costBasis: {
    term: "Cost Basis",
    definition: "Total amount you originally invested in this position. Calculated as: shares × average cost per share. This is your reference point for calculating gains or losses.",
  },
  avgCost: {
    term: "Average Cost Per Share",
    definition: "Average price you paid per share when buying this position. If you bought shares at different prices, this is the weighted average.",
  },
  currentPrice: {
    term: "Current Price",
    definition: "Latest market price per share for this security. Updated in real-time based on current market conditions.",
  },
  dailyChange: {
    term: "Daily Change",
    definition: "Percentage change in price or portfolio value today compared to yesterday's closing price. Positive means up, negative means down.",
  },
  shares: {
    term: "Shares",
    definition: "Number of shares or units you own of this security. This is the quantity of your position.",
  },
  gainLoss: {
    term: "Gain/Loss",
    definition: "Unrealized profit or loss on this position. Shows how much you're up or down compared to what you paid. This becomes 'realized' only when you sell.",
  },
  sector: {
    term: "Sector",
    definition: "Investment category or industry classification. FinSight uses simplified categories like 'High-Growth Tech / AI' or 'Dividend / Defensive Income' to help you understand your exposure.",
  },
  assetType: {
    term: "Asset Type",
    definition: "Type of investment vehicle. Examples: Stock (individual company), ETF (basket of stocks), REIT (real estate investment trust), or other investment types.",
  },
};

/**
 * Get finance term definition by key
 */
export function getFinanceTerm(key: string): FinanceTerm | undefined {
  return FINANCE_TERMS[key];
}

/**
 * Check if a finance term exists
 */
export function hasFinanceTerm(key: string): boolean {
  return key in FINANCE_TERMS;
}




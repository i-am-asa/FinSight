export interface Candidate {
  symbol: string;
  name: string;
  sector: string;
  category: "aggressive_growth" | "balance_risk" | "income_stability";
}

export const candidates: Candidate[] = [
  // Aggressive Growth
  { symbol: "NVDA", name: "NVIDIA Corp", sector: "Technology", category: "aggressive_growth" },
  { symbol: "MSFT", name: "Microsoft Corp", sector: "Technology", category: "aggressive_growth" },
  { symbol: "GOOGL", name: "Alphabet Inc", sector: "Technology", category: "aggressive_growth" },

  // Balanced
  { symbol: "VOO", name: "Vanguard S&P 500 ETF", sector: "Broad Market", category: "balance_risk" },
  { symbol: "VTI", name: "Vanguard Total Market ETF", sector: "Broad Market", category: "balance_risk" },
  { symbol: "QQQ", name: "Invesco NASDAQ 100 ETF", sector: "Technology Tilt", category: "balance_risk" },

  // Income / Stability
  { symbol: "SCHD", name: "Schwab US Dividend ETF", sector: "Dividend", category: "income_stability" },
  { symbol: "JNJ", name: "Johnson & Johnson", sector: "Healthcare", category: "income_stability" },
  { symbol: "KO", name: "Coca-Cola Co", sector: "Consumer Staples", category: "income_stability" },
];




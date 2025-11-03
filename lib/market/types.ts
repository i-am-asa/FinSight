export interface MarketQuote {
  ticker: string;
  name: string;
  price: number;
  dailyChange: number;
  dailyChangePercent: number;
  dividendYield?: number;
}

export interface MarketMetadata {
  ticker: string;
  name: string;
  sector?: string;
  assetType?: string; // stock / ETF / REIT / other
  industry?: string;
}

export interface SymbolSearchResult {
  ticker: string;
  name: string;
  sector?: string;
  assetType?: string;
}

export interface MarketDataProvider {
  searchSymbol(query: string): Promise<SymbolSearchResult[]>;
  getQuote(ticker: string): Promise<MarketQuote | null>;
  getMetadata(ticker: string): Promise<MarketMetadata | null>;
}




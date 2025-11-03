export interface MarketMetrics {
  currentPrice: number;
  marketValue: number;
  costBasisValue: number;
  unrealizedGain: number;
  unrealizedGainPct: number;
  dailyChange: number;
  dailyChangePct: number;
}

export interface PositionWithMetrics {
  id: string;
  ticker: string;
  displayName: string;
  sharesOwned: number;
  avgCostPerShare: number;
  sector?: string | null;
  sectorRaw?: string | null;
  sectorFinSight?: string | null;
  assetType?: string | null;
  accountType?: string | null;
  intentTag?: string | null;
  // Market metrics (added by enrichment)
  currentPrice?: number;
  marketValue?: number;
  costBasisValue?: number;
  unrealizedGain?: number;
  unrealizedGainPct?: number;
  dailyChange?: number;
  dailyChangePct?: number;
}

export interface PortfolioSummary {
  totalMarketValue: number;
  totalCostBasis: number;
  totalUnrealizedGain: number;
  totalUnrealizedGainPct: number;
  dailyChangePct: number;
}

export interface PortfolioSnapshot {
  totalMarketValue: number;
  totalCostBasis: number;
  totalUnrealizedGain: number;
  totalUnrealizedGainPct: number;
  sectors: Array<{ label: string; valuePct: number }>;
  assetTypes: Array<{ label: string; valuePct: number }>;
  topHoldings: Array<{ ticker: string; name: string; weightPct: number }>;
  highGrowthExposurePct: number;
  positionCount: number;
}

export interface Insight {
  title: string;
  body: string;
}

export interface InsightsResponse {
  insights: Insight[];
  model: string;
  generatedAt?: string;
}

export interface ScenarioSnapshot {
  totalMarketValue: number;
  totalCostBasis: number;
  totalUnrealizedGain: number;
  totalUnrealizedGainPct: number;
  sectors: Array<{ label: string; valuePct: number }>;
  topHoldings: Array<{ ticker: string; name: string; weightPct: number }>;
  highGrowthExposurePct: number;
  projectedAdditionalCapitalPerYear?: number;
  note?: string;
}

export interface ScenarioOverrides {
  [key: string]: {
    priceDropPct?: number;
  } | number | undefined;
  cashMonthlyDCA?: number;
}

export interface ConversationEntry {
  id: string;
  userId: string;
  question: string;
  answer: string;
  modelUsed: string;
  createdAt: string;
  debugCalc?: {
    symbol?: string;
    horizonMonths?: number;
    drift: number;
    vol: number;
    samples: number;
    method: string;
  };
}

export interface AskRequest {
  question: string;
  forceRefresh?: boolean;
  scenarioOverrides?: ScenarioOverrides;
  purpose?: "long_term_growth" | "short_term_pop" | "stability_income" | "not_sure";
}

export interface AskResponse {
  answer: string;
  model: string;
  timestamp: string;
  debugCalc?: {
    symbol?: string;
    horizonMonths?: number;
    drift: number;
    vol: number;
    samples: number;
    method: string;
  };
}


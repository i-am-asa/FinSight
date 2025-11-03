export enum AITaskType {
  PARSE_INPUT = 'PARSE_INPUT',
  PORTFOLIO_INSIGHT = 'PORTFOLIO_INSIGHT',
  SCENARIO_SUMMARY = 'SCENARIO_SUMMARY',
  CHAT_RESPONSE = 'CHAT_RESPONSE',
}

export interface AIParseInputRequest {
  text: string;
}

export interface AIParseInputResponse {
  nameGuess?: string;
  tickerSymbol?: string | null;
  shares?: number;
  avgCost?: number;
  intent?: string;
  accountType?: string;
  confidence?: number;
  _metadata?: {
    modelUsed?: string;
    attempts?: Array<{ modelId: string; success: boolean; error?: string }>;
  };
}

export interface AIPortfolioInsightRequest {
  portfolioSnapshot: {
    positions: Array<{
      ticker: string;
      displayName: string;
      sharesOwned: number;
      avgCostPerShare: number;
      currentPrice?: number;
      sector?: string;
      weight?: number;
    }>;
    totalValue: number;
    cashBalance: number;
    userPreferences: {
      riskProfile?: string;
      goalType?: string;
      timeHorizon?: string;
    };
  };
}

export interface AIPortfolioInsightResponse {
  insights: string[];
  summary: string;
  _metadata?: {
    modelUsed?: string;
    attempts?: Array<{ modelId: string; success: boolean; error?: string }>;
  };
}

export interface AIScenarioSummaryRequest {
  scenario: string;
  before: any;
  after: any;
}

export interface AIScenarioSummaryResponse {
  summary: string;
  keyChanges: string[];
  _metadata?: {
    modelUsed?: string;
    attempts?: Array<{ modelId: string; success: boolean; error?: string }>;
  };
}

export interface AIChatRequest {
  question: string;
  context: {
    portfolioSnapshot: any;
    userPreferences: any;
  };
}

export interface AIChatResponse {
  answer: string;
  _metadata?: {
    modelUsed?: string;
    attempts?: Array<{ modelId: string; success: boolean; error?: string }>;
  };
}


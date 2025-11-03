import { MarketQuote } from '@/lib/market/types';
import { PositionWithMetrics, MarketMetrics, PortfolioSummary } from './types';

export function calculateMarketMetrics(
  position: { sharesOwned: number; avgCostPerShare: number },
  quote: MarketQuote
): MarketMetrics {
  const currentPrice = quote.price;
  const marketValue = currentPrice * position.sharesOwned;
  const costBasisValue = position.avgCostPerShare * position.sharesOwned;
  const unrealizedGain = marketValue - costBasisValue;
  const unrealizedGainPct = costBasisValue > 0 ? (unrealizedGain / costBasisValue) * 100 : 0;

  return {
    currentPrice,
    marketValue,
    costBasisValue,
    unrealizedGain,
    unrealizedGainPct,
    dailyChange: quote.dailyChange * position.sharesOwned,
    dailyChangePct: quote.dailyChangePercent,
  };
}

export function enrichPositionWithQuote(
  position: PositionWithMetrics,
  quote: MarketQuote | null
): PositionWithMetrics {
  if (!quote) {
    return position;
  }

  const metrics = calculateMarketMetrics(position, quote);
  
  return {
    ...position,
    ...metrics,
  };
}

export async function enrichPositionsWithQuotes(
  positions: PositionWithMetrics[],
  getQuote: (ticker: string) => Promise<MarketQuote | null>
): Promise<PositionWithMetrics[]> {
  // Fetch quotes in parallel
  const quotePromises = positions.map((pos) => getQuote(pos.ticker));
  const quotes = await Promise.all(quotePromises);

  // Enrich each position with its quote
  return positions.map((position, index) =>
    enrichPositionWithQuote(position, quotes[index] || null)
  );
}

export function calculatePortfolioSummary(
  positions: PositionWithMetrics[]
): PortfolioSummary {
  let totalMarketValue = 0;
  let totalCostBasis = 0;
  let totalMarketValueForWeighting = 0;
  let weightedChangeSum = 0;

  positions.forEach((position) => {
    const marketValue = position.marketValue || position.costBasisValue || 0;
    const costBasis = position.costBasisValue || position.avgCostPerShare * position.sharesOwned;
    const dailyChangePct = position.dailyChangePct || 0;

    totalMarketValue += marketValue;
    totalCostBasis += costBasis;
    
    // Calculate weighted daily change
    if (marketValue > 0) {
      totalMarketValueForWeighting += marketValue;
      weightedChangeSum += marketValue * dailyChangePct;
    }
  });

  const totalUnrealizedGain = totalMarketValue - totalCostBasis;
  const totalUnrealizedGainPct = totalCostBasis > 0 ? (totalUnrealizedGain / totalCostBasis) * 100 : 0;
  const dailyChangePct = totalMarketValueForWeighting > 0 ? weightedChangeSum / totalMarketValueForWeighting : 0;

  return {
    totalMarketValue,
    totalCostBasis,
    totalUnrealizedGain,
    totalUnrealizedGainPct,
    dailyChangePct,
  };
}


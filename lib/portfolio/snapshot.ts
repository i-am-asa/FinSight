import { prisma } from '@/lib/db';
import { marketDataProvider } from '@/lib/market/provider';
import { enrichPositionsWithQuotes } from './enrichment';
import { PositionWithMetrics, PortfolioSnapshot } from './types';

export async function generatePortfolioSnapshot(userId: string): Promise<PortfolioSnapshot> {
  // Fetch all positions for user
  const positions = await prisma.position.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  });

  // Enrich positions with live quotes
  const enrichedPositions = await enrichPositionsWithQuotes(
    positions as PositionWithMetrics[],
    (ticker) => marketDataProvider.getQuote(ticker)
  );

  // Calculate aggregates
  let totalMarketValue = 0;
  let totalCostBasis = 0;

  enrichedPositions.forEach((position) => {
    const marketValue = position.marketValue || position.costBasisValue || 0;
    const costBasis = position.costBasisValue || position.avgCostPerShare * position.sharesOwned;

    totalMarketValue += marketValue;
    totalCostBasis += costBasis;
  });

  const totalUnrealizedGain = totalMarketValue - totalCostBasis;
  const totalUnrealizedGainPct = totalCostBasis > 0 ? (totalUnrealizedGain / totalCostBasis) * 100 : 0;

  // Calculate exposure breakdown by sectorFinSight
  const sectorMap = new Map<string, number>();
  enrichedPositions.forEach((position) => {
    const marketValue = position.marketValue || position.costBasisValue || 0;
    const sector = position.sectorFinSight || 'Unknown';
    sectorMap.set(sector, (sectorMap.get(sector) || 0) + marketValue);
  });

  const sectors = Array.from(sectorMap.entries())
    .map(([label, value]) => ({
      label,
      valuePct: totalMarketValue > 0 ? (value / totalMarketValue) * 100 : 0,
    }))
    .sort((a, b) => b.valuePct - a.valuePct);

  // Calculate exposure breakdown by assetType
  const assetTypeMap = new Map<string, number>();
  enrichedPositions.forEach((position) => {
    const marketValue = position.marketValue || position.costBasisValue || 0;
    const assetType = position.assetType || 'Unknown';
    assetTypeMap.set(assetType, (assetTypeMap.get(assetType) || 0) + marketValue);
  });

  const assetTypes = Array.from(assetTypeMap.entries())
    .map(([label, value]) => ({
      label,
      valuePct: totalMarketValue > 0 ? (value / totalMarketValue) * 100 : 0,
    }))
    .sort((a, b) => b.valuePct - a.valuePct);

  // Calculate top 3 holdings
  const sortedPositions = [...enrichedPositions].sort((a, b) => {
    const aValue = a.marketValue || a.costBasisValue || 0;
    const bValue = b.marketValue || b.costBasisValue || 0;
    return bValue - aValue;
  });

  const topHoldings = sortedPositions.slice(0, 3).map((position) => {
    const marketValue = position.marketValue || position.costBasisValue || 0;
    return {
      ticker: position.ticker,
      name: position.displayName,
      weightPct: totalMarketValue > 0 ? (marketValue / totalMarketValue) * 100 : 0,
    };
  });

  // Calculate high-growth exposure percentage
  const highGrowthValue = enrichedPositions
    .filter((p) => p.sectorFinSight === 'High-Growth Tech / AI')
    .reduce((sum, p) => sum + (p.marketValue || p.costBasisValue || 0), 0);

  const highGrowthExposurePct = totalMarketValue > 0 ? (highGrowthValue / totalMarketValue) * 100 : 0;

  return {
    totalMarketValue,
    totalCostBasis,
    totalUnrealizedGain,
    totalUnrealizedGainPct,
    sectors,
    assetTypes,
    topHoldings,
    highGrowthExposurePct,
    positionCount: enrichedPositions.length,
  };
}




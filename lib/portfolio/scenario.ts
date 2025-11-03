import { PortfolioSnapshot, ScenarioSnapshot, PositionWithMetrics, ScenarioOverrides } from './types';

export function generateScenarioSnapshot(
  baseSnapshot: PortfolioSnapshot,
  positions: PositionWithMetrics[],
  overrides: ScenarioOverrides
): ScenarioSnapshot {
  // Create a copy of positions to modify
  const adjustedPositions = positions.map((position) => {
    const ticker = position.ticker.toUpperCase();
    const override = overrides[ticker];
    
    if (override && typeof override === 'object' && 'priceDropPct' in override && override.priceDropPct !== undefined) {
      // Apply price shock
      const currentPrice = position.currentPrice || position.avgCostPerShare;
      const newPrice = currentPrice * (1 + override.priceDropPct / 100);
      const newMarketValue = newPrice * position.sharesOwned;
      
      return {
        ...position,
        currentPrice: newPrice,
        marketValue: newMarketValue,
      };
    }
    
    return position;
  });

  // Recalculate aggregates
  let totalMarketValue = 0;
  let totalCostBasis = 0;

  adjustedPositions.forEach((position) => {
    const marketValue = position.marketValue || position.costBasisValue || 0;
    const costBasis = position.costBasisValue || position.avgCostPerShare * position.sharesOwned;

    totalMarketValue += marketValue;
    totalCostBasis += costBasis;
  });

  const totalUnrealizedGain = totalMarketValue - totalCostBasis;
  const totalUnrealizedGainPct = totalCostBasis > 0 ? (totalUnrealizedGain / totalCostBasis) * 100 : 0;

  // Recalculate exposure breakdown by sectorFinSight
  const sectorMap = new Map<string, number>();
  adjustedPositions.forEach((position) => {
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

  // Recalculate top 3 holdings
  const sortedPositions = [...adjustedPositions].sort((a, b) => {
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

  // Recalculate high-growth exposure percentage
  const highGrowthValue = adjustedPositions
    .filter((p) => p.sectorFinSight === 'High-Growth Tech / AI')
    .reduce((sum, p) => sum + (p.marketValue || p.costBasisValue || 0), 0);

  const highGrowthExposurePct = totalMarketValue > 0 ? (highGrowthValue / totalMarketValue) * 100 : 0;

  // Build note and projected capital
  let note: string | undefined;
  const projectedAdditionalCapitalPerYear = overrides.cashMonthlyDCA && typeof overrides.cashMonthlyDCA === 'number' ? overrides.cashMonthlyDCA * 12 : undefined;
  
  if (projectedAdditionalCapitalPerYear && overrides.cashMonthlyDCA && typeof overrides.cashMonthlyDCA === 'number') {
    note = `This scenario assumes adding $${overrides.cashMonthlyDCA} per month ($${projectedAdditionalCapitalPerYear} per year) going forward.`;
  }

  const priceShocks: string[] = [];
  Object.keys(overrides).forEach((key) => {
    if (key !== 'cashMonthlyDCA') {
      const override = overrides[key];
      if (override && typeof override === 'object' && 'priceDropPct' in override && override.priceDropPct !== undefined) {
        priceShocks.push(`${key}: ${override.priceDropPct}%`);
      }
    }
  });
  
  if (priceShocks.length > 0 && note) {
    note += ` Price changes: ${priceShocks.join(', ')}.`;
  } else if (priceShocks.length > 0) {
    note = `Price changes: ${priceShocks.join(', ')}.`;
  }

  return {
    totalMarketValue,
    totalCostBasis,
    totalUnrealizedGain,
    totalUnrealizedGainPct,
    sectors,
    topHoldings,
    highGrowthExposurePct,
    projectedAdditionalCapitalPerYear,
    note,
  };
}


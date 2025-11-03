import { getHistorical } from "@/lib/market/history";

export interface ForecastRange {
  expReturn: number;  // Expected return multiplier (e.g., 1.05 = +5%)
  rangeLow: number;   // Low bound multiplier (90% confidence)
  rangeHigh: number;  // High bound multiplier (90% confidence)
  lowPct: string;     // Low bound as percentage (e.g., "-5.2")
  highPct: string;    // High bound as percentage (e.g., "+6.1")
  midPct: string;     // Midpoint as percentage (e.g., "+0.5")
  calcMeta: {
    drift: number;    // Annualized drift
    vol: number;      // Annualized volatility
    samples: number;  // Number of return samples used
  };
}

/**
 * Estimate forecast range using Geometric Brownian Motion (GBM)
 * based on historical price volatility and drift.
 * 
 * @param symbol Stock ticker symbol
 * @param horizonMonths Forecast horizon in months (default: 1)
 * @returns Forecast range with expected return and 90% confidence bounds, or null if insufficient data
 */
export async function estimateRange(
  symbol: string,
  horizonMonths = 1
): Promise<ForecastRange | null> {
  try {
    const hist = await getHistorical(symbol);
    
    if (!hist || !hist.prices || hist.prices.length < 30) {
      console.warn(`Insufficient historical data for ${symbol}`);
      return null;
    }

    const prices = hist.prices;
    
    // Calculate log returns: log(price[i] / price[i-1])
    const returns: number[] = [];
    for (let i = 1; i < prices.length; i++) {
      if (prices[i - 1] > 0 && prices[i] > 0) {
        returns.push(Math.log(prices[i] / prices[i - 1]));
      }
    }

    if (returns.length < 10) {
      console.warn(`Insufficient returns data for ${symbol}`);
      return null;
    }

    // Compute mean return and standard deviation
    const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
    
    // Sample standard deviation (using n-1 for unbiased estimate)
    const variance = returns
      .map(r => (r - mean) ** 2)
      .reduce((a, b) => a + b, 0) / (returns.length - 1);
    const std = Math.sqrt(variance);

    // Annualize drift and volatility
    // 252 trading days per year
    const drift = mean * 252;
    const vol = std * Math.sqrt(252);

    // For the forecast horizon
    const months = Math.max(1, Math.min(horizonMonths, 12)); // Clamp between 1-12 months
    const mu = drift * (months / 12);
    const sigma = vol * Math.sqrt(months / 12);

    // Compute 90% confidence interval (1.64 standard deviations for two-tailed)
    // exp(mu) gives the expected return multiplier
    // exp(mu - 1.64*sigma) gives the low bound
    // exp(mu + 1.64*sigma) gives the high bound
    const expReturn = Math.exp(mu);
    const rangeLow = Math.exp(mu - 1.64 * sigma);
    const rangeHigh = Math.exp(mu + 1.64 * sigma);

    // Calculate formatted percentages
    const lowPct = ((rangeLow - 1) * 100).toFixed(1);
    const highPct = ((rangeHigh - 1) * 100).toFixed(1);
    const midPct = (((rangeHigh + rangeLow) / 2 - 1) * 100).toFixed(1);

    return {
      expReturn,
      rangeLow,
      rangeHigh,
      lowPct,
      highPct,
      midPct,
      calcMeta: {
        drift,
        vol,
        samples: returns.length,
      },
    };
  } catch (error) {
    console.error(`Error estimating range for ${symbol}:`, error);
    return null;
  }
}


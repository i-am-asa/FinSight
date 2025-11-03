export interface HistoricalData {
  change30d: number;
  trend: "uptrend" | "downtrend" | "flat";
  prices: number[]; // Last 60 days, oldest to newest (chronological order)
}

export async function getHistorical(symbol: string): Promise<HistoricalData | null> {
  const apiKey = process.env.ALPHA_KEY;
  if (!apiKey) {
    console.warn("ALPHA_KEY not configured for historical data");
    return null;
  }

  try {
    const upper = symbol.toUpperCase();
    const url = `https://www.alphavantage.co/query?function=TIME_SERIES_DAILY_ADJUSTED&symbol=${upper}&apikey=${apiKey}`;
    
    const response = await fetch(url);
    if (!response.ok) {
      console.warn(`Alpha Vantage historical API returned ${response.status}`);
      return null;
    }

    const data = await response.json();
    
    // Check for API error messages
    if (data["Error Message"]) {
      console.warn(`Alpha Vantage error: ${data["Error Message"]}`);
      return null;
    }
    
    if (data["Note"]) {
      console.warn("Alpha Vantage rate limit reached");
      return null;
    }

    const timeSeries = data["Time Series (Daily)"];
    if (!timeSeries) {
      console.warn("No time series data in Alpha Vantage response");
      return null;
    }

    // Get last 60 days of data (most recent first in API response)
    const days = Object.entries(timeSeries)
      .sort(([a], [b]) => b.localeCompare(a)) // Sort descending (newest first)
      .slice(0, 60);
    
    if (days.length < 30) {
      console.warn("Insufficient historical data");
      return null;
    }

    // Parse prices and reverse to chronological order (oldest to newest) for GBM calculations
    const pricesDesc = days.map(([_, dayData]: [string, any]) => {
      const closePrice = parseFloat(dayData["4. close"] || dayData["5. adjusted close"] || "0");
      return closePrice;
    }).filter(p => p > 0);

    if (pricesDesc.length < 30) {
      console.warn("Could not parse price data");
      return null;
    }

    // Reverse to chronological order (oldest first) for GBM calculations
    const prices = pricesDesc.reverse();

    // Calculate 30-day change: (most recent - oldest of last 30) / oldest * 100
    const last30Prices = prices.slice(-30);
    const mostRecent = last30Prices[last30Prices.length - 1];
    const oldestOf30 = last30Prices[0];
    const change30d = ((mostRecent - oldestOf30) / oldestOf30) * 100;

    // Determine trend
    const trend: "uptrend" | "downtrend" | "flat" = 
      change30d > 1 ? "uptrend" :
      change30d < -1 ? "downtrend" :
      "flat";

    return { change30d, trend, prices };
  } catch (error) {
    console.error("Error fetching historical data:", error);
    return null;
  }
}


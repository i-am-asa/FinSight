export const PROVIDERS = ["polygon", "finnhub", "alpha", "yahoo"] as const;

export interface QuoteResult {
  price: number;
  provider: string;
  change?: number;
  changePercent?: string;
}

export async function getQuote(symbol: string): Promise<QuoteResult> {
  const upper = symbol.toUpperCase();

  for (const p of PROVIDERS) {
    try {
      if (p === "polygon") {
        const apiKey = process.env.POLYGON_KEY;
        if (!apiKey) continue;
        
        // Use previous close endpoint (available on free tier)
        const r = await fetch(`https://api.polygon.io/v2/aggs/ticker/${upper}/prev?apiKey=${apiKey}`);
        if (!r.ok) continue;
        
        const d = await r.json();
        // Previous close returns array in results, get close price (c)
        if (d.results && d.results.length > 0 && d.results[0].c) {
          const closePrice = d.results[0].c;
          const openPrice = d.results[0].o || closePrice;
          const change = closePrice - openPrice;
          const changePercent = openPrice ? ((change / openPrice) * 100).toFixed(2) + '%' : undefined;
          return { 
            price: closePrice, 
            change: change !== 0 ? change : undefined,
            changePercent,
            provider: "polygon" 
          };
        }
      }

      if (p === "finnhub") {
        const token = process.env.FINNHUB_KEY;
        if (!token) continue;
        
        const r = await fetch(`https://finnhub.io/api/v1/quote?symbol=${upper}&token=${token}`);
        if (!r.ok) continue;
        
        const d = await r.json();
        if (d.c && typeof d.c === 'number') {
          return { 
            price: d.c, 
            change: d.d,
            changePercent: d.dp ? `${d.dp}%` : undefined,
            provider: "finnhub" 
          };
        }
      }

      if (p === "alpha") {
        const apiKey = process.env.ALPHA_KEY;
        if (!apiKey) continue;
        
        const r = await fetch(`https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${upper}&apikey=${apiKey}`);
        if (!r.ok) continue;
        
        const d = await r.json();
        const gq = d["Global Quote"];
        if (gq && gq["05. price"]) {
          return {
            price: Number(gq["05. price"]),
            change: Number(gq["09. change"]) || undefined,
            changePercent: gq["10. change percent"] || undefined,
            provider: "alpha"
          };
        }
      }

      // Yahoo fallback (no key required)
      const r = await fetch(`https://query1.finance.yahoo.com/v7/finance/quote?symbols=${upper}`);
      if (!r.ok) continue;
      
      const d = await r.json();
      const q = d.quoteResponse?.result?.[0];
      if (q?.regularMarketPrice) {
        return { 
          price: q.regularMarketPrice, 
          change: q.regularMarketChange,
          changePercent: q.regularMarketChangePercent ? `${q.regularMarketChangePercent.toFixed(2)}%` : undefined,
          provider: "yahoo" 
        };
      }
    } catch (err) {
      // Continue to next provider on error
      continue;
    }
  }
  
  throw new Error(`No market data available for ${symbol}`);
}


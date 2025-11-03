import {
  MarketDataProvider,
  MarketQuote,
  MarketMetadata,
  SymbolSearchResult,
} from './types';
import { resolveTickerSymbol } from './ticker-resolver';

// Simple in-memory cache
const cache = new Map<string, { data: any; timestamp: number }>();
const CACHE_TTL = 60000; // 1 minute

function getCached<T>(key: string): T | null {
  const cached = cache.get(key);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data as T;
  }
  return null;
}

function setCached<T>(key: string, data: T): void {
  cache.set(key, { data, timestamp: Date.now() });
}

export class YFinanceProvider implements MarketDataProvider {
  async searchSymbol(query: string): Promise<SymbolSearchResult[]> {
    const cacheKey = `search:${query.toLowerCase().trim()}`;
    const cached = getCached<SymbolSearchResult[]>(cacheKey);
    if (cached) return cached;

    try {
      const cleanedQuery = query.trim();
      const ticker = cleanedQuery.toUpperCase();
      
      // Step 1: Try direct ticker lookup first (if it looks like a ticker)
      const looksLikeTicker = /^[A-Z]{1,5}$/.test(ticker) || /^[A-Z]{1,4}[0-9]$/.test(ticker);
      
      if (looksLikeTicker) {
        try {
          const quote = await this.getQuote(ticker);
          if (quote) {
            const metadata = await this.getMetadata(ticker);
            const result: SymbolSearchResult[] = [{
              ticker: quote.ticker,
              name: quote.name,
              sector: metadata?.sector,
              assetType: metadata?.assetType,
            }];
            setCached(cacheKey, result);
            return result;
          }
        } catch (error) {
          // Continue to ticker resolution if direct lookup fails
          console.warn(`Direct ticker lookup failed for ${ticker}, trying resolver...`);
        }
      }

      // Step 2: Use ticker resolver to convert company name to ticker
      const resolvedTickers = await resolveTickerSymbol(cleanedQuery);
      
      if (resolvedTickers.length > 0) {
        // Get full metadata for resolved tickers
        const enrichedResults: SymbolSearchResult[] = [];
        
        for (const resolved of resolvedTickers.slice(0, 5)) { // Limit to top 5 results
          try {
            const quote = await this.getQuote(resolved.ticker);
            const metadata = await this.getMetadata(resolved.ticker);
            
            enrichedResults.push({
              ticker: resolved.ticker,
              name: quote?.name || resolved.name,
              sector: metadata?.sector || resolved.sector,
              assetType: metadata?.assetType || resolved.assetType,
            });
          } catch (error) {
            // Use resolver data even if quote fetch fails
            enrichedResults.push(resolved);
          }
        }

        if (enrichedResults.length > 0) {
          setCached(cacheKey, enrichedResults);
          return enrichedResults;
        }
      }

      // Step 3: Fallback - try common variations
      const variations = [
        ticker,
        cleanedQuery.replace(/\s+/g, ''),
        cleanedQuery.replace(/[^a-zA-Z0-9]/g, ''),
      ];

      for (const variation of variations) {
        try {
          const q = await this.getQuote(variation.toUpperCase());
          if (q) {
            const md = await this.getMetadata(variation.toUpperCase());
            const result: SymbolSearchResult[] = [{
              ticker: q.ticker,
              name: q.name,
              sector: md?.sector,
              assetType: md?.assetType,
            }];
            setCached(cacheKey, result);
            return result;
          }
        } catch {
          // Continue to next variation
        }
      }

      // Return empty array if nothing works - this allows fallback in UI
      return [];
    } catch (error) {
      console.error('Symbol search error:', error);
      // Return empty array instead of throwing - allows graceful degradation
      return [];
    }
  }

  async getQuote(ticker: string): Promise<MarketQuote | null> {
    const cacheKey = `quote:${ticker.toUpperCase()}`;
    const cached = getCached<MarketQuote>(cacheKey);
    if (cached) return cached;

    try {
      // Using Yahoo Finance API via yahoo-finance2 (or similar free endpoint)
      // For Sprint 1, we'll use a simple fetch approach
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${ticker.toUpperCase()}?interval=1d&range=1d`;
      
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Failed to fetch quote for ${ticker}`);
      }

      const data = await response.json();
      const result = data.chart?.result?.[0];
      
      if (!result || !result.meta) {
        return null;
      }

      const meta = result.meta;
      const currentPrice = meta.regularMarketPrice || meta.previousClose || 0;
      const previousClose = meta.previousClose || currentPrice;
      const change = currentPrice - previousClose;
      const changePercent = previousClose ? (change / previousClose) * 100 : 0;

      const quote: MarketQuote = {
        ticker: ticker.toUpperCase(),
        name: meta.longName || meta.shortName || ticker,
        price: currentPrice,
        dailyChange: change,
        dailyChangePercent: changePercent,
        dividendYield: meta.trailingAnnualDividendYield ? meta.trailingAnnualDividendYield * 100 : undefined,
      };

      setCached(cacheKey, quote);
      return quote;
    } catch (error) {
      console.error(`Quote error for ${ticker}:`, error);
      return null;
    }
  }

  async getMetadata(ticker: string): Promise<MarketMetadata | null> {
    const cacheKey = `metadata:${ticker.toUpperCase()}`;
    const cached = getCached<MarketMetadata>(cacheKey);
    if (cached) return cached;

    try {
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${ticker.toUpperCase()}?interval=1d&range=1d`;
      
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Failed to fetch metadata for ${ticker}`);
      }

      const data = await response.json();
      const result = data.chart?.result?.[0];
      
      if (!result || !result.meta) {
        return null;
      }

      const meta = result.meta;
      
      // Infer asset type from name/sector
      let assetType: string | undefined = 'stock';
      const name = (meta.longName || meta.shortName || '').toLowerCase();
      if (name.includes('etf') || name.includes('exchange traded fund')) {
        assetType = 'ETF';
      } else if (name.includes('reit') || name.includes('real estate')) {
        assetType = 'REIT';
      }

      const metadata: MarketMetadata = {
        ticker: ticker.toUpperCase(),
        name: meta.longName || meta.shortName || ticker,
        sector: meta.sector || undefined,
        industry: meta.industry || undefined,
        assetType,
      };

      setCached(cacheKey, metadata);
      return metadata;
    } catch (error) {
      console.error(`Metadata error for ${ticker}:`, error);
      return null;
    }
  }
}

// Export singleton instance
export const marketDataProvider: MarketDataProvider = new YFinanceProvider();


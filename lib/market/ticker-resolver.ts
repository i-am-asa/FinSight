import { SymbolSearchResult } from './types';

// Cache for ticker resolution results
const resolverCache = new Map<string, { data: SymbolSearchResult[]; timestamp: number }>();
const RESOLVER_CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours

function getCachedResolver(key: string): SymbolSearchResult[] | null {
  const cached = resolverCache.get(key);
  if (cached && Date.now() - cached.timestamp < RESOLVER_CACHE_TTL) {
    return cached.data;
  }
  return null;
}

function setCachedResolver(key: string, data: SymbolSearchResult[]): void {
  resolverCache.set(key, { data, timestamp: Date.now() });
}

/**
 * Checks if a string looks like a ticker symbol (short, uppercase, alphanumeric)
 */
function looksLikeTicker(input: string): boolean {
  const cleaned = input.trim().toUpperCase();
  // Tickers are typically 1-5 characters, mostly letters, sometimes with numbers
  return /^[A-Z]{1,5}$/.test(cleaned) || /^[A-Z]{1,4}[0-9]$/.test(cleaned);
}

/**
 * Resolves company name to ticker symbol using Yahoo Finance search API
 */
export async function resolveTickerSymbol(
  query: string
): Promise<SymbolSearchResult[]> {
  const cacheKey = `resolve:${query.toLowerCase().trim()}`;
  const cached = getCachedResolver(cacheKey);
  if (cached) return cached;

  try {
    // If it already looks like a ticker, skip resolution
    if (looksLikeTicker(query)) {
      return [];
    }

    // Use Yahoo Finance search API to find ticker symbols
    const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(query)}&quotesCount=5&newsCount=0`;
    
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; FinSight/1.0)',
      },
    });

    if (!response.ok) {
      console.warn(`Yahoo Finance search API returned ${response.status} for query: ${query}`);
      return [];
    }

    const data = await response.json();
    
    if (!data.quotes || !Array.isArray(data.quotes)) {
      return [];
    }

    // Filter and format results
    const results: SymbolSearchResult[] = data.quotes
      .filter((quote: any) => {
        // Only include equity/ETF results, exclude forex, crypto, etc.
        const quoteType = quote.quoteType?.toLowerCase();
        return quoteType === 'equity' || quoteType === 'etf' || quoteType === 'mutualfund';
      })
      .map((quote: any) => {
        let assetType: string | undefined = 'stock';
        
        if (quote.quoteType?.toLowerCase() === 'etf') {
          assetType = 'ETF';
        } else if (quote.quoteType?.toLowerCase() === 'mutualfund') {
          assetType = 'ETF';
        }

        return {
          ticker: quote.symbol || quote.ticker || '',
          name: quote.longname || quote.shortname || quote.name || quote.symbol || '',
          sector: quote.sector || undefined,
          assetType,
        };
      })
      .filter((result: SymbolSearchResult) => result.ticker && result.ticker.length > 0);

    // Cache successful results
    if (results.length > 0) {
      setCachedResolver(cacheKey, results);
    }

    return results;
  } catch (error) {
    console.error(`Error resolving ticker for "${query}":`, error);
    return [];
  }
}

/**
 * Clears the ticker resolver cache
 */
export function clearTickerResolverCache(): void {
  resolverCache.clear();
}


// Ticker to domain mapping for well-known companies
const TICKER_DOMAIN_MAP: Record<string, string> = {
  AAPL: 'apple.com',
  GOOGL: 'google.com',
  GOOG: 'google.com',
  MSFT: 'microsoft.com',
  AMZN: 'amazon.com',
  NVDA: 'nvidia.com',
  META: 'meta.com',
  TSLA: 'tesla.com',
  NFLX: 'netflix.com',
  DIS: 'disney.com',
  JPM: 'jpmorgan.com',
  V: 'visa.com',
  MA: 'mastercard.com',
  WMT: 'walmart.com',
  JNJ: 'jnj.com',
  PG: 'pg.com',
  SCHD: 'schwab.com',
  VTI: 'vanguard.com',
  SPY: 'spdrs.com',
};

// Color palette for placeholder avatars
const AVATAR_COLORS = [
  '#3b82f6', // blue
  '#10b981', // green
  '#8b5cf6', // purple
  '#ec4899', // pink
  '#6366f1', // indigo
  '#ef4444', // red
  '#f59e0b', // yellow
  '#14b8a6', // teal
];

/**
 * Generates a colored placeholder avatar SVG for a ticker symbol
 */
function generatePlaceholderAvatar(ticker: string): string {
  const initial = ticker.charAt(0).toUpperCase();
  const colorIndex = ticker.charCodeAt(0) % AVATAR_COLORS.length;
  const bgColor = AVATAR_COLORS[colorIndex];

  // Create SVG data URL
  const svg = `<svg width="32" height="32" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg"><rect width="32" height="32" fill="${bgColor}" rx="6"/><text x="16" y="22" font-family="system-ui, -apple-system" font-size="14" font-weight="600" fill="white" text-anchor="middle">${initial}</text></svg>`;

  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/**
 * Gets company logo URL using favicon service
 */
export function getCompanyLogoUrl(ticker: string, name?: string): string | null {
  const domain = TICKER_DOMAIN_MAP[ticker.toUpperCase()];
  if (domain) {
    return `https://www.google.com/s2/favicons?domain=${domain}&sz=64`;
  }
  return null;
}

/**
 * Gets company logo URL with fallback to placeholder avatar
 */
export function getCompanyLogoUrlWithFallback(ticker: string, name?: string): string {
  const logoUrl = getCompanyLogoUrl(ticker, name);
  if (logoUrl) {
    return logoUrl;
  }
  return generatePlaceholderAvatar(ticker);
}



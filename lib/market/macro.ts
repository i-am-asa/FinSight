export interface MacroContext {
  summary: string;
  rates: "dovish" | "hawkish" | "neutral";
  inflation: "easing" | "rising" | "steady";
}

// Simple in-memory cache (5 minute TTL)
let cache: { data: MacroContext; timestamp: number } | null = null;
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

function summarizeNews(feed: any[]): MacroContext {
  const titles = feed
    .map((n: any) => (n.title || "").toLowerCase())
    .join(" ");
  
  const descriptions = feed
    .map((n: any) => (n.summary || "").toLowerCase())
    .join(" ");
  
  const combinedText = `${titles} ${descriptions}`;

  // Rate sentiment analysis
  let rates: "dovish" | "hawkish" | "neutral" = "neutral";
  if (combinedText.includes("rate cut") || combinedText.includes("rates cut") || combinedText.includes("cutting rates")) {
    rates = "dovish";
  } else if (combinedText.includes("rate hike") || combinedText.includes("rates hike") || combinedText.includes("raising rates") || combinedText.includes("hiking rates")) {
    rates = "hawkish";
  }

  // Inflation sentiment analysis
  let inflation: "easing" | "rising" | "steady" = "steady";
  if (combinedText.includes("inflation cooling") || combinedText.includes("inflation easing") || combinedText.includes("inflation down")) {
    inflation = "easing";
  } else if (combinedText.includes("inflation rising") || combinedText.includes("inflation up") || combinedText.includes("inflation accelerating")) {
    inflation = "rising";
  }

  // Create summary from news titles and descriptions
  const summaries = feed
    .slice(0, 10)
    .map((n: any) => n.title || n.summary || "")
    .filter(Boolean)
    .join(" ");
  
  const summary = summaries.substring(0, 400) || "No recent macro news available.";

  return { summary, rates, inflation };
}

export async function getMacroContext(): Promise<MacroContext> {
  // Check cache first
  if (cache && Date.now() - cache.timestamp < CACHE_TTL) {
    return cache.data;
  }

  const apiKey = process.env.ALPHA_KEY;
  if (!apiKey) {
    console.warn("ALPHA_KEY not configured for macro data");
    return {
      summary: "Macro data unavailable - API key not configured.",
      rates: "neutral",
      inflation: "steady",
    };
  }

  try {
    // Fetch news sentiment for technology and markets topics
    const url = `https://www.alphavantage.co/query?function=NEWS_SENTIMENT&topics=technology,markets&apikey=${apiKey}&limit=20`;
    
    const response = await fetch(url);
    if (!response.ok) {
      console.warn(`Alpha Vantage macro API returned ${response.status}`);
      return {
        summary: "Macro data temporarily unavailable.",
        rates: "neutral",
        inflation: "steady",
      };
    }

    const data = await response.json();
    
    // Check for API error messages
    if (data["Error Message"]) {
      console.warn(`Alpha Vantage error: ${data["Error Message"]}`);
      return {
        summary: "Macro data unavailable - API error.",
        rates: "neutral",
        inflation: "steady",
      };
    }
    
    if (data["Note"]) {
      console.warn("Alpha Vantage rate limit reached for macro data");
      return {
        summary: "Macro data temporarily unavailable - rate limit reached.",
        rates: "neutral",
        inflation: "steady",
      };
    }

    const feed = data.feed || [];
    
    if (!feed || feed.length === 0) {
      console.warn("No news feed data from Alpha Vantage");
      return {
        summary: "No recent macro news available.",
        rates: "neutral",
        inflation: "steady",
      };
    }

    const macroContext = summarizeNews(feed);
    
    // Update cache
    cache = {
      data: macroContext,
      timestamp: Date.now(),
    };
    
    return macroContext;
  } catch (error) {
    console.error("Error fetching macro context:", error);
    return {
      summary: "Macro data temporarily unavailable.",
      rates: "neutral",
      inflation: "steady",
    };
  }
}



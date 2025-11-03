export const thematicExposures: Record<string, string[]> = {
  "defensive healthcare": ["UNH", "JNJ", "PFE"],
  "income dividend": ["SCHD", "KO", "PEP"],
  "broad market": ["VOO", "VTI"],
  "growth tech": ["NVDA", "MSFT", "GOOGL"],
};

export function findTheme(themeQuery: string): string | null {
  const normalized = themeQuery.toLowerCase().trim();
  
  // Direct match
  if (thematicExposures[normalized]) {
    return normalized;
  }
  
  // Partial match
  for (const [key, _] of Object.entries(thematicExposures)) {
    if (key.includes(normalized) || normalized.includes(key)) {
      return key;
    }
  }
  
  // Keyword matching
  if (normalized.includes("defensive") && normalized.includes("healthcare")) {
    return "defensive healthcare";
  }
  if (normalized.includes("income") || normalized.includes("dividend")) {
    return "income dividend";
  }
  if (normalized.includes("broad") || normalized.includes("market")) {
    return "broad market";
  }
  if (normalized.includes("growth") || normalized.includes("tech")) {
    return "growth tech";
  }
  
  return null;
}



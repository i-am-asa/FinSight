export type Intent = "greeting" | "portfolio_question" | "scenario_question" | "casual" | "other";

export function detectIntent(message: string): Intent {
  const text = message.toLowerCase().trim();
  
  // Greeting detection
  if (/^(hi|hey|hello|yo)$/.test(text) || 
      text.includes("how are") || 
      text.includes("what's up")) {
    return "greeting";
  }
  
  // Very short, non-financial small talk (casual intent)
  if (text.length < 6 && !/invest|drop|gain|sector|risk|buy|sell|price/.test(text)) {
    return "casual";
  }
  
  // Scenario question detection
  if (text.includes("what if") || 
      text.includes("drop") || 
      text.includes("falls") ||
      text.includes("scenario")) {
    return "scenario_question";
  }
  
  // Portfolio question detection
  if (text.includes("invest") || 
      text.includes("risk") || 
      text.includes("exposure") ||
      text.includes("allocation") || 
      text.includes("sector") || 
      text.includes("gain") ||
      text.includes("loss") ||
      text.includes("performance") ||
      text.includes("portfolio") ||
      text.includes("holding")) {
    return "portfolio_question";
  }
  
  return "other";
}


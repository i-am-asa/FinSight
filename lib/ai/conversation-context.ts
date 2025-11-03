export type RiskIntent = "aggressive" | "balanced" | "defensive";
export type ResponseMode = "short" | "medium" | "deep";

export function getConversationContext(userText: string): {
  riskIntent: RiskIntent;
  responseMode: ResponseMode;
} {
  const t = userText.toLowerCase().trim();
  const words = t.split(/\s+/).filter(Boolean);

  // riskIntent inference
  let riskIntent: RiskIntent = "balanced";
  
  if (
    t.includes("aggressive") ||
    t.includes("upside") ||
    t.includes("fast gains") ||
    t.includes("short term") ||
    t.includes("quick profit") ||
    t.includes("run it up") ||
    t.includes("more growth") ||
    t.includes("push harder") ||
    t.includes("growth") ||
    t.includes("fast") ||
    t.includes("profit") ||
    t.includes("ride this") ||
    t.includes("make money")
  ) {
    riskIntent = "aggressive";
  } else if (
    t.includes("safe") ||
    t.includes("safer") ||
    t.includes("protect") ||
    t.includes("stability") ||
    t.includes("defensive") ||
    t.includes("steady") ||
    t.includes("income") ||
    t.includes("dividend") ||
    t.includes("lower risk") ||
    t.includes("less volatile") ||
    t.includes("stable")
  ) {
    riskIntent = "defensive";
  }

  // responseMode inference
  let responseMode: ResponseMode = "medium";
  
  const isShortQuestion = words.length <= 8 && t.endsWith("?");
  
  if (isShortQuestion) {
    responseMode = "short";
  } else if (
    t.includes("explain") ||
    t.includes("walk me through") ||
    t.includes("help me understand") ||
    t.includes("what should i do") ||
    t.includes("should i") ||
    t.includes("guide me") ||
    t.includes("tell me more") ||
    t.includes("break it down")
  ) {
    responseMode = "deep";
  }

  return { riskIntent, responseMode };
}



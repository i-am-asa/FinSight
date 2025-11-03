import { callAnyProviderWithFallback } from '@/lib/ai/smart-provider';

const INSIGHT_FALLBACK_CHAIN = [
  'gpt-4o-mini',
  'gpt-3.5-turbo',
  'gpt-4o',
  'gemini-pro-latest',
  'gemini-flash-latest',
  'gemini-2.0-flash',
];

const FINSIGHT_SECTOR_BUCKETS = [
  'High-Growth Tech / AI',
  'Dividend / Defensive Income',
  'Financials / Banks',
  'Energy / Commodities',
  'Industrial / Manufacturing',
  'Consumer / Discretionary',
  'Healthcare / Biopharma',
  'Utilities / Infrastructure',
];

export interface SectorClassificationInput {
  ticker: string;
  name: string;
  sectorRaw?: string | null;
  assetType?: string | null;
  description?: string | null;
}

export async function classifyFinSightSector(
  input: SectorClassificationInput
): Promise<string | null> {
  const { ticker, name, sectorRaw, assetType, description } = input;

  const systemPrompt = `You are classifying a company or ETF for an investment dashboard. The goal is to group holdings by exposure type in a way a normal investor understands, not by GICS classification. Based on the ticker, name, official sector, asset type, and description, choose exactly ONE label from this list:

${FINSIGHT_SECTOR_BUCKETS.map((bucket, i) => `${i + 1}. ${bucket}`).join('\n')}

Return ONLY the label text, nothing else. No explanations, no markdown, no additional text.`;

  const userPrompt = `Classify this holding:

Ticker: ${ticker}
Name: ${name}
Official Sector: ${sectorRaw || 'Unknown'}
Asset Type: ${assetType || 'stock'}
Description: ${description || 'No description available'}

Return only the label from the list above.`;

  try {
    const result = await callAnyProviderWithFallback(
      userPrompt,
      systemPrompt,
      0.3, // Lower temperature for more consistent classification
      undefined, // maxTokens
      'openai', // preferProvider
      INSIGHT_FALLBACK_CHAIN
    );

    const classification = result.data.trim();

    // Validate the classification matches one of our buckets
    const matchedBucket = FINSIGHT_SECTOR_BUCKETS.find(
      (bucket) => bucket.toLowerCase() === classification.toLowerCase()
    );

    if (matchedBucket) {
      return matchedBucket;
    }

    // If the AI returned something close but not exact, try to match
    const normalizedClassification = classification.toLowerCase();
    for (const bucket of FINSIGHT_SECTOR_BUCKETS) {
      if (
        normalizedClassification.includes(bucket.toLowerCase().split(' / ')[0]) ||
        bucket.toLowerCase().includes(normalizedClassification.split(' / ')[0])
      ) {
        return bucket;
      }
    }

    console.warn(`Unmatched sector classification: "${classification}" for ${ticker}`);
    return null;
  } catch (error) {
    console.error(`Error classifying sector for ${ticker}:`, error);
    return null;
  }
}


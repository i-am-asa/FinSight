import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { marketDataProvider } from '@/lib/market/provider';
import { enrichPositionsWithQuotes, calculatePortfolioSummary } from '@/lib/portfolio/enrichment';
import { classifyFinSightSector } from '@/lib/portfolio/sector-classifier';
import { PositionWithMetrics } from '@/lib/portfolio/types';

async function getDemoUser() {
  const user = await prisma.user.findUnique({
    where: { email: 'demo@finsight.app' },
  });
  
  if (!user) {
    // Create demo user if doesn't exist
    return await prisma.user.create({
      data: {
        email: 'demo@finsight.app',
        name: 'Demo User',
        riskProfile: 'moderate',
        goalType: 'balanced',
        timeHorizon: 'long_term',
      },
    });
  }
  
  return user;
}

export async function GET(request: NextRequest) {
  try {
    const user = await getDemoUser();
    
    const positions = await prisma.position.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
    });

    // Backfill sectors for positions that don't have sectorFinSight
    const positionsToUpdate = positions.filter(p => !p.sectorFinSight);
    for (const position of positionsToUpdate) {
      try {
        // Fetch metadata if not already present
        let sectorRaw = position.sectorRaw;
        let assetType = position.assetType;
        let description: string | null = null;

        if (!sectorRaw || !assetType) {
          try {
            const metadata = await marketDataProvider.getMetadata(position.ticker);
            if (metadata) {
              sectorRaw = metadata.sector || sectorRaw;
              assetType = metadata.assetType || assetType;
              description = metadata.name || null;
            }
          } catch (error) {
            console.warn(`Failed to fetch metadata for ${position.ticker}:`, error);
          }
        }

        // Classify sector
        const sectorFinSight = await classifyFinSightSector({
          ticker: position.ticker,
          name: position.displayName,
          sectorRaw: sectorRaw || null,
          assetType: assetType || null,
          description,
        });

        if (sectorFinSight) {
          // Update position in database
          await prisma.position.update({
            where: { id: position.id },
            data: {
              sectorFinSight,
              sectorRaw: sectorRaw || position.sectorRaw,
              assetType: assetType || position.assetType,
            },
          });
          // Update local position object
          position.sectorFinSight = sectorFinSight;
          position.sectorRaw = sectorRaw || position.sectorRaw;
          position.assetType = assetType || position.assetType;
        }
      } catch (error) {
        console.error(`Failed to backfill sector for ${position.ticker}:`, error);
        // Continue with other positions
      }
    }

    // Enrich positions with live quotes
    const enrichedPositions = await enrichPositionsWithQuotes(
      positions as PositionWithMetrics[],
      (ticker) => marketDataProvider.getQuote(ticker)
    );

    return NextResponse.json(enrichedPositions);
  } catch (error) {
    console.error('Error fetching positions:', error);
    return NextResponse.json(
      { error: 'Failed to fetch positions' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getDemoUser();
    const body = await request.json();
    
    const { 
      ticker, 
      displayName, 
      sharesOwned, 
      avgCostPerShare,
      sector,
      assetType,
      accountType,
      intentTag 
    } = body;

    if (!ticker || !sharesOwned || !avgCostPerShare) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    const normalizedTicker = ticker.toUpperCase();
    const finalDisplayName = displayName || ticker;

    // Fetch metadata to get sectorRaw and assetType
    let sectorRaw: string | null = sector || null;
    let finalAssetType: string | null = assetType || null;
    let description: string | null = null;

    try {
      const metadata = await marketDataProvider.getMetadata(normalizedTicker);
      if (metadata) {
        sectorRaw = metadata.sector || sectorRaw;
        finalAssetType = metadata.assetType || finalAssetType;
        description = metadata.name || null;
      }
    } catch (error) {
      console.warn(`Failed to fetch metadata for ${normalizedTicker}:`, error);
      // Continue without metadata
    }

    // Classify FinSight sector using AI
    let sectorFinSight: string | null = null;
    try {
      sectorFinSight = await classifyFinSightSector({
        ticker: normalizedTicker,
        name: finalDisplayName,
        sectorRaw,
        assetType: finalAssetType,
        description,
      });
    } catch (error) {
      console.error(`Failed to classify sector for ${normalizedTicker}:`, error);
      // Continue without classification
    }

    const position = await prisma.position.create({
      data: {
        ticker: normalizedTicker,
        displayName: finalDisplayName,
        sharesOwned: parseFloat(sharesOwned),
        avgCostPerShare: parseFloat(avgCostPerShare),
        sector: sectorRaw || null, // Keep legacy field for backwards compatibility
        sectorRaw: sectorRaw || null,
        sectorFinSight: sectorFinSight || null,
        assetType: finalAssetType || null,
        accountType: accountType || null,
        intentTag: intentTag || null,
        userId: user.id,
      },
    });

    return NextResponse.json(position, { status: 201 });
  } catch (error) {
    console.error('Error creating position:', error);
    return NextResponse.json(
      { error: 'Failed to create position' },
      { status: 500 }
    );
  }
}


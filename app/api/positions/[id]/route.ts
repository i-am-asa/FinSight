import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { marketDataProvider } from '@/lib/market/provider';
import { classifyFinSightSector } from '@/lib/portfolio/sector-classifier';

async function getDemoUser() {
  const user = await prisma.user.findUnique({
    where: { email: 'demo@finsight.app' },
  });
  
  if (!user) {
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

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getDemoUser();
    const body = await request.json();
    const { id } = await params;

    const position = await prisma.position.findFirst({
      where: { id, userId: user.id },
    });

    if (!position) {
      return NextResponse.json(
        { error: 'Position not found' },
        { status: 404 }
      );
    }

    const newTicker = body.ticker?.toUpperCase() || position.ticker;
    const newDisplayName = body.displayName || position.displayName;
    const tickerChanged = newTicker !== position.ticker;
    const displayNameChanged = newDisplayName !== position.displayName;

    // Re-fetch metadata and re-classify if ticker or displayName changed
    let sectorRaw = body.sectorRaw !== undefined ? body.sectorRaw : position.sectorRaw;
    let assetType = body.assetType !== undefined ? body.assetType : position.assetType;
    let sectorFinSight = position.sectorFinSight;

    if (tickerChanged || displayNameChanged) {
      try {
        const metadata = await marketDataProvider.getMetadata(newTicker);
        if (metadata) {
          sectorRaw = metadata.sector || sectorRaw;
          assetType = metadata.assetType || assetType;
        }
      } catch (error) {
        console.warn(`Failed to fetch metadata for ${newTicker}:`, error);
      }

      // Re-classify sector
      try {
        sectorFinSight = await classifyFinSightSector({
          ticker: newTicker,
          name: newDisplayName,
          sectorRaw: sectorRaw || null,
          assetType: assetType || null,
          description: null,
        });
      } catch (error) {
        console.error(`Failed to re-classify sector for ${newTicker}:`, error);
      }
    }

    const updated = await prisma.position.update({
      where: { id },
      data: {
        ticker: newTicker,
        displayName: newDisplayName,
        sharesOwned: body.sharesOwned !== undefined ? parseFloat(body.sharesOwned) : position.sharesOwned,
        avgCostPerShare: body.avgCostPerShare !== undefined ? parseFloat(body.avgCostPerShare) : position.avgCostPerShare,
        sector: sectorRaw || null, // Keep legacy field
        sectorRaw: sectorRaw || null,
        sectorFinSight: sectorFinSight || null,
        assetType: assetType !== undefined ? assetType : position.assetType,
        accountType: body.accountType !== undefined ? body.accountType : position.accountType,
        intentTag: body.intentTag !== undefined ? body.intentTag : position.intentTag,
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error('Error updating position:', error);
    return NextResponse.json(
      { error: 'Failed to update position' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getDemoUser();
    const { id } = await params;

    const position = await prisma.position.findFirst({
      where: { id, userId: user.id },
    });

    if (!position) {
      return NextResponse.json(
        { error: 'Position not found' },
        { status: 404 }
      );
    }

    await prisma.position.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting position:', error);
    return NextResponse.json(
      { error: 'Failed to delete position' },
      { status: 500 }
    );
  }
}


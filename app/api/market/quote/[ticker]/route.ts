import { NextRequest, NextResponse } from 'next/server';
import { marketDataProvider } from '@/lib/market/provider';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ ticker: string }> }
) {
  try {
    const { ticker } = await params;

    if (!ticker) {
      return NextResponse.json(
        { error: 'Ticker is required' },
        { status: 400 }
      );
    }

    // Try to get both quote and metadata, but don't fail if one fails
    const [quote, metadata] = await Promise.allSettled([
      marketDataProvider.getQuote(ticker),
      marketDataProvider.getMetadata(ticker),
    ]);

    const quoteData = quote.status === 'fulfilled' ? quote.value : null;
    const metadataData = metadata.status === 'fulfilled' ? metadata.value : null;

    // Return partial data if available, even if quote failed
    if (quoteData) {
      return NextResponse.json({
        quote: quoteData,
        metadata: metadataData || {
          ticker: quoteData.ticker,
          name: quoteData.name,
        },
      });
    }

    // If quote failed but we have metadata, return that
    if (metadataData) {
      return NextResponse.json({
        quote: null,
        metadata: metadataData,
      });
    }

    // If both failed, return error but with helpful message
    return NextResponse.json(
      { 
        error: 'Quote not found',
        ticker,
        message: 'Unable to fetch market data for this ticker. You can still add the position manually.',
      },
      { status: 404 }
    );
  } catch (error) {
    console.error('Quote error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch quote' },
      { status: 500 }
    );
  }
}


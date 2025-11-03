import { NextRequest, NextResponse } from 'next/server';
import { marketDataProvider } from '@/lib/market/provider';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const query = searchParams.get('q');

    if (!query) {
      return NextResponse.json(
        { error: 'Query parameter "q" is required' },
        { status: 400 }
      );
    }

    const results = await marketDataProvider.searchSymbol(query);
    
    // Always return results array, even if empty - allows frontend to handle gracefully
    return NextResponse.json(results);
  } catch (error) {
    console.error('Market search error:', error);
    // Return empty array instead of error - allows graceful degradation
    return NextResponse.json([]);
  }
}


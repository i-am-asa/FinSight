import { NextResponse } from "next/server";
import { getQuote } from "@/lib/market/providers";

export async function GET(
  _: Request,
  { params }: { params: Promise<{ symbol: string }> }
) {
  try {
    const { symbol } = await params;
    
    if (!symbol) {
      return NextResponse.json(
        { error: 'Symbol is required' },
        { status: 400 }
      );
    }

    const data = await getQuote(symbol);
    return NextResponse.json(data);
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Failed to fetch market data' },
      { status: 500 }
    );
  }
}




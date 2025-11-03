import { NextRequest, NextResponse } from 'next/server';
import { callAI, AITaskType } from '@/lib/ai/provider';
import type { AIParseInputRequest, AIParseInputResponse } from '@/lib/ai/types';

export async function POST(request: NextRequest) {
  try {
    const body: AIParseInputRequest = await request.json();
    
    if (!body.text || typeof body.text !== 'string') {
      return NextResponse.json(
        { error: 'Invalid request: text is required' },
        { status: 400 }
      );
    }

    const result = await callAI<AIParseInputResponse>(
      AITaskType.PARSE_INPUT,
      body
    );

    return NextResponse.json(result);
  } catch (error) {
    console.error('AI parse error:', error);
    return NextResponse.json(
      { error: 'Failed to parse input' },
      { status: 500 }
    );
  }
}




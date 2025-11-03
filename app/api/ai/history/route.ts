import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { ConversationEntry } from '@/lib/portfolio/types';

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

export async function GET(request: NextRequest) {
  try {
    const user = await getDemoUser();

    // Fetch last 10 conversation entries
    const entries = await prisma.conversationEntry.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });

    // Convert to API format
    const history: ConversationEntry[] = entries.map((entry) => ({
      id: entry.id,
      userId: entry.userId,
      question: entry.question,
      answer: entry.answer,
      modelUsed: entry.modelUsed,
      createdAt: entry.createdAt.toISOString(),
    }));

    return NextResponse.json(history);
  } catch (error) {
    console.error('Error fetching conversation history:', error);
    return NextResponse.json(
      { error: 'Failed to fetch conversation history' },
      { status: 500 }
    );
  }
}




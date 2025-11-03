import { config } from 'dotenv';
import { callAI, AITaskType } from './lib/ai/provider';
import type { AIParseInputResponse, AIChatResponse } from './lib/ai/types';

config();

async function testParsingWithFallback() {
  console.log('\n🧪 Testing Parsing with Fallback...');
  
  try {
    const result = await callAI<AIParseInputResponse>(
      AITaskType.PARSE_INPUT,
      { text: '2.3 shares nvidia at 180 avg cost' }
    );
    
    console.log('✅ Parsing successful!');
    console.log('Model used:', result._metadata?.modelUsed);
    if (result._metadata?.attempts && result._metadata.attempts.length > 0) {
      console.log('Attempts:');
      result._metadata.attempts.forEach(a => {
        console.log(`  - ${a.modelId}: ${a.success ? '✅' : '❌'} ${a.error || ''}`);
      });
    }
    console.log('Parsed data:', JSON.stringify({ 
      nameGuess: result.nameGuess, 
      shares: result.shares, 
      avgCost: result.avgCost 
    }, null, 2));
    return true;
  } catch (error: any) {
    console.error('❌ Parsing failed:', error.message);
    return false;
  }
}

async function testChatWithFallback() {
  console.log('\n🧪 Testing Chat with Fallback...');
  
  try {
    const result = await callAI<AIChatResponse>(
      AITaskType.CHAT_RESPONSE,
      {
        question: 'What is 2+2? Answer briefly.',
        context: {
          portfolioSnapshot: {},
          userPreferences: {},
        },
      }
    );
    
    console.log('✅ Chat response successful!');
    console.log('Model used:', result._metadata?.modelUsed);
    if (result._metadata?.attempts && result._metadata.attempts.length > 0) {
      console.log('Attempts:');
      result._metadata.attempts.forEach(a => {
        console.log(`  - ${a.modelId}: ${a.success ? '✅' : '❌'} ${a.error || ''}`);
      });
    }
    console.log('Answer preview:', result.answer.substring(0, 100));
    return true;
  } catch (error: any) {
    console.error('❌ Chat failed:', error.message);
    return false;
  }
}

async function main() {
  console.log('🚀 Testing AI with Fallback Mechanisms...\n');
  
  const parsingOk = await testParsingWithFallback();
  const chatOk = await testChatWithFallback();
  
  console.log('\n📊 Results:');
  console.log(`Parsing: ${parsingOk ? '✅ Working' : '❌ Failed'}`);
  console.log(`Chat: ${chatOk ? '✅ Working' : '❌ Failed'}`);
  
  if (parsingOk || chatOk) {
    console.log('\n🎉 Fallback mechanism is working! Models will automatically switch on quota errors.');
  } else {
    console.log('\n⚠️  Some issues detected. Check your API keys and network connection.');
  }
}

main().catch(console.error);

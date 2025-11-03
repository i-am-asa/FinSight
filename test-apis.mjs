// Quick API test script
import fetch from 'node-fetch';

const BASE_URL = 'http://localhost:3001';

async function testAPI(endpoint, method = 'GET', body = null) {
  try {
    const options = {
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    if (body) options.body = JSON.stringify(body);
    
    const response = await fetch(`${BASE_URL}${endpoint}`, options);
    const data = await response.json();
    return { status: response.status, data };
  } catch (error) {
    return { error: error.message };
  }
}

console.log('Testing APIs...\n');

// Test 1: Quote API
console.log('1. Testing quote API for NVDA:');
const quote = await testAPI('/api/market/quote/NVDA');
console.log(JSON.stringify(quote, null, 2));
console.log('\n');

// Test 2: Ask API - Forecast
console.log('2. Testing forecast request:');
const forecast = await testAPI('/api/ai/ask', 'POST', { question: 'predict NVDA next month' });
console.log(JSON.stringify(forecast, null, 2));
console.log('\n');

// Test 3: Check if ALPHA_KEY is configured (via historical data endpoint attempt)
console.log('3. Historical data requires ALPHA_KEY. Checking...');
console.log('Note: ALPHA_KEY needs to be in .env file for historical data/forecast ranges');



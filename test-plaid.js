// Simple test script for Plaid API function
// Run with: node test-plaid.js

const fetch = require('node-fetch');

async function testPlaidAPI() {
  console.log('Testing Plaid API function...\n');

  try {
    // Test 1: Create Link Token
    console.log('1. Testing createLinkToken...');
    const linkTokenResponse = await fetch('http://localhost:8888/.netlify/functions/plaid-api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'createLinkToken',
        userId: 'test_user_123'
      })
    });

    if (linkTokenResponse.ok) {
      const linkTokenData = await linkTokenResponse.json();
      console.log('✅ Link token created successfully');
      console.log('   Token length:', linkTokenData.link_token?.length || 0);
    } else {
      const error = await linkTokenResponse.text();
      console.log('❌ Failed to create link token:', error);
    }

    console.log('\n2. Testing invalid action...');
    const invalidResponse = await fetch('http://localhost:8888/.netlify/functions/plaid-api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'invalidAction'
      })
    });

    if (invalidResponse.ok) {
      console.log('❌ Should have failed for invalid action');
    } else {
      console.log('✅ Correctly rejected invalid action');
    }

  } catch (error) {
    console.log('❌ Test failed with error:', error.message);
  }
}

// Only run if this file is executed directly
if (require.main === module) {
  testPlaidAPI();
}

module.exports = { testPlaidAPI };

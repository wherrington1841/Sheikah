const { Configuration, PlaidApi, PlaidEnvironments } = require('plaid');

// Initialize Plaid client
const configuration = new Configuration({
  basePath: PlaidEnvironments[process.env.PLAID_ENV || 'sandbox'],
  baseOptions: {
    headers: {
      'PLAID-CLIENT-ID': process.env.PLAID_CLIENT_ID,
      'PLAID-SECRET': process.env.PLAID_SECRET,
    },
  },
});

const plaidClient = new PlaidApi(configuration);

// Create a link token for initializing Plaid Link
async function createLinkToken(userId) {
  try {
    const request = {
      user: { client_user_id: userId },
      client_name: 'Budget App',
      products: ['transactions'],
      country_codes: ['US'],
      language: 'en',
      account_filters: {
        depository: {
          account_subtypes: ['checking', 'savings']
        },
        credit: {
          account_subtypes: ['credit card']
        }
      }
    };

    const response = await plaidClient.linkTokenCreate(request);
    return response.data.link_token;
  } catch (error) {
    console.error('Error creating link token:', error);
    throw error;
  }
}

// Exchange public token for access token and get item info
async function exchangePublicToken(publicToken) {
  try {
    const request = {
      public_token: publicToken
    };

    const response = await plaidClient.itemPublicTokenExchange(request);
    const accessToken = response.data.access_token;
    const itemId = response.data.item_id;
    
    // Get item information to get institution details
    const itemInfo = await getItem(accessToken);
    const institutionInfo = await getInstitution(itemInfo.institution_id);
    
    return {
      access_token: accessToken,
      item_id: itemId,
      institution_name: institutionInfo.name,
      institution_id: itemInfo.institution_id
    };
  } catch (error) {
    console.error('Error exchanging public token:', error);
    throw error;
  }
}

// Get account information
async function getAccounts(accessToken) {
  try {
    const request = {
      access_token: accessToken
    };

    const response = await plaidClient.accountsGet(request);
    return response.data.accounts;
  } catch (error) {
    console.error('Error getting accounts:', error);
    throw error;
  }
}

// Get transactions for a specific date range
async function getTransactions(accessToken, startDate, endDate, accountIds = null) {
  try {
    const request = {
      access_token: accessToken,
      start_date: startDate,
      end_date: endDate,
      options: {
        account_ids: accountIds,
        include_personal_finance_category: true
      }
    };

    const response = await plaidClient.transactionsGet(request);
    return response.data.transactions;
  } catch (error) {
    console.error('Error getting transactions:', error);
    throw error;
  }
}

// Get item information
async function getItem(accessToken) {
  try {
    const request = {
      access_token: accessToken
    };

    const response = await plaidClient.itemGet(request);
    return response.data.item;
  } catch (error) {
    console.error('Error getting item:', error);
    throw error;
  }
}

// Get institution information
async function getInstitution(institutionId) {
  try {
    const request = {
      institution_id: institutionId,
      country_codes: ['US']
    };

    const response = await plaidClient.institutionsGetById(request);
    return response.data.institution;
  } catch (error) {
    console.error('Error getting institution:', error);
    throw error;
  }
}

// Refresh access token (if needed)
async function refreshAccessToken(accessToken) {
  try {
    const request = {
      access_token: accessToken
    };

    const response = await plaidClient.itemAccessTokenInvalidate(request);
    return response.data.new_access_token;
  } catch (error) {
    console.error('Error refreshing access token:', error);
    throw error;
  }
}

// Check if access token is still valid
async function checkAccessTokenValidity(accessToken) {
  try {
    const request = {
      access_token: accessToken
    };

    // Try to get item info - if this fails, the token is invalid
    await plaidClient.itemGet(request);
    return { valid: true };
  } catch (error) {
    if (error.error_code === 'ITEM_LOGIN_REQUIRED') {
      return { valid: false, reason: 'login_required' };
    } else if (error.error_code === 'INVALID_ACCESS_TOKEN') {
      return { valid: false, reason: 'invalid_token' };
    } else {
      return { valid: false, reason: 'unknown_error' };
    }
  }
}

exports.handler = async (event, context) => {
  // Set CORS headers
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  };

  // Handle preflight OPTIONS request
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 200,
      headers,
      body: '',
    };
  }

  // Check if required environment variables are set
  if (!process.env.PLAID_CLIENT_ID || !process.env.PLAID_SECRET) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: 'Missing required Plaid environment variables. Please check PLAID_CLIENT_ID and PLAID_SECRET.',
      }),
    };
  }

  try {
    if (event.httpMethod === 'POST') {
      const body = JSON.parse(event.body);
      
      if (body.action === 'createLinkToken') {
        const linkToken = await createLinkToken(body.userId || 'default_user');
        
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({ link_token: linkToken }),
        };
      }

      if (body.action === 'exchangePublicToken') {
        const tokenData = await exchangePublicToken(body.publicToken);
        
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify(tokenData),
        };
      }

      if (body.action === 'getAccounts') {
        const accounts = await getAccounts(body.accessToken);
        
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({ accounts }),
        };
      }

      if (body.action === 'getTransactions') {
        const transactions = await getTransactions(
          body.accessToken,
          body.startDate,
          body.endDate,
          body.accountIds
        );
        
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({ transactions }),
        };
      }

      if (body.action === 'getItem') {
        const item = await getItem(body.accessToken);
        
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({ item }),
        };
      }

      if (body.action === 'getInstitution') {
        const institution = await getInstitution(body.institutionId);
        
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({ institution }),
        };
      }

      if (body.action === 'refreshAccessToken') {
        const newAccessToken = await refreshAccessToken(body.accessToken);
        
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({ new_access_token: newAccessToken }),
        };
      }

      if (body.action === 'checkTokenValidity') {
        const validity = await checkAccessTokenValidity(body.accessToken);
        
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify(validity),
        };
      }

      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Invalid action' }),
      };
    }

    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: 'Method not allowed' }),
    };
  } catch (error) {
    console.error('Plaid API error:', error);
    
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ 
        error: 'Plaid API error',
        message: error.message,
      }),
    };
  }
};

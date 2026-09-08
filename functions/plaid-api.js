import { Configuration, PlaidApi, PlaidEnvironments } from 'plaid';

let plaidClient;
function getPlaidClient(env) {
  if (!plaidClient) {
    const configuration = new Configuration({
      basePath: PlaidEnvironments[env.PLAID_ENV || 'sandbox'],
      baseOptions: {
        headers: {
          'PLAID-CLIENT-ID': env.PLAID_CLIENT_ID,
          'PLAID-SECRET': env.PLAID_SECRET,
        },
      },
    });
    plaidClient = new PlaidApi(configuration);
  }
  return plaidClient;
}

async function createLinkToken(client, userId) {
  const request = {
    user: { client_user_id: userId },
    client_name: 'Budget App',
    products: ['transactions'],
    additional_consented_products: ['liabilities', 'investments'],
    country_codes: ['US'],
    language: 'en'
  };

  try {
    const response = await client.linkTokenCreate(request);
    return response.data.link_token;
  } catch (error) {
    if (error.response?.data?.error_code === 'INVALID_PRODUCT') {
      console.warn('Plaid account not enabled for requested products, retrying with fallbacks:', error.response?.data?.error_message);
      try {
        // Fallback 1: remove investments
        const reqNoInv = { ...request, additional_consented_products: ['liabilities'] };
        const resNoInv = await client.linkTokenCreate(reqNoInv);
        return resNoInv.data.link_token;
      } catch (err1) {
        if (err1.response?.data?.error_code === 'INVALID_PRODUCT') {
          // Fallback 2: base products only
          const reqBase = { ...request };
          delete reqBase.additional_consented_products;
          const resBase = await client.linkTokenCreate(reqBase);
          return resBase.data.link_token;
        }
        throw err1;
      }
    }
    console.error('Error creating link token:', error);
    throw error;
  }
}

// Exchange public token for access token and get item info
async function exchangePublicToken(client, publicToken) {
  try {
    const request = {
      public_token: publicToken
    };

    const response = await client.itemPublicTokenExchange(request);
    const accessToken = response.data.access_token;
    const itemId = response.data.item_id;
    
    // Get item information to get institution details
    const itemInfo = await getItem(client, accessToken);
    const institutionInfo = await getInstitution(client, itemInfo.institution_id);
    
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
async function getAccounts(client, accessToken) {
  try {
    const request = {
      access_token: accessToken
    };

    const response = await client.accountsGet(request);
    return response.data.accounts;
  } catch (error) {
    console.error('Error getting accounts:', error);
    throw error;
  }
}

// Get transactions for a specific date range with pagination
async function getTransactions(client, accessToken, startDate, endDate, accountIds = null) {
  try {
    let allTransactions = [];
    let offset = 0;
    const count = 500;
    let hasMore = true;

    while (hasMore) {
      const request = {
        access_token: accessToken,
        start_date: startDate,
        end_date: endDate,
        options: {
          ...(accountIds ? { account_ids: accountIds } : {}),
          include_personal_finance_category: true,
          count,
          offset
        }
      };

      const response = await client.transactionsGet(request);
      const fetched = response.data.transactions || [];
      const totalCount = response.data.total_transactions;

      allTransactions.push(...fetched);
      offset += fetched.length;

      if (fetched.length === 0 || (totalCount !== undefined && allTransactions.length >= totalCount)) {
        hasMore = false;
      }
    }

    return allTransactions;
  } catch (error) {
    const plaidData = error.response?.data;
    if (plaidData && (plaidData.error_code === 'CREDITS_EXHAUSTED' || plaidData.error_type === 'RATE_LIMIT_EXCEEDED' || error.response?.status === 429)) {
      console.warn(`[Plaid API] getTransactions rate limited / credits exhausted (${plaidData.error_code}): ${plaidData.error_message}`);
      return { transactions: [], warning: plaidData.error_message, errorCode: plaidData.error_code };
    }
    console.error('Error getting transactions:', plaidData || error.message);
    throw error;
  }
}

// Get investment transactions for a specific date range with pagination
async function getInvestmentTransactions(client, accessToken, startDate, endDate, accountIds = null) {
  try {
    let allInvestmentTransactions = [];
    let offset = 0;
    const count = 500;
    let hasMore = true;

    while (hasMore) {
      const request = {
        access_token: accessToken,
        start_date: startDate,
        end_date: endDate,
        options: {
          ...(accountIds ? { account_ids: accountIds } : {}),
          count,
          offset
        }
      };

      const response = await client.investmentsTransactionsGet(request);
      const fetched = response.data.investment_transactions || [];
      const totalCount = response.data.total_investment_transactions;

      allInvestmentTransactions.push(...fetched);
      offset += fetched.length;

      if (fetched.length === 0 || (totalCount !== undefined && allInvestmentTransactions.length >= totalCount)) {
        hasMore = false;
      }
    }

    return allInvestmentTransactions;
  } catch (error) {
    const plaidData = error.response?.data;
    if (plaidData && (plaidData.error_code === 'CREDITS_EXHAUSTED' || plaidData.error_type === 'RATE_LIMIT_EXCEEDED' || error.response?.status === 429)) {
      console.warn(`[Plaid API] getInvestmentTransactions rate limited / credits exhausted (${plaidData.error_code}): ${plaidData.error_message}`);
      return { investmentTransactions: [], warning: plaidData.error_message, errorCode: plaidData.error_code };
    }
    console.error('Error getting investment transactions:', plaidData || error.message);
    throw error;
  }
}

// Get item information
async function getItem(client, accessToken) {
  try {
    const request = {
      access_token: accessToken
    };

    const response = await client.itemGet(request);
    return response.data.item;
  } catch (error) {
    console.error('Error getting item:', error);
    throw error;
  }
}

// Get institution information
async function getInstitution(client, institutionId) {
  try {
    const request = {
      institution_id: institutionId,
      country_codes: ['US']
    };

    const response = await client.institutionsGetById(request);
    return response.data.institution;
  } catch (error) {
    console.error('Error getting institution:', error);
    throw error;
  }
}

// Refresh access token (if needed)
async function refreshAccessToken(client, accessToken) {
  try {
    const request = {
      access_token: accessToken
    };

    const response = await client.itemAccessTokenInvalidate(request);
    return response.data.new_access_token;
  } catch (error) {
    console.error('Error refreshing access token:', error);
    throw error;
  }
}

// Check if access token is still valid
async function checkAccessTokenValidity(client, accessToken) {
  try {
    const request = {
      access_token: accessToken
    };

    // Try to get item info - if this fails, the token is invalid
    await client.itemGet(request);
    return { valid: true };
  } catch (error) {
    const plaidData = error.response?.data;
    const errorCode = plaidData?.error_code || error.error_code;
    if (errorCode === 'ITEM_LOGIN_REQUIRED') {
      return { valid: false, reason: 'login_required' };
    } else if (errorCode === 'INVALID_ACCESS_TOKEN') {
      return { valid: false, reason: 'invalid_token' };
    } else {
      console.warn('[Plaid API] Non-fatal error during validity check, treating as valid:', error.message || errorCode);
      return { valid: true, warning: error.message };
    }
  }
}

export async function onRequest(context) {
  const { request, env } = context;

  // Set CORS headers
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Content-Type': 'application/json',
  };

  // Handle preflight OPTIONS request
  if (request.method === 'OPTIONS') {
    return new Response('', { status: 200, headers });
  }

  // Check if required environment variables are set
  if (!env.PLAID_CLIENT_ID || !env.PLAID_SECRET) {
    return new Response(JSON.stringify({
      error: 'Missing required Plaid environment variables. Please check PLAID_CLIENT_ID and PLAID_SECRET.',
    }), {
      status: 500,
      headers,
    });
  }

  try {
    const client = getPlaidClient(env);

    if (request.method === 'POST') {
      const bodyText = await request.text();
      const body = JSON.parse(bodyText);
      
      if (body.action === 'createLinkToken') {
        const userId = body.userId || `user_${Date.now()}`;
        const linkToken = await createLinkToken(client, userId);
        return new Response(JSON.stringify({ link_token: linkToken }), { status: 200, headers });
      }

      if (body.action === 'exchangePublicToken') {
        const tokenData = await exchangePublicToken(client, body.publicToken);
        return new Response(JSON.stringify(tokenData), { status: 200, headers });
      }

      if (body.action === 'getAccounts') {
        const accounts = await getAccounts(client, body.accessToken);
        return new Response(JSON.stringify({ accounts }), { status: 200, headers });
      }

      if (body.action === 'getTransactions') {
        const result = await getTransactions(
          client,
          body.accessToken,
          body.startDate,
          body.endDate,
          body.accountIds
        );
        const transactions = Array.isArray(result) ? result : (result.transactions || []);
        return new Response(JSON.stringify({ 
          transactions,
          ...(result.warning ? { warning: result.warning, errorCode: result.errorCode } : {})
        }), { status: 200, headers });
      }

      if (body.action === 'getInvestmentTransactions') {
        const result = await getInvestmentTransactions(
          client,
          body.accessToken,
          body.startDate,
          body.endDate,
          body.accountIds
        );
        const investmentTransactions = Array.isArray(result) ? result : (result.investmentTransactions || []);
        return new Response(JSON.stringify({ 
          investmentTransactions,
          ...(result.warning ? { warning: result.warning, errorCode: result.errorCode } : {})
        }), { status: 200, headers });
      }

      if (body.action === 'getItem') {
        const item = await getItem(client, body.accessToken);
        return new Response(JSON.stringify({ item }), { status: 200, headers });
      }

      if (body.action === 'getInstitution') {
        const institution = await getInstitution(client, body.institutionId);
        return new Response(JSON.stringify({ institution }), { status: 200, headers });
      }

      if (body.action === 'refreshAccessToken') {
        const newAccessToken = await refreshAccessToken(client, body.accessToken);
        return new Response(JSON.stringify({ new_access_token: newAccessToken }), { status: 200, headers });
      }

      if (body.action === 'checkTokenValidity') {
        const validity = await checkAccessTokenValidity(client, body.accessToken);
        return new Response(JSON.stringify(validity), { status: 200, headers });
      }

      return new Response(JSON.stringify({ error: 'Invalid action' }), { status: 400, headers });
    }

    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers });
  } catch (error) {
    const plaidData = error.response?.data;
    const errorMessage = plaidData ? `${plaidData.error_code || plaidData.error_type}: ${plaidData.error_message}` : error.message;
    console.error('Plaid API error:', errorMessage);
    return new Response(JSON.stringify({ 
      error: 'Plaid API error',
      code: plaidData?.error_code || 'UNKNOWN_ERROR',
      message: errorMessage,
      details: plaidData || null
    }), {
      status: plaidData?.status || 500,
      headers,
    });
  }
}

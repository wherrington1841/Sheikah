# Plaid Integration Setup Guide

This guide will walk you through setting up Plaid bank integration for your budget app.

## What is Plaid?

Plaid is a financial technology company that provides APIs to connect bank accounts, credit cards, and other financial accounts to applications. It's used by companies like Venmo, Robinhood, and many others.

## Prerequisites

- A Plaid account (free for development)
- Your budget app already set up with Google Sheets integration
- Netlify CLI installed (for local testing)

## Step 1: Create a Plaid Account

1. Go to [Plaid Dashboard](https://dashboard.plaid.com/)
2. Click "Sign Up" and create a free account
3. Verify your email address

## Step 2: Get Your API Credentials

1. Log into your Plaid Dashboard
2. Navigate to "Team Settings" → "Keys"
3. Copy your **Client ID** and **Secret**
4. Note which environment you're using (start with **Sandbox**)

## Step 3: Configure Environment Variables

1. In your project root, copy the example environment file:
   ```bash
   cp env.example .env
   ```

2. Add your Plaid credentials to `.env`:
   ```bash
   # Plaid Configuration
   PLAID_CLIENT_ID=your_plaid_client_id_here
   PLAID_SECRET=your_plaid_secret_key_here
   PLAID_ENV=sandbox
   ```

3. Make sure your `.env` file is in your `.gitignore` to keep credentials secure

## Step 4: Install Dependencies

The Plaid dependencies should already be installed, but if you need to reinstall:

```bash
# Install Plaid SDK
npm install plaid

# Install Plaid Link React component
npm install react-plaid-link

# Install dependencies in Netlify functions
cd netlify/functions
npm install
cd ../..
```

## Step 5: Test the Integration

### Local Testing

1. Start your development server:
   ```bash
   npm run dev
   ```

2. In another terminal, start Netlify Functions:
   ```bash
   npm run netlify-dev
   ```

3. Open your app and navigate to the "Bank Connect" tab

### Sandbox Testing

When using Plaid in sandbox mode, you can test with these credentials:

- **Username**: `user_good`
- **Password**: `pass_good`
- **Bank**: Any bank from the list (e.g., "Chase", "Bank of America")

## Step 6: How It Works

1. **Connect Bank Account**: Click "Connect Bank Account" to open Plaid Link
2. **Select Bank**: Choose your bank from the list
3. **Authenticate**: Enter your credentials (use sandbox credentials for testing)
4. **Select Accounts**: Choose which accounts to import transactions from
5. **Import Transactions**: Click "Import Transactions" to fetch and import data

## Features

- **Secure Connection**: Uses OAuth-style authentication through Plaid
- **Account Selection**: Choose which accounts to import from
- **Automatic Categorization**: Plaid provides transaction categories
- **Transaction Import**: Import up to 90 days of transaction history
- **Real-time Sync**: Get current account balances and transaction data

## Security Notes

- Plaid never stores your bank credentials
- All communication is encrypted
- Access tokens are stored locally and can be revoked
- You can disconnect your bank account at any time

## Troubleshooting

### Common Issues

1. **"Missing required Plaid environment variables"**
   - Check that your `.env` file has the correct Plaid credentials
   - Ensure the environment variables are loaded

2. **"Failed to create link token"**
   - Verify your Plaid credentials are correct
   - Check that you're using the right environment (sandbox/development/production)

3. **"Failed to connect to bank account"**
   - In sandbox mode, use the test credentials: `user_good` / `pass_good`
   - Check your internet connection
   - Verify Plaid's service status

4. **"Failed to import transactions"**
   - Ensure you have an active access token
   - Check that you've selected at least one account
   - Verify your Google Sheets integration is working

### Getting Help

- [Plaid Documentation](https://plaid.com/docs/)
- [Plaid Support](https://support.plaid.com/)
- [Plaid Status Page](https://status.plaid.com/)

## Production Deployment

When you're ready to go live:

1. **Upgrade Plaid Plan**: Move from sandbox to development/production
2. **Review Process**: Plaid will review your app for production use
3. **Update Environment**: Change `PLAID_ENV` to `production`
4. **Test Thoroughly**: Test with real bank credentials
5. **Monitor Usage**: Keep track of API calls and errors

## Cost Information

- **Sandbox**: Free (test data only)
- **Development**: Free (limited real data)
- **Production**: Pay-per-use pricing based on API calls

## Next Steps

After setting up Plaid:

1. Test the integration with sandbox credentials
2. Customize transaction categorization rules
3. Set up automatic transaction imports
4. Add account balance monitoring
5. Implement transaction search and filtering

---

**Note**: This integration is for personal use and development. For commercial applications, ensure compliance with financial regulations and Plaid's terms of service.

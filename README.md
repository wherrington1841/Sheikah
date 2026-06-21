# Personal Budget Tracker


A modern, responsive web application for personal budgeting built with React, Tailwind CSS, Google Sheets as a database backend, and Cloudflare Pages.

## Features

- 📊 **Dashboard Overview**: Visual summary of income, expenses, and net income with month-over-month comparisons
- 💰 **Transaction Management**: Add, view, and delete income and expense transactions
- 🏷️ **Category Management**: Create and manage custom categories for better organization
- 🏦 **Bank Integration**: Connect to your bank accounts via Plaid for automatic transaction import
- 📱 **Responsive Design**: Works seamlessly on desktop and mobile devices
- ☁️ **Cloud Storage**: Uses Google Sheets as a database for easy access and backup
- 🚀 **Serverless**: Deployed on Cloudflare Pages with Pages Functions for API integration

## Tech Stack

- **Frontend**: React 19, Tailwind CSS, Lucide Icons
- **Backend**: Cloudflare Pages Functions
- **Database**: Google Sheets API
- **Build Tool**: Vite
- **Deployment**: Cloudflare Pages

## Setup Instructions

### 1. Clone and Install

```bash
git clone <your-repo-url>
cd budget
npm install
```

### 2. Google Sheets Setup

#### Step 1: Create a Google Cloud Project

1. Go to the [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select an existing one
3. Enable the Google Sheets API:
   - Go to "APIs & Services" > "Library"
   - Search for "Google Sheets API"
   - Click "Enable"

#### Step 2: Create a Service Account

1. Go to "APIs & Services" > "Credentials"
2. Click "Create Credentials" > "Service Account"
3. Fill in the service account details
4. Click "Create and Continue"
5. Skip the optional steps and click "Done"

#### Step 3: Create and Download Key

1. Click on the created service account
2. Go to the "Keys" tab
3. Click "Add Key" > "Create New Key"
4. Choose "JSON" format and click "Create"
5. Save the downloaded JSON file securely

#### Step 4: Create Your Google Sheet

1. Create a new Google Sheet
2. Copy the Sheet ID from the URL (the long string between `/d/` and `/edit`)
3. Share the sheet with your service account email (found in the JSON file as `client_email`)
4. Give the service account "Editor" permissions

### 3. Environment Configuration

1. Copy the example environment file:
   ```bash
   cp env.example .env
   ```

2. Fill in your environment variables in `.env`:
   ```
   GOOGLE_SHEETS_ID=your_google_sheets_id_here
   GOOGLE_CLIENT_EMAIL=your-service-account@your-project.iam.gserviceaccount.com
   GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nYOUR_PRIVATE_KEY_HERE\n-----END PRIVATE KEY-----\n"
   ```

   **Note**: For the private key, copy it exactly from the JSON file, including the `\n` characters.

### 4. Plaid Bank Integration Setup

#### Step 1: Create a Plaid Account

1. Go to [Plaid Dashboard](https://dashboard.plaid.com/)
2. Sign up for a free account
3. Navigate to "Team Settings" > "Keys" to get your API credentials

#### Step 2: Configure Plaid Environment

1. For development, use the **Sandbox** environment
2. Copy your `Client ID` and `Secret` from the dashboard
3. Add them to your `.env` file:
   ```
   PLAID_CLIENT_ID=your_plaid_client_id_here
   PLAID_SECRET=your_plaid_secret_key_here
   PLAID_ENV=sandbox
   ```

#### Step 3: Test Bank Connection

1. In sandbox mode, you can use these test credentials:
   - **Username**: `user_good`
   - **Password**: `pass_good`
   - **Bank**: Any bank from the list

**Note**: The sandbox environment provides test data. For production, you'll need to go through Plaid's review process.

### 4. Development

Start the development server:

```bash
npm run dev
```

To test with Cloudflare Pages Functions locally:

```bash
npx wrangler pages dev dist
```

### 5. Deployment on Cloudflare Pages

#### Option 1: Git-based Deployment (Recommended)

1. Connect your repository to the Cloudflare Pages dashboard.
2. Set the following build configurations:
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
3. Configure your environment variables in the Cloudflare dashboard.

#### Option 2: Manual Deploy from CLI

Run `npm run build` and Wrangler to deploy. 

**For a preview deployment:**
```bash
npm run build && npx wrangler pages deploy dist
```

**For a production deployment:**
```bash
npm run build && npx wrangler pages deploy dist --branch main
```


## Project Structure

```
budget/
├── src/
│   ├── components/
│   │   ├── Dashboard.jsx           # Main dashboard with charts and summaries
│   │   ├── TransactionForm.jsx     # Form to add new transactions
│   │   ├── TransactionList.jsx     # List and filter transactions
│   │   └── CategoryManager.jsx     # Manage income/expense categories
│   ├── App.jsx                     # Main app component with navigation
│   ├── main.jsx                    # React entry point
│   └── index.css                   # Tailwind CSS styles
├── functions/                      # Cloudflare Pages Functions (API)
│   ├── sheets-api.js
│   ├── plaid-api.js
│   └── ...
├── wrangler.toml                   # Wrangler configuration
└── package.json
```

## Usage

### Adding Transactions

1. Navigate to the "Add Transaction" tab
2. Choose between Income or Expense
3. Fill in the amount, description, category, and date
4. Click "Add Transaction"

### Viewing Dashboard

The dashboard shows:
- Monthly income, expenses, and net income
- Comparison with the previous month
- Category breakdown of expenses
- Recent transactions

### Managing Categories

1. Go to the "Categories" tab
2. Add new categories with custom names, types, and colors
3. Edit or delete existing categories

## Google Sheets Structure

The app automatically creates two sheets in your Google Sheet:

### Transactions Sheet
- Date
- Type (income/expense)
- Amount
- Description
- Category ID
- Category Name
- Created At

### Categories Sheet
- ID
- Name
- Type (income/expense)
- Color (hex code)

## Troubleshooting

### Common Issues

1. **"Missing required environment variables" error**
   - Ensure all three environment variables are set correctly
   - Check that the private key includes proper newline characters

2. **"Permission denied" error**
   - Make sure you've shared the Google Sheet with the service account email
   - Verify the service account has "Editor" permissions

3. **Functions not working locally**
   - Run the application using Wrangler Pages: `npx wrangler pages dev dist`

4. **Deployment issues**
   - Ensure environment variables are set in the Cloudflare Pages dashboard
   - Check that the build command and publish directory are correct

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## License

This project is open source and available under the [MIT License](LICENSE).
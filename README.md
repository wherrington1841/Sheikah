# Sheikah — Personal Suite & Portal

Sheikah is an all-in-one, personal dashboard and suite of productivity applications built with a modern web stack: React, Tailwind CSS, PostgreSQL (via Neon), Google Sheets APIs, Cloudflare Pages, Cloudflare Workers, and Gemini AI. 

Designed for high-performance and premium aesthetics, the suite runs as a fully responsive Progressive Web App (PWA) with iOS full-screen mode support, and features a companion Chrome Extension for history tracking.

---

## 📱 Sub-Applications Included

The application features a central **System Portal** that routes to the following independent apps:

1. **📊 Portal (`/`)**
   - The gateway launcher for the entire Sheikah ecosystem.

2. **💰 Budget App (`/budget`)**
   - **Dashboard**: Monthly financial metrics (income, expenses, net savings) with month-over-month comparisons.
   - **Bank Sync**: Live transaction import from real bank accounts using the **Plaid Link** API.
   - **Data Sync**: Uses Google Sheets as a secondary backup/spreadsheet backend.
   - **Manage Categories** (`/shopping/categories`): Custom income/expense category management with hex color palettes.

3. **🔬 Research App (`/research`)**
   - Organizes research into structured projects and chapters.
   - Leverages AI for scoping research topics, outline generation, interactive conversations, and generating research quizzes and answers.

4. **📅 Calendar App (`/calendar` & `/calendar/manage`)**
   - Manage events, map schedules, and sync with custom Google Calendars.

5. **📖 Journal App (`/journal`)**
   - **Daily Logs**: Rich text journaling and summaries.
   - **Journal Dictionary** (`/journal/dictionary`): A custom vocabulary tracker.
   - **Location Tracker** (`/journal/locations`): History of visited geographical location names.
   - **Fortnite Friends Roster** (`/journal/friends`): Friend coordinator and statistics.

6. **✅ Todo App (`/todo` & `/todo/settings`)**
   - Task list featuring due times, priority management, customized tags, and advanced filters.

7. **🛒 Shopping List (`/shopping` & `/shopping/past`)**
   - Add items, auto-categorize, and easily re-add historical items from the **Past Items Database**.

8. **⚙️ Control Panel (`/control`)**
   - Central control center to monitor worker jobs, sync state, and trigger service hooks.

---

## 🛠️ Companion Modules

- **🔌 Chrome Extension (`/chrome-extension`)**: A built-in web extension to log browsing details, search history, and quickly interface with the dashboard.
- **⚡ Sync Worker**: Built using Wrangler (`wrangler.sync.toml`), it performs background syncing operations to keep local data, Google APIs, and databases consistent.

---

## 💻 Tech Stack

- **Frontend**: React 19, React Router v6, Tailwind CSS, Lucide Icons, Vite
- **Database**: PostgreSQL (Neon Database Serverless Client), Google Sheets API (for budget backup)
- **APIs & Backend**: Cloudflare Pages Functions, Plaid SDK, Spotify API, YouTube API, Web Push notifications
- **AI Integrations**: Gemini API (for research scoping, quiz generation, journal summaries)
- **Hosting & Serverless**: Cloudflare Pages, Cloudflare Workers

---

## 🚀 Setup Instructions

### 1. Clone and Install
```bash
git clone <your-repo-url>
cd Sheikah
npm install
```

### 2. Environment Configuration
Create a `.env` (or `.env.local`) in the root directory:
```env
# Database Settings
DATABASE_URL=postgresql://user:password@host/db?sslmode=require
OLD_DATABASE_URL=... # Optional (if migrating from old database)

# Google Credentials (Sheets & Google Auth)
GOOGLE_CLIENT_EMAIL=your-service-account@your-project.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nYOUR_PRIVATE_KEY_HERE\n-----END PRIVATE KEY-----\n"
GOOGLE_SHEETS_ID=your_google_sheets_id_here

# Plaid Configuration
PLAID_CLIENT_ID=your_plaid_client_id_here
PLAID_SECRET=your_plaid_secret_key_here
PLAID_ENV=sandbox # Sandbox, Development, or Production

# Gemini AI Integration
GEMINI_API_KEY=your_gemini_api_key_here
```

### 3. Database Migration
Sheikah uses PostgreSQL to store application data. Run the schema migrations:
```bash
npm run migrate-db
```

### 4. Running Locally
Start the Vite development server:
```bash
npm run dev
```

To test Cloudflare Pages Functions locally using Wrangler:
```bash
npx wrangler pages dev dist
```

---

## 📦 Deployment on Cloudflare

### Deploying the App (Frontend & Pages Functions)
Connect your repository to Cloudflare Pages:
- **Build command**: `npm run build`
- **Build output directory**: `dist`
- Configure the same environment variables in the Cloudflare Pages settings.

Alternatively, deploy via Wrangler CLI:
```bash
npm run build && npx wrangler pages deploy dist --branch main
```

### Deploying the Sync Worker
```bash
npm run deploy-sync-worker
```

---

## 📱 PWA & PWA-iOS Settings

This suite is fully configured to launch as a standalone application on mobile devices.
- **Manifest**: Located at `public/manifest.json`.
- **iOS Standalone Support**: Includes custom meta tags in `index.html` allowing the app to run full-screen (without Safari UI) when added to the iOS Home Screen.
- Read [PWA_SETUP.md](file:///Users/wherrington/Documents/Sheikah/PWA_SETUP.md) for custom mobile setup details.
- Read [PLAID_SETUP.md](file:///Users/wherrington/Documents/Sheikah/PLAID_SETUP.md) for Plaid integration details.

---

## 📄 License

This project is open source and available under the [MIT License](LICENSE).
# FinSight - AI Portfolio Coach

**Version:** 0.7.0  
**Sprint:** 7.0 - Human-Readable Forecasts & Dollar Bands

## Overview

FinSight is an AI-powered personal portfolio coach that helps you track your investments, understand your risk exposure, and get personalized insights about your portfolio.

## Features

- ✅ Add portfolio positions via natural language input
- ✅ AI-powered parsing of position details
- ✅ Live portfolio valuation with real-time market data
- ✅ FinSight sector classification (AI-bucketed exposure categories)
- ✅ Portfolio insights panel with AI-generated recommendations
- ✅ Interactive chat interface - ask questions about your portfolio
- ✅ Conversation history tracking
- ✅ Scenario simulator - test "what-if" price shocks and DCA strategies
- ✅ Stock and portfolio forecasting with dollar and percent ranges
- ✅ Sector outlook analysis (defensive vs aggressive sectors)
- ✅ Forecast explainability with plain-language calculations
- ✅ Context-aware conversation memory
- ✅ Multi-user architecture ready (demo user for testing)
- ✅ Modern, premium fintech UI with dark mode support

## Tech Stack

- **Framework:** Next.js 14+ (App Router)
- **Language:** TypeScript (strict mode)
- **Styling:** Tailwind CSS
- **UI Components:** shadcn/ui
- **Animations:** Framer Motion
- **Database:** Prisma ORM with SQLite (dev)
- **AI:** OpenAI GPT-4 + Google Gemini (multi-model routing)
- **Market Data:** Yahoo Finance API (free tier)

## Setup Instructions

### Prerequisites

- Node.js 18+ and npm
- OpenAI API key (for AI features)
- Google Gemini API key (for parsing)

### Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd FinSight
```

2. Install dependencies:
```bash
npm install
```

3. Copy environment variables:
```bash
cp .env.example .env
```

4. Update `.env` with your API keys:
```
OPENAI_API_KEY=your_openai_api_key_here
GEMINI_API_KEY=your_gemini_api_key_here
DATABASE_URL="file:./dev.db"
```

5. Initialize the database:
```bash
npx prisma db push
npx prisma db seed
```

6. Run the development server:
```bash
npm run dev
```

7. Open [http://localhost:3000](http://localhost:3000) in your browser.

## Usage

### Adding a Position

1. Click the "Add Position" button on the dashboard
2. Enter your position details naturally, for example:
   - "2.3 shares nvidia at 180 avg cost"
   - "100 shares of apple at 150 average"
   - "5 shares SCHD dividend etf"
3. The AI will parse your input and search for the ticker symbol
4. Review and confirm the parsed data
5. Click "Add Position" to save

### Viewing Positions

Your positions are displayed in a table showing:
- Ticker symbol
- Company/fund name
- Number of shares
- Average cost per share
- Total cost basis
- Sector and asset type

## Development

### Database Commands

- `npm run db:push` - Push schema changes to database
- `npm run db:migrate` - Create a new migration
- `npm run db:seed` - Seed the database with demo data
- `npm run db:studio` - Open Prisma Studio (database GUI)

### Project Structure

```
FinSight/
├── app/                    # Next.js App Router pages
├── components/             # React components
│   ├── ui/                # shadcn/ui components
│   ├── dashboard/         # Dashboard components
│   ├── forms/             # Form components
│   └── layout/             # Layout components
├── lib/                    # Core libraries
│   ├── ai/                # AI provider abstraction
│   ├── market/            # Market data providers
│   └── db.ts              # Prisma client
├── prisma/                 # Database schema and migrations
└── types/                  # TypeScript type definitions
```

## Sprint History

- **Sprint 1:** Portfolio Input & Display
- **Sprint 2:** Real-time pricing and valuation, FinSight sector classification, company logos
- **Sprint 3:** AI insights panel with portfolio snapshot analysis
- **Sprint 4:** Interactive coach chat interface and scenario simulator
- **Sprint 5:** Enhanced scenario modeling and visualization
- **Sprint 6:** Forecast transparency, sector outlook, context memory
- **Sprint 6.9:** Forecast transparency with explicit numeric bands
- **Sprint 6.95:** Forecast explainability & persistent context
- **Sprint 7.0:** Human-readable forecasts with dollar bands

## Roadmap

- **Sprint 7.1:** Forecast charts and visualizations
- **Future:** Authentication, advanced analytics, mobile app

## License

Private project - All rights reserved


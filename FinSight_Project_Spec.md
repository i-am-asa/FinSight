
# FinSight – AI Portfolio Coach

## 1. Project Intent

FinSight is a professional web application that acts as a personal AI portfolio analyst.

Primary goals:
- Track user's stock/ETF holdings in one place.
- Calculate real-time or near real-time portfolio value.
- Give AI-driven feedback on risk, concentration, dividend income, etc.
- Let the user ask natural-language questions about their own money.
- Let the user run “what-if” scenarios (e.g. sell X / buy Y / add $200 monthly).

We are **not** trying to be a broker, we’re trying to be a brain that understands the user’s portfolio and goals.

This doc is for the code assistant (Cursor, etc.) to understand product intent and behavior while still allowing flexibility in tech stack and architecture decisions using current best practices.

---

## 2. Core User Stories

### 2.1 Portfolio Input
As a user, I can tell the system what I own (e.g. “2.3 shares NVDA at $180 avg cost”) and it:
- Understands what I meant (even if I typo the ticker).
- Resolves it to a real security (ticker, name, sector, asset type).
- Saves it as part of my portfolio.

### 2.2 Portfolio Dashboard
As a user, I can view a dashboard that shows:
- My positions (ticker, shares, avg cost, current price).
- My total portfolio value.
- Gain/loss %.
- How much each holding contributes as a % of my total.

### 2.3 AI Insights
As a user, I see plain-English insights like:
- “Your top 2 holdings are 65% of your total. That’s high concentration.”
- “You told me you care about safety + dividends, but 78% of your money is in high-volatility tech.”
- “You’re holding $312 in cash (~6% of your portfolio). Consider deploying it if your goal is long-term income.”

### 2.4 Scenario / Forecast
As a user, I can simulate:
- “If NVDA drops 20%, how does that affect my portfolio?”
- “If I move half of NVDA into SCHD, what happens to my dividend income and risk profile?”
- “If I add $200/month to DGRO for 12 months, what does that position look like?”

The system responds with math and a simple narrative (not financial guarantees).

### 2.5 AI Chat
As a user, I can ask questions like:
- “Where am I most overexposed?”
- “How much dividend income will I get in the next 12 months?”
- “What changed the most for me today?”
- “How risky am I if the market drops?”

The system uses my portfolio data + current prices to answer.

---

## 3. High-Level Functional Modules

These are logical modules. Exact code structure, frameworks, and services should follow best current practices recommended by the assistant / Cursor at build time.

### Module A. Portfolio Storage
- Stores user holdings.
- Each holding includes: ticker, company/fund name, number of shares, average cost per share, sector, intent (growth / dividend / speculative), and account type.
- Also stores user cash balance.
- Should support editing (update shares, avg cost, etc.).
- Should support deleting/removing a position.

### Module B. Market Data Layer
- Ability to look up:
  - Latest price for a ticker.
  - Daily % change.
  - Dividend yield (if available).
  - Sector / asset type (e.g. “Semiconductors”, “Dividend ETF”, “REIT”).
- Ability to search tickers by fuzzy name. Example: input “nvdia” → offer “NVDA – NVIDIA Corp”.
- This can be implemented using any reliable public or paid market data API (Polygon, Finnhub, Yahoo Finance style lookup, etc.).
- The app should cache data sensibly to avoid rate limits.

### Module C. Analytics / Metrics Engine
- Calculates:
  - Market value per holding.
  - Unrealized gain/loss in $ and %.
  - Weight of each holding in the total.
  - Total portfolio value.
  - Dividend income projection (12-month forward, based on yield * shares * price).
  - Sector allocation breakdown.

- Generates “snapshot” objects that can be fed to AI and displayed in UI.

### Module D. AI Insight Generator
- Consumes structured portfolio snapshot (positions, weights, risk notes, cash %, etc.).
- Produces human-readable feedback aligned with the user’s stated goal.
- Tone guidelines:
  - Calm, factual, and risk-aware.
  - No “pump this stock now.”
  - Focus on concentration, mismatch vs stated goals, cash drag, dividend stability, downside exposure.

- Should allow the user to define preferences like:
  - Risk profile (safe / moderate / aggressive).
  - Goal type (dividend income / long-term growth / balanced).
  - Things they do NOT want to invest in.
  - Time horizon (short-term cash need vs multi-year hold).

Those preferences shape the AI’s suggestions.

### Module E. Scenario / “What If” Simulator
- Lets the user pose a hypothetical change.
  - Sell/move some %, or price drop/rally.
  - Add recurring contributions.
- Runs the math.
- Summarizes result in plain English.
- This can reuse the Analytics Engine.

### Module F. AI Chat Interface
- Conversational layer that can answer questions using:
  - Current portfolio snapshot.
  - Most recent market data.
  - User’s saved preferences.
- Examples:
  - “What’s my biggest risk?”
  - “If I only add $200/month, what should I prioritize?”
  - “How exposed am I to one company or one sector?”

This chat is basically a smart query layer over the user’s live data.

---

## 4. Data We Care About Per Position

For each holding we want to maintain:
- ticker (canonical, like NVDA)
- displayName (“NVIDIA Corp” / “SCHD - Schwab U.S. Dividend Equity ETF”)
- sharesOwned (float)
- avgCostPerShare (float)
- currentPrice (fetched)
- sector (auto-detected)
- assetType (stock / ETF / REIT / other)
- accountType (taxable / retirement / etc.)
- intentTag (growth / dividend / speculative / income stability etc.)
- createdAt / updatedAt
- userId (to support multi-user later)

We also want:
- cashBalance for the user (uninvested cash matters for allocation advice).

We also care about:
- userGoal: e.g. “safety + dividends + cautious growth”
- riskTolerance: safe / moderate / aggressive
- timeHorizon: short-term / medium-term / long-term

Those feed into AI coaching.

---

## 5. AI Responsibilities

We expect AI to power four main behaviors:

1. **Input parsing**
   - User types messy text like:
     “2.3 shares of nvdia at 180 average cost, long term hold”
   - AI extracts:
     {
       "nameGuess": "nvidia",
       "shares": 2.3,
       "avgCost": 180,
       "intent": "long term hold"
     }
   - Then system attempts symbol lookup using nameGuess.

2. **Insight generation**
   - Turn raw numbers into human guidance.
   - Example output:
     “You have 42% of your total money in NVDA, which is very concentrated. That makes you sensitive to any big drop in one company. If you said you want safety + dividends, consider spreading some into dividend-oriented assets instead of adding even more NVDA.”

3. **Scenario explanation**
   - After we run math for “what if NVDA drops 20%,” AI writes the English summary:
     “If NVDA fell 20%, your total portfolio would drop ~13%. Your dividend income wouldn’t change because that mostly comes from SCHD and DGRO. So you’d take a hit in value but not in cash flow.”

4. **Conversation / Q&A**
   - User can ask “Where am I most exposed?” “What changed today?” etc.
   - AI uses the latest snapshot from Analytics + Market Data to answer in context.

Important: AI guidance should frame things as risk awareness / positioning, not guaranteed returns or individualized legal/financial/tax advice.

---

## 6. UI / UX Requirements

We want a professional, modern, finance-grade dashboard.
- Clean cards, soft rounded corners, subtle shadows.
- Dark mode and light mode.
- Smooth transitions / micro-animations for modals, hover states, etc.
- Sidebar for navigation:
  - Portfolio
  - Insights (AI)
  - Scenarios / What-If
  - Settings / Preferences
- Top bar showing:
  - Total portfolio value
  - Daily P/L badge
  - Quick-access “Ask your coach…” input box (even if it’s stubbed early).

The visual style should feel like:
- Serious enough to trust with money.
- Still modern and personal (not a 1990s brokerage terminal).
- The AI surfaces are visible from day one so the product is clearly “intelligent,” not just a spreadsheet.

Cursor / assistant can choose the most appropriate component library and styling approach following current best practices (examples include Tailwind, shadcn/ui, Chakra, Mantine, etc.). The goal is elegance + accessibility + developer velocity.

---

## 7. Development Phases / Sprints

We plan to iterate in vertical slices. Each sprint should result in something usable in the browser.

### Sprint 1: Portfolio Input & Display (MVP)
- A page to add holdings.
- Can enter free text (“2 shares apple 190 avg cost”).
- System resolves the ticker using fuzzy search.
- Holdings show up in a table/list.
- Data is persisted locally (DB / storage layer chosen by best practice).

### Sprint 2: Pricing & Valuation
- Pull latest price per ticker from a market data source.
- Compute current value, gain/loss, and portfolio total.
- Show total portfolio value and per-position P/L in the UI.

### Sprint 3: Insights Panel
- Generate simple insights:
  - Concentration risk.
  - Cash sitting idle.
  - Mismatch between stated goal and actual allocation.
- Display these insights in a dedicated “Insights / AI” section or sidebar component.

### Sprint 4: Scenario / What-If
- Let the user run one scenario:
  e.g. “What if NVDA drops 20%?”
- Recalculate portfolio impact and display results.
- AI writes a short human summary of what that scenario means.

### Sprint 5: Chat Interface
- Add a chat-style interface where the user can ask:
  - “What’s my biggest risk?”
  - “How much of my portfolio is tech?”
  - “How much dividend income in 12 months?”
- System responds using current portfolio data + current prices.

Future sprints can add:
- Historical snapshots / performance over time.
- Alerts / notifications.
- Broker syncing if brokerage APIs open up again.

---

## 8. Key Non-Goals (for now)

To keep scope under control:
- We are NOT executing live trades.
- We are NOT promising tax optimization or legal compliance advice.
- We are NOT ingesting raw brokerage data via private scraping.
- We are NOT doing high-frequency intraday algo trading.

We *are* focused on:
- Planning
- Awareness
- Risk understanding
- Income projection
- Behavior coaching

---

## 9. Style / Tone Guidelines for AI Output

When AI speaks to the user:
- Explain like you’re their smart friend, not a hedge fund manager.
- Use plain English, short paragraphs.
- Be honest about uncertainty. Avoid hype.
- Focus on “here’s what this means for you,” not generic market talk.
- Avoid guaranteed predictions (“this WILL go up”).
- Favor language like: “This concentrates risk,” “This is sensitive to…,” “If X happens then Y.”

Example good tone:
“You currently have 38% of your money in one stock. That means if that one name drops, your whole portfolio feels it. Since you said you prefer stability and dividend income, that level of concentration may not match your stated goal.”

---

## 10. Summary

This project builds:
1. A portfolio tracker that understands messy human input.
2. A valuation engine that knows your current worth, gains, and exposure.
3. An AI layer that gives feedback in plain English, personalized to your goals.
4. A scenario engine that answers “What happens if…?” before you do anything real.

The architecture, frameworks, state management, DB choice, hosting, and component libraries should follow current best practices and can be chosen by the code assistant at build time.

The main thing that should NOT change:
- The product behavior and intent described in this spec.
- The requirement that the app feels intelligent, not just spreadsheet math.
- The requirement that insights are personalized to the user’s stated risk/goals.

End of spec.

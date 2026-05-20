# CLAUDE.md — ApexTrader AI

## Project Overview

**ApexTrader AI** is a browser-based market intelligence terminal that combines real-time crypto market data with Gemini AI chat capabilities. It features a dark-themed trading UI, user authentication with admin approval flow, and chart analysis via the Candle Range Theory (CRT) methodology.

The app runs fully in the browser — there is no backend server. User data is persisted in `localStorage`. The Gemini API key is the only external dependency.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | React 19 (JSX transform, no class components) |
| Language | TypeScript 5.8, strict ESNext target |
| Build tool | Vite 6 (dev port: 3000, host: 0.0.0.0) |
| Styling | Tailwind CSS v3 (loaded via CDN in `index.html`, configured inline) |
| Fonts | Inter (sans-serif), JetBrains Mono (monospace) — loaded via Google Fonts |
| AI | `@google/genai` SDK v1.39+ — Gemini 3 Pro Preview model |
| Charts | `lightweight-charts` v5 (imported but chart rendering is currently disabled; text-only mode) |
| Market data | Binance public WebSocket stream (no API key required) |

**No test framework, no linter config, no CSS preprocessor.** This is a lean prototype.

---

## Repository Structure

```
/
├── index.html          # App shell; Tailwind CDN config, font imports, import map
├── index.tsx           # React root mount
├── App.tsx             # Root component — all app state lives here
├── types.ts            # All shared TypeScript interfaces and types
├── vite.config.ts      # Vite config; injects GEMINI_API_KEY as process.env.API_KEY
├── tsconfig.json       # TypeScript config (bundler resolution, no emit)
├── package.json        # npm scripts and dependencies
├── metadata.json       # App metadata (name, description)
├── components/
│   ├── AuthForm.tsx    # Login / registration form with animated background
│   ├── AdminDashboard.tsx  # Admin-only user management panel
│   ├── MarketWidget.tsx    # Live crypto ticker bar (Binance WebSocket)
│   ├── Notification.tsx    # Toast notification system
│   ├── TradingChart.tsx    # Chart component (lightweight-charts, currently unused in main flow)
│   ├── Loader.tsx          # Animated loading indicator
│   └── Icons.tsx           # All SVG icons as React components
└── services/
    ├── geminiService.ts    # Gemini AI chat session management
    └── userService.ts      # User CRUD, auth, localStorage persistence
```

---

## Key Architecture Decisions

### State management
All state is managed in `App.tsx` with `useState`/`useCallback`/`useEffect`. There is no state management library. State is passed down as props — no context or global store.

### Authentication flow
- `userService` (singleton class) reads/writes a `Record<string, User>` to `localStorage` under key `apex_users_db`.
- Default seed admin: `admin@apex.ai` / `admin123` (plain-text password — this is a prototype, not production).
- New registrations default to `status: 'pending'` and cannot log in until an admin approves them.
- Sessions are persisted to `localStorage` under key `apex_session` as a serialized `User` object.
- On app load, the stored session is re-validated by calling `userService.login()` to confirm the account is still `active`.

### Gemini AI service
- `GeminiService` maintains a single persistent `Chat` session (`ai.chats.create`). Calling `startNewSession()` resets the conversation history.
- The model is `gemini-3-pro-preview` with `thinkingBudget: 32768` tokens and `googleSearch` grounding enabled.
- Temperature is `0.4`.
- When an image attachment is sent, a CRT (Candle Range Theory) prompt prefix is injected to force chart-specific analysis.
- Text file attachments are injected as raw text within the message.
- The `API_KEY` environment variable is mapped from `GEMINI_API_KEY` in `.env.local` via Vite's `define`.

### Styling conventions
- Tailwind is loaded via CDN in `index.html`, **not** via PostCSS/npm. This means:
  - No `tailwind.config.js` file — the config is the inline `tailwind.config = { ... }` script in `index.html`.
  - Custom colors are defined there: `trade.accent` (`#06b6d4`), `trade.up` (`#10b981`), `trade.down` (`#f43f5e`), `gray.850/900/950`.
  - Do **not** add a `tailwind.config.js` or install `tailwindcss` as an npm package — it will conflict.
- Use `font-sans` for body text (Inter) and `font-mono` for code/data (JetBrains Mono).
- The dark theme is `bg-gray-950` / `bg-gray-900` backgrounds with `text-gray-100` / `text-gray-400` text.
- `trade-accent` (cyan `#06b6d4`) is the primary brand/interaction color.

---

## Core Data Types (`types.ts`)

```typescript
User          // email, name, role ('admin'|'user'), status ('pending'|'active'|'rejected'), password?, joinedAt
Message       // id, role ('user'|'model'), text, image?, file?, timestamp, isThinking?
MarketTicker  // symbol, price, changePercent
Notification  // id, type ('info'|'success'|'warning'|'error'|'market'), title, message
```

---

## Development Workflows

### Running locally
```bash
npm install
# Create .env.local with:
# GEMINI_API_KEY=your_key_here
npm run dev       # http://localhost:3000
```

### Building for production
```bash
npm run build     # outputs to dist/
npm run preview   # preview the build locally
```

### Environment variables
| Variable | Required | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | Yes | Google Gemini API key. Set in `.env.local`. Injected by Vite as `process.env.API_KEY`. |

The app will load but AI features will silently fail if the key is missing or invalid.

### Default admin credentials
- Email: `admin@apex.ai`
- Password: `admin123`

---

## Component Reference

### `App.tsx`
The single root component. Owns all app-level state:
- `user` — currently logged-in `User | null`
- `view` — `'chat' | 'admin'`
- `messages` — chat history array
- `notifications` — toast queue
- `currentSymbol` — selected market ticker symbol
- `attachedFile` / `previewImage` — pending file attachment state

Key handlers: `handleLogin`, `handleLogout`, `handleSendMessage`, `handleFileSelect`, `processFile`.

Clipboard paste of images is handled via a global `paste` event listener (active only when logged in and in chat view).

### `services/geminiService.ts`
Exported singleton: `geminiService`. Public API:
- `startNewSession()` — resets the Gemini chat context
- `sendMessage(text, attachment?)` — sends a message; returns the response text

### `services/userService.ts`
Exported singleton: `userService`. Public API:
- `getAllUsers()` — sorted by `joinedAt` desc
- `register(email, name, password)` — creates pending user
- `login(email, password)` — validates credentials and status
- `updateUserStatus(email, status)` — approve/reject (non-admin only)
- `deleteUser(email)` — remove user (non-admin only)
- `getDatabaseJSON()` — export users as JSON string
- `restoreDatabase(jsonStr)` — import users from JSON (ensures admin always present)
- `factoryReset()` — wipe all users, re-seed admin

### `components/MarketWidget.tsx`
Opens a Binance WebSocket for BTC, ETH, SOL, BNB tickers. Displays a horizontal scrollable ticker bar. Clicking a symbol updates `currentSymbol` in `App.tsx`. The WebSocket closes on component unmount.

### `components/AdminDashboard.tsx`
Shown only to users with `role === 'admin'`. Displays a user table with approve/reject/delete actions. Contains database backup (JSON download), restore (JSON upload), and factory reset controls.

### `components/Notification.tsx`
Toasts auto-dismiss after 5 seconds. `NotificationContainer` renders them fixed top-right. Uses `NotificationItem` internally.

### `components/Icons.tsx`
All icons are inline SVG components accepting an optional `className` prop. Icons available: `IconSend`, `IconUpload`, `IconCpu`, `IconChart`, `IconX`, `IconCheck`, `IconAlert`, `IconBell`, `IconDatabase`, `IconDownload`, `IconTrash`.

---

## Important Constraints & Gotchas

1. **No backend** — all data lives in `localStorage`. Clearing browser storage resets all users.
2. **Tailwind via CDN** — custom theme config is in `index.html`. Adding a `tailwind.config.js` will break styling.
3. **Plain-text passwords** — `userService` stores passwords in `localStorage` as plain text. Do not use real passwords. This is an acknowledged prototype limitation.
4. **Gemini model name** — the model `gemini-3-pro-preview` may change; update `MODEL_NAME` in `geminiService.ts` if API calls fail with a model-not-found error.
5. **`lightweight-charts` is imported but unused in the main flow** — `TradingChart.tsx` exists but is not rendered by `App.tsx`. The system report on login explicitly states "Charting: Disabled (Text-Only Mode)".
6. **`process.env.API_KEY`** — Vite's `define` replaces this at build time with the literal key string. Do not rely on `import.meta.env` for this variable; the service uses `process.env.API_KEY`.
7. **Session restore** — the stored session object includes the user's `password` field (see `App.tsx:50`). This is used to re-login on page reload.
8. **Import map** — `index.html` includes an import map for ESM-only environments (e.g., AI Studio). When running via Vite, the regular node_modules resolution takes precedence.

---

## Conventions for AI Assistants

- **TypeScript first** — all new files should be `.ts` / `.tsx`. Avoid `any`; use the types from `types.ts`.
- **No new state libraries** — extend `useState`/`useCallback` patterns already in `App.tsx`.
- **Props over context** — this codebase passes props down; don't add React Context without a compelling reason.
- **Singleton services** — `geminiService` and `userService` are module-level singletons. Don't instantiate them; import the exported instance.
- **Icons** — add new SVG icons to `components/Icons.tsx` following the existing pattern (functional component, `className` prop, explicit `width`/`height`).
- **Notifications** — surface user feedback via `addNotification('type', 'Title', 'Message')` rather than `alert()` (except where `window.confirm` is already used for destructive confirmations).
- **No comments for obvious code** — only add comments for non-obvious constraints or workarounds.
- **Styling** — use Tailwind utility classes. Custom colors (`trade-accent`, `trade-up`, `trade-down`, `gray-950`) are defined in `index.html`'s inline Tailwind config.

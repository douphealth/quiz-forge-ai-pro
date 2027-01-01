# QuizForge AI

Turns an article into a quiz: paste an address or a text, get checked questions with explanations, edit them, publish the quiz under its own link or export it as one HTML file for any website.

Live: https://quiz-forge-ai-pro.pages.dev

## How it is built

| Part | Where | What it does |
|---|---|---|
| Website | `src/`, Cloudflare Pages | React 18, TypeScript, Vite, Tailwind, shadcn/ui, TanStack Query, Zustand |
| Way to the server | `functions/api/` | Hands everything under `/api` to the server, so that both share one address |
| Server | `server/`, Cloudflare Worker `quizforge-api` | One Durable Object with its own SQLite database: accounts, quizzes, results, reading web pages, the free AI |
| Shared rules | `src/shared/` | What a quiz is, how the AI is asked, how answers are marked, the HTML export, and the contract between website and server (`api.ts`) |

There is no other service behind it, and all of it runs on Cloudflare's free plan.

### The AI

- **Free AI** (default, no key): Cloudflare Workers AI. 5 quizzes a day for visitors, 10 with an account, up to 20 questions each. The server adds up what the day has used and pauses before the free amount of the Cloudflare account ends, so it cannot cost anything.
- **Own OpenRouter key**: the browser calls OpenRouter directly. The key stays in the browser and never reaches the server.

Either way a second call answers the finished questions from the article without knowing which choice is marked; questions where the two disagree are dropped.

### Accounts

E-mail and password, no e-mails are sent. Passwords are stored as PBKDF2 hashes, sessions as hashes of a random key in an HttpOnly cookie. Whoever forgets the password gets back in with the recovery code shown at sign-up. Deleting the account removes everything that belongs to it.

## Working on it

```
npm install
npm run dev:server     # the server on port 8787; server/.dev.vars holds PAGE_KEY=local
npm run dev            # the website on port 8080
npm test
npm run typecheck
```

The free AI answers in `dev:server` only when wrangler is signed in to a Cloudflare account; it uses that account's daily amount.

## Going live

The website is built by Cloudflare Pages on every push to `main`. The server is deployed by hand, before a website version that needs something new from it:

```
npm run deploy:server
```

Website and server share one secret, `PAGE_KEY`. To set a new one:

```
npx wrangler secret put PAGE_KEY -c server/wrangler.jsonc
npx wrangler pages secret put PAGE_KEY
```

Tables are created on first use (`server/src/schema.ts`). The database can be restored to any minute of the last 30 days with Durable Object point-in-time recovery.

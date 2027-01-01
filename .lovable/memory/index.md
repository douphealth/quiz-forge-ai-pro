QuizForge AI - turns an article or a text into a checked quiz. Website on Cloudflare Pages, server is the Cloudflare Worker `quizforge-api`

## Constraints
- NO Supabase and NO Lovable Cloud: not for data, sign-in, functions or files. Supabase was removed on 1 January 2027. Never add it back, neither its package nor a `supabase/` folder
- Backend: the Cloudflare Worker in `server/`, one Durable Object with its own SQLite database. The website reaches it only under `/api`; `functions/api/` hands the calls on
- Secrets: only PAGE_KEY, set with wrangler for the Worker and for Pages, never written into the repository
- AI provider: Cloudflare Workers AI is the free default; with an own OpenRouter key the browser calls OpenRouter directly and the key stays in the browser (NOT Gemini directly, NOT Lovable AI)
- The server is released by hand (`npm run deploy:server`), before a website version that needs something new from it

## Design
- Primary: 262 83% 58% (purple)
- Accent: 172 66% 50% (teal)
- Fonts: Space Grotesk (display), Inter (body)
- Success: 152 69% 41%, Warning: 38 92% 50%

## Architecture
- `server/src/app.ts`: accounts, quizzes, results, reading web pages
- `server/src/free-ai.ts`: the free AI and its daily limit
- `server/src/schema.ts`: the tables, created on first use
- `src/shared/`: what a quiz is, how the AI is asked, marking, HTML export, and `api.ts`, the contract between website and server
- More in `README.md`

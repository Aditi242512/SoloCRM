# SoloCRM — AI-Powered Outreach & Content Suite 🚀

> AI-first CRM and outreach assistant that helps creators and small teams generate content, manage outreach, and automate follow-ups.

## Product Overview

SoloCRM is a lightweight AI SaaS portfolio project combining a modern React + Vite frontend, Supabase for auth & storage, Cloudflare Workers for server-side routes, and Make.com workflows to automate email follow-ups and content generation.

## Problem Solved

- Writers and small sales teams waste time on repetitive outreach and content ideation.
- Manual follow-ups and content scheduling are error-prone and inconsistent.

SoloCRM automates content generation, schedules outreach, and manages follow-ups to increase response rates and save time.

## Solution Architecture

```mermaid
flowchart LR
  A[User (Browser)] -->|requests| B[Frontend (Vite + React)]
  B --> C[Cloudflare Worker / Server]
  C --> D[Supabase (Auth, DB, Storage)]
  C --> E[AI Services (OpenAI / Anthropic) :via API]
  C --> F[Email Service / SMTP]
  F --> G[Recipients]
  subgraph Automations
    H[Make.com Workflows]
    H --> F
    H --> D
  end
  D -->|events| H
```

## Features

- AI content generation (posts, emails, follow-up drafts) ✍️
- Outreach sequence scheduling and automated follow-ups ✉️
- Content calendar & library 📅
- In-app reminders and task management ⏰
- Supabase-authenticated user accounts 🔒

## Workflow Explanation

1. User composes a campaign in the frontend.
2. Frontend calls server endpoints (Cloudflare Worker) which validate/authorize the request.
3. Server requests AI-generated content from configured AI provider.
4. Content is saved to Supabase, and Make.com workflows schedule and send emails via the configured email provider.
5. Replies and delivery events update the database and trigger follow-ups.

## Tech Stack

- Frontend: React, TypeScript, Vite
- Backend: Cloudflare Workers (Wrangler), server.ts
- Database/Auth: Supabase
- Automations: Make.com (workflows in `Backend/`)
- Hosting: Cloudflare Workers / Static hosting (Vercel, Netlify optional)
- AI: OpenAI / Anthropic (configurable APIs)

## Installation

- Clone the repo:

```bash
git clone https://example.com/your/SoloCRM-Final.git
cd SoloCRM-Final/Frontend
```

- Install dependencies:

```bash
# npm
npm install
# or bun / pnpm
```

- Create a `.env` from the example and fill in real values:

```bash
cp Frontend/.env.example Frontend/.env
# Edit Frontend/.env and add your keys
```

- Run locally:

```bash
npm run dev
```

## Environment Variables

Create `Frontend/.env` from `Frontend/.env.example`. Required variables:

- `SUPABASE_URL` — your Supabase URL (https://your-project.supabase.co)
- `SUPABASE_PUBLISHABLE_KEY` — Supabase anon/public key
- `VITE_SUPABASE_PROJECT_ID` — Supabase project ref
- `VITE_SUPABASE_PUBLISHABLE_KEY` — Vite-exposed publishable key
- `VITE_SUPABASE_URL` — same as `SUPABASE_URL`

Example (`Frontend/.env.example`):

```
SUPABASE_PUBLISHABLE_KEY=__SUPABASE_PUBLISHABLE_KEY__
SUPABASE_URL=__SUPABASE_URL__
VITE_SUPABASE_PROJECT_ID=__VITE_SUPABASE_PROJECT_ID__
VITE_SUPABASE_PUBLISHABLE_KEY=__VITE_SUPABASE_PUBLISHABLE_KEY__
VITE_SUPABASE_URL=__VITE_SUPABASE_URL__
```

> Security: Do NOT commit your real `.env` to git. Use environment secrets in CI and hosting.

## Screenshots & GIFs

- Dashboard: `Screenshot/SoloCRM-Dashboard.png`
- Clients: `Screenshot/SoloCRM-Clients.png`
- Content Calendar: `Screenshot/SoloCRM-Content Calendar.png`
- Content Library: `Screenshot/SoloCRM-Content Library.png`
- Outreach History: `Screenshot/SoloCRM-Outreach History.png`
- Reminders: `Screenshot/SoloCRM-Reminders.png`

You can add GIF demos in `Screenshot/` as `demo-*.gif` and link them here:

![Demo GIF](Screenshot/demo.gif)

## Screenshots

![SoloCRM-Content Calendar](Screenshot/SoloCRM-ContentCalendar.png)
![SoloCRM-Content Library](Screenshot/SoloCRM-ContentLibrary.png)
![SoloCRM-Dashboard](Screenshot/SoloCRM-Dashboard.png)
![SoloCRM-Outreach History](Screenshot/SoloCRM-OutreachHistory.png)
![SoloCRM-Reminders](Screenshot/SoloCRM-Reminders.png)
![SoloCRM-Clients](Screenshot/SoloCRM-Clients.png)
![Project Explainer Image](Screenshot/ProjectExplainerImage.png)


Note: For the image to be visible on your GitHub Pages site, commit and push the image and the updated `README.md` to the repository. Use relative paths (as above) so GitHub Pages serves the asset correctly.

Example commands (run from repo root):

```powershell
git add Screenshot/Project-Explainer.png README.md
git commit -m "docs: add project explainer image to README"
git push origin main
```

If your GitHub Pages site uses a different branch (e.g., `gh-pages`), push to that branch instead. GitHub Pages will serve files from the branch configured in the repository settings.

## Deployment

- Cloudflare Workers: Use `wrangler` with `Frontend/wrangler.jsonc` for server-side routes.
- Static site: deploy `Frontend/dist` to Vercel/Netlify/Cloudflare Pages.

Demo / Live links (replace with your deployments):

- Staging: https://staging.example.com
- Production: https://app.example.com

## Future Roadmap

- Add role-based access & teams
- Support multiple AI providers with managed costs
- Add analytics dashboard for outreach performance
- Add a visual campaign builder

## Creator

Built by Aditi — AI & product engineer. Contact: your.email@example.com

## License

This project is released under the MIT License. See `LICENSE` for details.

---

If you'd like, I can also:

- Add actual GIF demos (please provide them)
- Sanitize committed secrets automatically (I can add a script you can run locally)
- Create a `Frontend/.env.example` and small cleanup script (I included one in `scripts/`)

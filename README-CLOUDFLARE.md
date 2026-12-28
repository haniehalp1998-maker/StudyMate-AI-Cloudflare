# StudyMate AI — Cloudflare Pages Edition

This project keeps the existing React/Vite application and its six study areas. The Gemini tutor backend is adapted to Cloudflare Pages Functions; the API key is read only from the server-side `GEMINI_API_KEY` secret.

## Architecture

- **Cloudflare Pages:** serves the existing Vite-built React application from `dist/`.
- **Cloudflare Pages Functions:** `functions/api/tutor/index.ts` serves `POST /api/tutor`; `functions/api/tutor/health.ts` serves `GET /api/tutor/health`.
- **Gemini Developer API:** `gemini-3.5-flash-lite` via Google's `generateContent` REST API. The request uses the `x-goog-api-key` header from the server runtime.
- **Local development:** the original Express adapter remains available via `npm run dev`.

## Requirements

- Node.js 20.19+ or 22.12+ (Vite 8 requirement).
- A Cloudflare account on the Free plan.
- A Google AI Studio project/key that is actually eligible for Gemini API Free Tier.

No Cloudflare paid Workers plan, Google Cloud Billing account, or card is configured or required by this project. Google controls free-tier eligibility and quotas per project/account; a model being listed does not guarantee every project can invoke it for free.

## Local development

1. Copy `.env.example` to `.env`.
2. Create a Gemini API key in Google AI Studio and place it in `.env` as `GEMINI_API_KEY=...`.
3. Install dependencies: `npm install`.
4. Start the local app: `npm run dev`.
5. Open `http://localhost:3000`.

Do not commit `.env` or paste a real API key into source files.

## Deploy using Cloudflare Pages (Git integration)

1. Push this project to a GitHub or GitLab repository. Do not include `.env`, `.dev.vars`, or any real API key.
2. In Cloudflare Dashboard, open **Workers & Pages → Create → Pages → Connect to Git**.
3. Select the repository and configure:
   - Framework preset: **Vite** (or None if Vite is not offered)
   - Production branch: your default branch
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Root directory: `/` (the repository root containing `package.json`)
4. Create the Pages project. Cloudflare automatically detects the `functions/` directory at the repository root.
5. Open the Pages project → **Settings → Variables and Secrets** (or **Settings → Environment variables**, depending on dashboard UI).
6. Add a **Secret** named `GEMINI_API_KEY`, paste the key from Google AI Studio, and apply it to the Production environment. Add it to Preview only if you want preview deployments to call Gemini too.
7. Trigger a new deployment after adding the secret.
8. Open `https://YOUR-PROJECT.pages.dev/api/tutor/health`. Expected response includes `configured: true` and `model: gemini-3.5-flash-lite`. It never returns the secret.
9. Open the site and send a test question in the Tutor page. Check that the selected language and level are reflected in the answer.

## Deploy using Wrangler CLI

From the repository root:

```bash
npm install
npx wrangler login
npx wrangler pages project create studymate-ai
npm run build
npx wrangler pages secret put GEMINI_API_KEY --project-name studymate-ai
# Paste the key when prompted; do not put it in a command-line argument.
npx wrangler pages deploy dist --project-name studymate-ai
```

If the project already exists, skip `pages project create`. When changing a secret, redeploy or restart the deployment as appropriate.

## Free-tier behavior and limits

- **Cloudflare Pages:** static asset requests are free and unlimited. Pages Functions share the Workers Free allowance: 100,000 requests per day across Workers/Functions, resetting at midnight UTC, with 10 ms CPU time per invocation. Pages Free currently allows up to 500 builds per month. Limits can change; check Cloudflare's official documentation before launch.
- **Gemini:** this app uses `gemini-3.5-flash-lite`; Google's current pricing table lists its standard input and output tokens as free of charge. Google can change model availability, per-project eligibility, rate limits, daily quotas, and reset windows. The exact quota is project-specific and should be checked in Google AI Studio's rate-limit dashboard; the app deliberately does not hard-code a potentially stale request count. Google also notes that Free-tier content may be used to improve its products, unlike the Paid tier.
- A `429`/quota response is surfaced as a quota error. If Google supplies `Retry-After` or a retry delay in its response, the app displays a countdown and enables retry when the countdown ends. If Google does not provide a reset time, the app still offers a manual retry; it cannot accurately promise when quota will reset.
- Some Google AI Studio projects/accounts may return `403` stating that Free Tier is unavailable. This is a Google eligibility restriction, not a Cloudflare deployment issue. This project will not activate billing, prepay credits, or switch to paid usage.
- The API key is sent only from the Pages Function to Google over HTTPS. It is not embedded in Vite assets, HTML, browser JavaScript, or the health response.

## Operational notes

- The application stores study state and tutor history in the user's browser `localStorage`; it is not synchronized between devices and clearing browser storage can erase it. No database or paid storage service was added.
- The public tutor endpoint can consume the owner's Gemini quota. For a public launch, configure Cloudflare's available WAF/rate-limiting protections for `/api/tutor` and monitor Gemini usage in AI Studio. Cloudflare's in-memory isolate state is not a reliable global rate limiter, so this project does not pretend to provide a global per-user quota.
- The API validates request size, language, subject, level, question length, and conversation history length. Gemini's transient server/network errors receive at most one automatic retry; quota/auth errors are not automatically retried.
- The existing UI, translations, images, study pages, local persistence, and tutor retry flow are retained.

## Troubleshooting

- `configured: false`: the Pages secret is missing or not set for the active environment; add `GEMINI_API_KEY` as a Secret and redeploy.
- `API_KEY_INVALID` or `403`: verify the key and project in Google AI Studio. If Google says Free Tier is unavailable for that project, this code will not bypass the restriction.
- `QUOTA_EXCEEDED` / `429`: wait for the provider's indicated reset time, then retry. Check AI Studio → Usage / Rate limits for the current quota.
- `TEMPORARY_ERROR` / `503`: retry later; free-tier capacity and latency are not guaranteed.
- Build errors: use a supported Node version (22.12+ recommended), run `npm install`, then `npm run lint` and `npm run build`.

## Key files

- `functions/api/tutor/index.ts` — Cloudflare tutor API route.
- `functions/api/tutor/health.ts` — secret-safe health route.
- `server/geminiTutor.ts` — shared validation, prompts, structured response parsing, retry-delay parsing, and Gemini REST integration.
- `server.ts` — retained local Express development adapter.

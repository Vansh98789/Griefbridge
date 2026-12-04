[Home](../README.md) · [Features](FEATURES.md) · [How it works](ARCHITECTURE.md) · [Safety & privacy](SAFETY-AND-PRIVACY.md) · [Built with Kiro](BUILT-WITH-KIRO.md) · [Run it](SETUP.md) · **Deploy**

---

# Deploy it for free

The website goes on **Vercel**, the API on **Render**, and the database stays on **Neon**. All three have free tiers, and you do not need a domain.

## Quickest way: everything on Render with one Blueprint

The repo has a [`render.yaml`](../render.yaml) that describes both the API and the website.

1. On [render.com](https://render.com), choose **New → Blueprint** and pick this repo.
2. Render lists the two services (`griefbridge-api` and `griefbridge-web`) and asks for the secret values once: the database URL, the Gemini and Groq keys, and the Clerk keys.
3. Click **Apply**. If Render changed a service name, open `render.yaml` and fix `FRONTEND_URL` (API) and `NEXT_PUBLIC_API_URL` (website) to match the real addresses, then redeploy the website.

The free website instance has 512 MB of memory and a Next.js build can run out of it. If the website build fails for that reason, deploy the website on Vercel using the steps below and keep only the API on Render.

## Or split it: Vercel for the website, Render for the API

## 1. API on Render

1. On [render.com](https://render.com), choose **New → Web Service** and connect this repo.
2. Set **Root Directory** to `apps/api`, **Runtime** to Docker, and **Instance Type** to Free.
3. Set **Health Check Path** to `/health`.
4. Add these environment variables in the dashboard:
   - `DATABASE_URL`
   - `GEMINI_API_KEY` and `GROQ_API_KEY`
   - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`
   - `FRONTEND_URL`, set in step 3 below
5. Deploy and copy the URL. The container applies database migrations before it starts.

## 2. Website on Vercel

1. On [vercel.com](https://vercel.com), import this repo and set **Root Directory** to `apps/web`.
2. Add the variables from `apps/web/.env.local`: `GEMINI_API_KEY`, the Clerk keys and URLs.
3. Set `NEXT_PUBLIC_API_URL` to your Render URL.
4. Deploy and copy the Vercel URL.

## 3. Connect them

On Render, set `FRONTEND_URL` to your Vercel URL so the browser may call the API, then redeploy.

## On free tiers

- **Render sleeps after about 15 minutes idle.** The first request can take a minute. Open the site a few minutes before a demo, or ping `/health` every 5 minutes with a free uptime monitor.
- **Uploaded originals are not kept** on Render's free disk, which is wiped on each deploy. Extracted text and AI results still save to the database. Set the `R2_*` variables to keep originals.
- **Clerk development keys** are fine for a demo and may show a "development mode" badge.
- **Keep keys in the dashboards only.** Never commit a `.env` file.

The repo also has a GitHub Actions workflow that runs the API tests, checks the migrations, and runs the web type check, lint and build on every pull request.

---

Back to [Home](../README.md)

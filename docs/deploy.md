# Deploying

1. Import this repo in Vercel. `vercel.json` sets the build (`npm run build`) and the output directory (`public`).
2. In the project, open Storage, create a Supabase database, and connect it to the project. This sets `POSTGRES_URL`. With a Supabase project you already have, add its transaction pooler connection string as `POSTGRES_URL` under Environment Variables instead.
3. Optional Google sign-in, so a name can follow someone across devices. Skip this and the site works with saved names alone. In Google Cloud Console, open APIs & Services, set up the OAuth consent screen (External), then Credentials, Create credentials, OAuth client ID, type Web application. Under Authorized JavaScript origins add the site's URL (for example `https://angler-club.vercel.app`; add `http://localhost:3999` to try it locally). Copy the Client ID into `GOOGLE_CLIENT_ID` under Environment Variables. No client secret is needed. While the consent screen is in Testing, only listed test users can sign in; publish it to open it to anyone. Without it, the Google button simply doesn't appear.
4. For the trip planner, add `ANTHROPIC_API_KEY` (from the Claude Console) under Environment Variables. `PLANNER_MODEL` optionally overrides the model (default `claude-sonnet-5-5`).
5. Optional: for an email to the owner when someone signs up, add `RESEND_API_KEY` (from resend.com). See "Admin page" in [features.md](features.md).
6. Redeploy, then open `/api/health`. It should return `{"ok":true,"clubs":0}`.

Supabase pauses free projects after a week without traffic, and the site then fails with "tenant/user ... not found". `vercel.json` runs a daily cron against `/api/health` to keep it awake. If it does pause, restore the project in the Supabase dashboard.

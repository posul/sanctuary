# Setting up Sanctuary on Cloudflare

About 30 minutes, once. Everything happens in the same Cloudflare account as Tripper. Run the commands from a clone of this repo on your Mac (`npm install` first; `npx wrangler login` if Wrangler asks).

Plan: https://claude.ai/artifact/Y3WhNiUfkooB2zJjMK99Un

## 1. Create the storage (dev and production)

```bash
npx wrangler d1 create sanctuary-db
npx wrangler d1 create sanctuary-db-dev
npx wrangler kv namespace create sanctuary-kv
npx wrangler kv namespace create sanctuary-kv-dev
npx wrangler r2 bucket create sanctuary-files
npx wrangler r2 bucket create sanctuary-files-dev
```

Each `create` prints an id. Put them in `wrangler.jsonc` in place of `REPLACE_WITH_PROD_D1_ID`, `REPLACE_WITH_DEV_D1_ID`, `REPLACE_WITH_PROD_KV_ID` (twice) and `REPLACE_WITH_DEV_KV_ID` (twice). Commit to `dev`.

## 2. Let GitHub deploy

The repo needs the same `CLOUDFLARE_API_TOKEN` secret as Tripper (GitHub → posul/sanctuary → Settings → Secrets and variables → Actions → New repository secret). Also create two environments, `dev` and `production` (Settings → Environments), as in Tripper.

Pushing to `dev` now applies migrations and deploys the dev site; merging `dev` into `main` deploys production. Before step 1 is done the workflow still runs the checks and skips the deploy.

## 3. Create your account

After the first deploy of each site:

```bash
npm run user -- --username paul --name Paul --email <your email> --target dev
npm run user -- --username paul --name Paul --email <your email> --target prod
```

It asks for the password (12 characters or more) without showing it. Then sign in, and add Mark and Megan in **Admin → Add person** with a starting password each. Send those privately; they can change them in Settings.

## 4. Put Cloudflare Access in front

Access asks for a one-time code by email before anyone even sees the sign-in page.

1. Cloudflare dashboard → **Workers & Pages** → `sanctuary` → **Access** tab (older dashboards: Settings → Domains & Routes) → **Protect this Worker behind Access** → **All traffic**.
2. Policy: **Allow**, *Emails*: your email, Mark's and Megan's. Session duration: 1 month is fine.
3. **Let Claude through.** Claude's servers can't do the email code, so the connector paths must skip Access; they have their own sign-in. In **Zero Trust → Access → Applications → Add an application → Self-hosted**, add the paths `/mcp`, `/oauth/*` and `/.well-known/*` on the same hostname, with one policy: action **Bypass**, include **Everyone**. A path rule beats the Worker-wide one. (`/authorize` stays behind Access: it opens in your own browser.)
4. Optional extra check inside the app: copy the application's **Audience (AUD) tag** (Zero Trust → Access → Applications → sanctuary → Overview) and your team domain (Zero Trust → Settings → Custom pages; it looks like `https://<team>.cloudflareaccess.com`) into `ACCESS_AUD` and `ACCESS_TEAM_DOMAIN` in `wrangler.jsonc`, then deploy. The API then refuses any request that didn't come through Access.

Repeat for `sanctuary-dev` if you want the dev site locked too (recommended; it gets a copy of real data).

## 5. Connect Claude

In Claude → Settings → Connectors → **Add custom connector**, use `https://sanctuary.<your-subdomain>.workers.dev/mcp`. Claude opens the Sanctuary consent page: sign in with your Sanctuary username and password, and tick **Allow changes** if Claude may add draft tasks, costs and contacts. Admin → Claude shows every connection and every change, with Disconnect and Undo.

## 6. Later

- **In-app Claude features** (Backlog) will need an Anthropic API key: `npx wrangler secret put ANTHROPIC_API_KEY` (and `--env dev`), with a monthly spend limit of about US$20 set in the Anthropic console.
- **Tax categories**: check them with the accountant; they are one list in `src/shared/types.ts`.

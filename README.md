# Finsights

Financial insights platform — connects to Xero and surfaces clean, actionable accounting data.

---

## Environments

| Environment | Purpose | Supabase Project | Xero App | Deployment |
|---|---|---|---|---|
| **Development** | Local iteration | Dev Supabase project (see `.env.local`) | Dev Xero app → `localhost:3000` | `npm run dev` on feature branches |
| **Staging** | Pre-production testing | Separate Supabase project | Separate Xero app → staging URL | Vercel Preview (`staging` branch) |
| **Production** | Real users | Separate Supabase project | Separate Xero app → production domain | Vercel Production (`main` branch) |

> **Rule**: Never point staging or dev code at the production Supabase project. Each environment has its own credentials — they are never shared.

**Branch promotion**: `feature-branch` → PR → merge to `staging` → verify → merge to `main` → production.

---

## Quick Start (Development)

```bash
# 1. Install dependencies
npm install

# 2. Copy env template and fill in values
cp .env.local.example .env.local

# 3. Start local dev server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Environment Variables

All secrets live in `.env.local` (never committed). See `.env.local.example` for the full list.

```bash
# Generate a fresh ENCRYPTION_KEY
openssl rand -hex 32
```

---

## Xero App Registration

Register three separate apps at [developer.xero.com](https://developer.xero.com/myapps):

1. **Dev app** — redirect URI: `http://localhost:3000/api/v1/xero/callback`
2. **Staging app** — redirect URI: `https://staging.yourdomain.com/api/v1/xero/callback`
3. **Production app** — redirect URI: `https://yourdomain.com/api/v1/xero/callback`

Each app gives you a **Client ID** and **Client Secret** — store them in the matching environment's variables only.

Scopes required (read-only for Phase 1):
```
openid profile email accounting.transactions.read accounting.contacts.read accounting.settings.read offline_access
```

---

## API

All business logic is exposed via `/api/v1/...`. The frontend is a consumer of this API, not a place where logic lives.

| Endpoint | Method | Auth | Description |
|---|---|---|---|
| `/api/v1/health` | GET | None | Health check |
| `/api/v1/xero/connect` | GET | Required | Initiate OAuth, returns Xero auth URL |
| `/api/v1/xero/callback` | GET | State-based | Handle OAuth callback |
| `/api/v1/xero/disconnect` | POST | Required | Disconnect Xero, revoke tokens |
| `/api/v1/xero/sync` | POST | Required | Trigger full raw data sync |
| `/api/v1/xero/sync-runs` | GET | Required | List sync history |

All responses use the shape: `{ data: T | null, error: { message: string, code: string } | null }`

---

## Security Notes

- **Tokens at rest**: Encrypted with AES-256-GCM. The `ENCRYPTION_KEY` is required and must stay secret.
- **Tokens never in browser**: Access and refresh tokens are server-side only.
- **Row Level Security**: Every table with user data has Supabase RLS enabled — a user can only ever read their own rows.
- **Scopes**: Read-only in Phase 1. No write scopes are requested.

---

## Incident Response: If a Xero Token Is Leaked

1. **Revoke immediately**: Go to [developer.xero.com](https://developer.xero.com/myapps) → your app → revoke all tokens, or call Xero's revocation endpoint.
2. **Rotate the encryption key**: Generate a new `ENCRYPTION_KEY`, update in all environments. Note: existing encrypted tokens become unreadable — affected users will need to reconnect.
3. **Identify affected users**: Query `xero_connections` for rows updated before the key rotation.
4. **Force reconnection**: Set `status = 'needs_reconnect'` on affected connections.
5. **Notify affected users** (if any real users were connected at time of leak).

---

## Data Retention Policy

When a user disconnects their Xero account:
- **Tokens**: Immediately deleted/cleared from `xero_connections`.
- **Raw synced data** (accounts, contacts, invoices, bills, transactions): Retained for **30 days** after disconnection to allow the user to reconnect without losing history, then hard-deleted by a scheduled job.
- **Sync run logs**: Retained for **90 days**, then deleted.

This policy should be documented in any future privacy policy before onboarding real users.

---

## Phase 1 Scope

Phase 1 is **Xero connection + raw data sync only**. The following are explicitly **out of scope** until Phase 2:
- Account mapping / canonical model
- Dashboard charts / analytics
- Forecasting
- Public API

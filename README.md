# CloudEagle — Calendly AI Integration Builder

A full-stack prototype based on the supplied PM brief and its Calendly API documentation URL. It combines (1) a Calendly-specific integration-code generator and (2) a live, read-only Calendly connector using OAuth 2.1 Authorization Code + mandatory PKCE S256.

## Features

- React + TypeScript dashboard with Monaco code editor.
- Calendly-specific starter generator for API v2 (`https://api.calendly.com`). It includes `GET /users/me`, `GET /users/{uuid}`, `GET /scheduled_events`, and `GET /scheduled_events/{uuid}/invitees`.
- Optional OpenAI-backed generation; without an OpenAI key the Calendly-specific TypeScript starter is generated locally.
- Calendly OAuth connection. Client secret and tokens stay on the server; no access token is pasted into the browser.
- Live profile, scheduled events (up to 20 pages), and invitees retrieval.
- OAuth state validation, PKCE S256, refresh-token handling, API host allowlisting, and bounded 429 retry handling.
- Static code checks and an explicit approval gate. **Generated code is not executed by the API server and approval does not deploy it.**

## Requirements

- Node.js 20+ and npm.
- A Calendly account.
- A Calendly OAuth app (recommended: create a Sandbox app first).
- Optional OpenAI API key for model-powered code generation.

## 1. Install and start

```bash
npm install
cp server/.env.example server/.env
npm run dev
```

Open `http://localhost:5173`. Backend runs at `http://localhost:4000`.

## 2. Configure Calendly OAuth (no Personal Access Token required)

1. Sign in to Calendly and open **Profile → Developer → OAuth apps** (or the Calendly Developer Portal).
2. Create an OAuth app. Choose **Sandbox** for development/testing.
3. Set its Redirect URI to exactly:
   `http://localhost:4000/api/calendly/oauth/callback`
4. Request only these read scopes for this prototype:
   - `users:read`
   - `scheduled_events:read`
5. Save the Client ID and Client Secret.
6. Put them in `server/.env`:

```env
CALENDLY_CLIENT_ID=your_client_id
CALENDLY_CLIENT_SECRET=your_client_secret
CALENDLY_REDIRECT_URI=http://localhost:4000/api/calendly/oauth/callback
CLIENT_ORIGIN=http://localhost:5173
```

7. Restart `npm run dev`, then click **Connect Calendly account** in the dashboard and authorize the app.

Calendly requires PKCE with `S256` for OAuth apps. Use a Sandbox OAuth app while testing; Calendly's production OAuth redirect URI must use HTTPS.

## 3. Optional AI code generation

Add your OpenAI key to `server/.env`:

```env
OPENAI_API_KEY=your_openai_api_key
OPENAI_MODEL=gpt-6.3-astra
```

Without this key, the app still generates the Calendly-specific API v2 starter using its local template.

## API routes

- `GET /api/calendly/status` — OAuth configuration/connection status.
- `GET /api/calendly/oauth/start` — start OAuth + PKCE.
- `GET /api/calendly/oauth/callback` — exchange authorization code for tokens.
- `POST /api/calendly/disconnect` — disconnect current in-memory session.
- `GET /api/calendly/me` — current Calendly user.
- `GET /api/calendly/events?count=20` — scheduled events for connected user, follows `pagination.next_page` (maximum 20 pages).
- `GET /api/calendly/events/:uuid/invitees` — invitees for a scheduled event.

## Important Calendly API scope/feature note

The PM brief asks for users and usage data. Calendly's API provides user and scheduling resources, but this implementation deliberately does **not** invent a generic `/usage` endpoint. Activity log entries are an Enterprise-only capability and are not equivalent to a generic usage analytics endpoint. Confirm the customer's plan, role, and granted scopes before enabling additional endpoints.

## Prototype limitations — read before production

- OAuth tokens and OAuth state are held in process memory. Restarting the backend loses the connected session. For production, persist encrypted tokens per tenant using a KMS/Vault-backed secret store and implement tenant isolation, revocation, RBAC, and audit logs.
- The prototype has one in-memory Calendly connection, not multi-tenant customer account management.
- The generated-code validation endpoint performs static checks only. It does not execute generated code. Production requires ephemeral isolated containers/VMs with CPU, memory, filesystem, process, and outbound-network limits.
- The production approval endpoint records an approval state only. It does not deploy code.
- The OAuth app's Sandbox environment and credentials are separate from Production. Do not connect real customer accounts until security review is complete.
- The app reads data only. It does not create, update, cancel, or reschedule Calendly events.

## Build

```bash
npm run build
```

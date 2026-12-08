# Deployment

## Requirements

- Node.js 22 LTS (or a compatible supported Node version) and npm.
- MongoDB Atlas or another MongoDB replica set/sharded cluster. Critical inventory workflows use transactions.
- A production frontend origin and a Node.js host reachable by that frontend.

## Local development

Install dependencies independently:

```bash
npm --prefix backend ci
npm --prefix frontend ci
```

Create `backend/.env` from `backend/.env.example` and set a valid `MONGODB_URI` and local secrets. Create `frontend/.env.local` from `frontend/.env.example` if you need to change the API URL.

Run the applications in separate terminals:

```bash
npm run dev:backend
npm run dev:frontend
```

The frontend is served at `http://localhost:5173`; the API defaults to port `5001` and its health endpoint is `http://localhost:5001/api/v1/health`.

## Environment variables

| Variable | Required / default | Purpose |
| --- | --- | --- |
| `PORT` | Defaults to `5001` | Backend HTTP port. |
| `NODE_ENV` | Defaults to `development` | Runtime environment (`development`, `test`, `production`). |
| `MONGODB_URI` | Required | MongoDB connection string. Use a replica-set-capable deployment for transaction workflows. |
| `JWT_ACCESS_SECRET` | Development default exists; set a unique production secret | Signs access tokens. |
| `JWT_REFRESH_SECRET` | Development default exists; set a different production secret | Signs refresh tokens. |
| `JWT_ACCESS_EXPIRES_IN` | Defaults to `15m` | Access-token lifetime. |
| `JWT_REFRESH_EXPIRES_IN` | Defaults to `7d` | Refresh-token lifetime. |
| `FRONTEND_URL` | Defaults to `http://localhost:5173` | Comma-separated allowed frontend origins for credentialed CORS. |
| `RESEND_API_KEY` | Required in production for password resets | Server-side Resend API key used to deliver reset links. |
| `PASSWORD_RESET_FROM_EMAIL` | Required in production for password resets | Verified sender address for reset emails. |
| `ADMIN_EMAIL` | Defaults to `admin@canteen.local` | Initial administrator email. |
| `ADMIN_PASSWORD` | Development default exists; replace for production | Initial administrator password. |
| `ADMIN_NAME` | Defaults to `System Admin` | Initial administrator display name. |
| `VITE_API_BASE_URL` | Frontend defaults to local API | API URL embedded at frontend build time. For a same-origin reverse proxy use `/api/v1`. |

Keep actual secrets in the host's secret manager or in a restricted server-side `.env`; never add them to GitHub. The bootstrap process creates/promotes the configured administrator only if no admin exists. Changing the environment password does not reset an already-existing admin while another admin is present.

Password reset emails use Resend. Verify a sender domain in Resend, then set `RESEND_API_KEY` and `PASSWORD_RESET_FROM_EMAIL` in the backend host's environment. Set `FRONTEND_URL` to the frontend origin so emailed reset links open the correct site. Both Resend variables must be set together. In development without them, the API returns a one-time reset token for manual testing; production never returns reset tokens in API responses.

## Build and run

```bash
npm run build
npm test
```

Production backend scripts are `npm --prefix backend run build` and `npm --prefix backend start`. Build the frontend with its production `VITE_API_BASE_URL` set before running `npm --prefix frontend run build`; static files are written to `frontend/dist`.

## Oracle Cloud VM / VPS deployment

1. Create an Ubuntu VM with a public IP. In Oracle VCN rules, allow TCP 80/443 publicly and restrict TCP 22 to trusted IP addresses. Apply equivalent host firewall rules.
2. Install Node.js, npm, Git, Nginx, and a process manager such as PM2. Keep the API process managed by the host rather than a terminal session.
3. Clone the GitHub repository onto the VM and install backend/frontend dependencies.
4. Configure backend production variables (`NODE_ENV`, `PORT`, Atlas `MONGODB_URI`, unique JWT secrets, administrator credentials, and exact `FRONTEND_URL`) outside the repository.
5. Add the VM public IP to the Atlas IP access list with the narrowest practical CIDR; do not expose the database to all addresses.
6. Build the backend and run `backend/dist/server.js` under PM2 or systemd.
7. Build the frontend with `VITE_API_BASE_URL=/api/v1` when using one origin. Configure Nginx to serve `frontend/dist` with SPA fallback and proxy `/api/` to `127.0.0.1:5001`.
8. Configure a domain and TLS certificate before handling real credentials. Set `FRONTEND_URL` to the final HTTPS origin and rebuild the frontend if its API base changes.
9. Verify `/api/v1/health`, login, permissions, and a transaction-based inventory workflow. Configure backups and monitoring.

Do not expose port 5001 publicly when Nginx can proxy to the loopback interface. The application currently has no GitHub Actions deployment workflow; automatic VM deployment needs a separate workflow and SSH secrets stored in GitHub Actions settings, never committed to the repository.

## Hosted services

The specification also supports static hosting such as Vercel/Cloudflare Pages for the frontend and a persistent Node.js service or VPS for the backend. Ensure the backend platform allows outbound MongoDB connections, supports long-running HTTP processes, and provides secure environment variables. Free plans may sleep or have quotas.

For Vercel deployments, set `VITE_API_BASE_URL` to the public backend API URL in Vercel environment variables before deploying. If the Vercel project root is the repository root, use the root `vercel.json`; if the project root is `frontend`, use `frontend/vercel.json` and configure the install/build commands as `npm ci` and `npm run build` with `dist` as the output directory. Both configurations route SPA paths to `index.html`.

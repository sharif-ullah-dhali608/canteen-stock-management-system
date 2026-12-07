# Security

## Current controls

- Passwords are hashed with bcrypt (12 rounds); password hashes and reset-token fields are excluded from normal user JSON.
- Access and refresh tokens are signed with separate secrets. Refresh tokens are stored as SHA-256 hashes, rotated on refresh, and revocable on logout.
- Protected API requests use Bearer access tokens. The authentication middleware verifies the token, reloads the user, and checks that the account is active.
- Account registration requires an authenticated admin and always assigns the lowest-privilege `cashier` role. Administrative user and role changes are admin-only.
- Route-level RBAC is enforced in Express, with Zod validation on sensitive write requests.
- Helmet adds HTTP security headers. CORS allows configured frontend origins and credentials.
- Authentication endpoints apply a 20-request/15-minute limiter outside tests. The `/api/v1` API also has a 1,000-request/15-minute limiter outside tests.
- JSON and URL-encoded request bodies are limited to 1 MB.
- Stock operations use transactions and conditional updates to avoid negative balances. Stock movement and audit-log models reject update/delete operations through Mongoose middleware.
- Error responses hide unexpected internal error messages in production.

## Secrets and production configuration

Never commit `.env` files, MongoDB credentials, JWT secrets, access tokens, or refresh tokens. `.gitignore` excludes `.env`. Use the hosting provider's secret store or a server-only environment file with restricted permissions.

Production must set, at minimum:

- `NODE_ENV=production`
- `MONGODB_URI` for a MongoDB replica set or supported sharded deployment
- strong, independent `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` values
- `FRONTEND_URL` to the exact production frontend origin(s)
- secure administrator bootstrap credentials

Do not use the development administrator defaults or development JWT defaults in a public deployment. Restrict Atlas network access to the application host and use a database account with only the permissions the app requires. Keep port 5001 private behind a reverse proxy; expose HTTPS (443) and only the necessary public web ports.

## Known limitations and operational requirements

- The frontend stores access and refresh tokens in `localStorage`; JavaScript executing in the origin can access them. Treat XSS prevention and a future HttpOnly-cookie design as security priorities.
- The API accepts Bearer tokens from the body-based login flow; production TLS must be provided by the hosting layer. The Express app itself does not redirect HTTP to HTTPS.
- Password-reset token generation exists, but no email delivery service is configured. In non-production mode the reset token is returned in the API response for development; production does not expose it, so a delivery mechanism must be configured before production password resets are usable.
- The app configures cookie parsing and credentialed CORS, but the current auth response uses token JSON and the frontend local-storage flow.
- Mongoose append-only hooks protect normal application queries. They do not prevent a database administrator from modifying documents directly; restrict database credentials and retain backups.
- MongoDB transactions require a replica set or supported sharded cluster. A standalone local MongoDB instance cannot run these transaction workflows.
- Regularly rotate credentials that have appeared in screenshots, chat, logs, or source-control history. Removing a secret from the current file does not erase it from prior Git history.

## Security checks before release

1. Rotate any exposed Atlas database password and revoke any exposed tokens.
2. Verify `.env` is ignored and scan the exact staged files before pushing.
3. Use HTTPS and a strict frontend-origin allowlist.
4. Change bootstrap administrator credentials and generated JWT secrets.
5. Restrict SSH ingress to trusted addresses and database network access to the app host.
6. Run backend security/RBAC tests and inspect production logs for secrets.

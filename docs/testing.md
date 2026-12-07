# Testing

## Commands

Run from the repository root:

```bash
npm test
npm run test:backend
npm run test:frontend
npm run build
npm run lint
```

The root scripts invoke the backend and frontend package scripts. Backend tests use Vitest, Supertest, and MongoDB Memory Server. The test database helper starts a one-member in-memory replica set so MongoDB transaction behavior can be exercised without connecting to the configured application database.

## Current backend coverage

`backend/tests/auth-rbac.test.ts` checks:

- Admin-only registration always assigns the cashier role and does not expose a password hash.
- Admin login, authenticated identity, refresh-token rotation, old-token rejection, and logout revocation.
- Rejection of unauthenticated requests and forbidden cashier writes.

`backend/tests/inventory-integrity.test.ts` checks:

- SKU uniqueness and fractional opening stock.
- Draft purchase does not change stock; receiving applies stock once; duplicate receiving is rejected.
- Stock-out cannot make inventory negative and records damaged movement types.
- Stock adjustments require manager/admin approval, cannot be approved by a stock manager, apply the requested balance, and reject stale requests.
- Stock movement records cannot be deleted through Mongoose.

## Current frontend coverage

Frontend test infrastructure is configured with Vitest and Testing Library. Add focused component/form tests when frontend behavior changes; do not treat a successful build as a substitute for UI behavior tests.

## Data integrity expectations

Critical inventory tests should continue to verify that:

- A stock write either updates balance, movement, and audit information together or rolls back.
- Stock cannot become negative.
- Receiving a purchase twice is impossible.
- Adjustment and count approval are state-checked and reject stale snapshots.
- Movement and audit history cannot be changed through normal model operations.

## Before release

Run tests and production builds, then manually verify authentication, role boundaries, purchase receiving, stock-in/out, adjustment approval, stock counts, report CSV output, and behavior behind the production reverse proxy. Production verification must use the production host's environment; do not run tests or seed commands against production data.

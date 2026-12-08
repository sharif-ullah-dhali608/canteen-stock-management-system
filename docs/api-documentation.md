# REST API Documentation

## Conventions

- Base path: `/api/v1`.
- Request and ordinary response bodies use JSON.
- Protected routes require `Authorization: Bearer <accessToken>`.
- Authentication endpoints return tokens in the response body. The frontend stores them in browser local storage.
- Most successful operations return `{ "success": true, "message": "...", "data": ... }`.
- Paginated lists return `{ "success": true, "data": [...], "pagination": { "page": 1, "limit": 20, "total": 0, "totalPages": 1 } }`.
- Common pagination query parameters are `page` (default `1`) and `limit` (default `20`, maximum `100`).
- Errors return `{ "success": false, "message": "...", "error": { "code": "...", "details": ... } }`.
- Create operations generally return HTTP `201`; validation errors are `400`, unauthenticated requests `401`, disallowed roles `403`, missing records `404`, and duplicate values or state conflicts `409`.

## Health and authentication

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | Public | API health and timestamp. |
| POST | `/auth/register` | Admin | Create a cashier account; role cannot be selected in the request. |
| POST | `/auth/login` | Public, rate-limited | Authenticate and issue access/refresh tokens. |
| POST | `/auth/refresh` | Public | Rotate a refresh token and issue new tokens. |
| POST | `/auth/logout` | Public | Revoke the supplied refresh token. |
| POST | `/auth/forgot-password` | Public, rate-limited | Generate a password-reset token without revealing whether the email exists. |
| POST | `/auth/reset-password` | Public | Set a new password with a valid reset token. |
| GET | `/auth/me` | Authenticated | Return the current user. |

Example login:

```json
{
  "email": "user@example.com",
  "password": "your-password"
}
```

## Users, roles, and dashboard

| Method | Path | Access |
| --- | --- | --- |
| GET | `/users` | Admin |
| POST | `/users` | Admin |
| GET | `/users/:id` | Admin |
| PATCH | `/users/:id` | Admin |
| PATCH | `/users/:id/status` | Admin |
| PATCH | `/users/:id/role` | Admin |
| GET | `/roles` | Authenticated |
| GET | `/dashboard/summary` | Authenticated |
| GET | `/dashboard/low-stock` | Authenticated |
| GET | `/dashboard/recent-movements` | Authenticated |
| GET | `/dashboard/recent-purchases` | Authenticated |
| GET | `/dashboard/pending-approvals` | Authenticated |

## Catalog and suppliers

All catalog read routes below require authentication. Catalog write operations are admin-only unless noted.

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| GET | `/products` | Authenticated | Supports `page`, `limit`, `status`, `categoryId`, `unitId`, `search`. |
| POST | `/products` | Admin | Product fields include SKU, name, category/unit IDs, price, thresholds, optional `openingStock`. |
| GET | `/products/:id` | Authenticated | Product details and current stock. |
| PATCH | `/products/:id` | Admin | Update product fields. |
| DELETE | `/products/:id` | Admin | Archives/deactivates the product; does not remove its history. |
| GET | `/products/:id/stock` | Authenticated | Current balance for the product. |
| GET | `/products/:id/movements` | Authenticated | Product movement history. |
| GET | `/categories` | Authenticated | Supports `page`, `limit`, `status`, `search`. |
| POST | `/categories` | Admin | Create a category. |
| GET | `/categories/:id` | Authenticated | Category details. |
| PATCH | `/categories/:id` | Admin | Update a category. |
| DELETE | `/categories/:id` | Admin | Archives only if no non-archived products use it. |
| GET | `/units` | Authenticated | Supports `page`, `limit`, `status`. |
| POST | `/units` | Admin | Create a unit. |
| PATCH | `/units/:id` | Admin | Update a unit. |
| DELETE | `/units/:id` | Admin | Archives only if no non-archived products use it. |
| GET | `/suppliers` | Admin, manager | Supports `page`, `limit`, `status`, `search`. |
| POST | `/suppliers` | Admin, manager | Create a supplier. |
| GET | `/suppliers/:id` | Admin, manager | Supplier details. |
| PATCH | `/suppliers/:id` | Admin, manager | Update supplier details. |
| DELETE | `/suppliers/:id` | Admin, manager | Deactivates the supplier. |
| GET | `/suppliers/:id/purchases` | Admin, manager | Paginated supplier purchase history. |

## Expenses

Expense routes require admin or manager access. Expenses are retained as records; archiving a category does not remove existing expense history.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/expenses/categories` | Paginated categories; supports `status` and `search`. |
| POST | `/expenses/categories` | Create an expense category. |
| PATCH | `/expenses/categories/:id` | Update category details or reactivate/archive it. |
| DELETE | `/expenses/categories/:id` | Archive a category. |
| GET | `/expenses` | Paginated expense list; supports `categoryId` and title/reference `search`. |
| POST | `/expenses` | Record an expense with title, active category, positive amount, optional reference number, and note. |
| GET | `/expenses/monthly-report` | Monthly totals and record counts for `year` (defaults to the current UTC year). |

If a reference number is omitted, the API generates one. Expense amounts are rounded to two decimal places. Monthly reports group records by their creation date.

## Daily cash balances

Daily balance routes require admin or manager access. Each date (`YYYY-MM-DD`) can have one record.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/daily-balances` | Paginated daily balance ledger sorted by date descending; supports `status`, `date`, and `search`. |
| POST | `/daily-balances` | Record a day's `openingBalance`, `totalSell`, optional `notes`/`status`; `closingBalance` is calculated server-side as `openingBalance + totalSell`. |
| GET | `/daily-balances/:id` | Fetch a single daily balance record. |
| PATCH | `/daily-balances/:id` | Update `openingBalance`, `totalSell`, `notes`, or `status` and recalculate `closingBalance`. |

## Purchases

All purchase routes require admin or manager access.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/purchases` | Paginated list; supports status, supplier, and purchase-number search. |
| POST | `/purchases` | Create a draft purchase. |
| GET | `/purchases/:id` | Fetch purchase details. |
| PATCH | `/purchases/:id` | Edit a draft purchase only. |
| POST | `/purchases/:id/submit` | Submit a draft purchase. |
| POST | `/purchases/:id/receive` | Receive a submitted or approved purchase; updates balances, movements, and audit data transactionally. |
| POST | `/purchases/:id/cancel` | Cancel a draft/submitted/approved purchase. |

There is no purchase-approval route in the current implementation.

## Stock

All stock reads require authentication. Stock-in/out require admin or stock-manager access.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/stock` | Paginated stock list; supports `categoryId`, `search`. |
| GET | `/stock/:productId` | Current balance for a product. |
| GET | `/stock/movements` | Paginated movement list; supports `productId`, `movementType`, `createdBy`, `startDate`, `endDate`. |
| GET | `/stock/low-stock` | Low-stock products. |
| GET | `/stock/out-of-stock` | Out-of-stock products. |
| POST | `/stock/in` | Record a positive stock-in quantity. |
| POST | `/stock/out` | Record a positive stock-out quantity; fails if stock is insufficient. |

Example stock-in body:

```json
{
  "productId": "24-character-object-id",
  "quantity": 5.5,
  "reason": "Restock",
  "reference": "delivery-note-123",
  "notes": "Optional",
  "idempotencyKey": "unique-operation-key"
}
```

Stock-out accepts the same core fields and optional `movementType` (`stock_out`, `damaged_out`, or `expired_out`) and `imageUrl`. Quantities must be greater than zero.

## Adjustments and physical counts

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/adjustments` | Admin, manager, stock manager | Paginated list; supports status and product filters. |
| POST | `/adjustments` | Admin, stock manager | Submit a requested quantity and reason. |
| GET | `/adjustments/:id` | Admin, manager, stock manager | Fetch a request. |
| POST | `/adjustments/:id/approve` | Admin, manager | Approve; verifies the recorded balance is still current. |
| POST | `/adjustments/:id/reject` | Admin, manager | Reject with optional review notes. |
| GET | `/stock-counts` | Admin, manager, stock manager | Paginated list; supports status filter. |
| POST | `/stock-counts` | Admin, stock manager | Create a draft count; optional `notes` and `productIds`. |
| GET | `/stock-counts/:id` | Admin, manager, stock manager | Fetch count and items. |
| POST | `/stock-counts/:id/items` | Admin, stock manager | Save physical quantities for a draft. |
| POST | `/stock-counts/:id/submit` | Admin, stock manager | Submit a non-empty count. |
| POST | `/stock-counts/:id/approve` | Admin, manager | Apply corrections after stale-balance checks. |
| POST | `/stock-counts/:id/reject` | Admin, manager | Reject a submitted count. |

Review request body:

```json
{ "reviewNotes": "Count verified" }
```

## Reports and audit logs

Reports require admin or manager access. Report filters may include `startDate`, `endDate`, and the resource-specific IDs/status. `format=csv` requests CSV where supported; otherwise reports return JSON. Movement/purchase/adjustment report queries are capped at 1,000 records.

| Method | Path |
| --- | --- |
| GET | `/reports/current-stock` |
| GET | `/reports/inventory-valuation` |
| GET | `/reports/stock-in` |
| GET | `/reports/stock-out` |
| GET | `/reports/damaged-stock` |
| GET | `/reports/expired-stock` |
| GET | `/reports/movements` |
| GET | `/reports/purchases` |
| GET | `/reports/adjustments` |

Audit-log routes are admin-only:

| Method | Path | Filters |
| --- | --- | --- |
| GET | `/audit-logs` | `page`, `limit`, `userId`, `action`, `entityType`. |
| GET | `/audit-logs/:id` | Fetch one log entry. |

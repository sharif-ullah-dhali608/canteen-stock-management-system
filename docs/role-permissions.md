# Roles and Permissions

The backend uses four fixed roles: `admin`, `manager`, `stock_manager`, and `cashier`. The API authenticates protected requests with a Bearer access token, reloads the user record, and rejects inactive users. `requireRoles(...)` enforces server-side role restrictions; frontend route guards are for navigation and are not a security boundary.

## Effective API access

| Capability / route group | Admin | Manager | Stock manager | Cashier |
| --- | --- | --- | --- | --- |
| Public login/register/refresh/logout/password-reset endpoints | Public | Public | Public | Public |
| Read current user and roles catalog | Yes | Yes | Yes | Yes |
| Dashboard endpoints | Yes | Yes | Yes | Yes |
| Read products and product stock/movements | Yes | Yes | Yes | Yes |
| Create/update/archive products | Yes | No | No | No |
| Read categories and units | Yes | Yes | Yes | Yes |
| Create/update/archive categories and units | Yes | No | No | No |
| Supplier management and supplier purchase history | Yes | Yes | No | No |
| Purchase create/edit/submit/receive/cancel/list | Yes | Yes | No | No |
| Read stock lists and movement history | Yes | Yes | Yes | Yes |
| Manual stock-in and stock-out | Yes | No | Yes | No |
| Read/create adjustment requests | Yes | Yes | Yes | No |
| Approve/reject adjustments | Yes | Yes | No | No |
| Read/create/edit/submit stock counts | Yes | No for creation/edit; can read | Yes | No |
| Approve/reject stock counts | Yes | Yes | No | No |
| Reports | Yes | Yes | No | No |
| Expenses and daily cash balances | Yes | Yes | No | No |
| User administration | Yes | No | No | No |
| Audit-log access | Yes | No | No | No |

## Important implementation detail

The authorization matrix above describes the current Express routes, not only the UI. Dashboard, product, category/unit reads, and stock reads use authentication without role-specific middleware, so a cashier can call those protected routes directly. The frontend may show fewer navigation options, but it does not replace backend authorization.

The `/roles` response is a descriptive role catalog. The actual enforcement is defined by each route's `requireRoles(...)` middleware and should be treated as authoritative.

## Account creation and review rules

- Admin-only `/auth/register` ignores any submitted role and creates a `cashier`.
- Only an admin can create users through `/users` and change user roles/status.
- Admin and manager can approve or reject adjustments and physical stock counts.
- A requester cannot approve their own adjustment or stock-count session.
- Stock adjustments are not applied until approved; approval rejects stale stock values.
- A cashier has no write access to stock, products, suppliers, purchases, approvals, reports, users, or audit logs.

When adding a new role or capability, update backend route guards, user-facing route guards/navigation, this matrix, and the RBAC tests together.

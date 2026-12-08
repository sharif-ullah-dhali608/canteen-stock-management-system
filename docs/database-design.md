# Database Design

MongoDB collections are managed through Mongoose. ObjectId references connect related documents; MongoDB does not enforce relational foreign keys, so services validate important references before writes.

## Collections

| Collection | Main data | References and constraints |
| --- | --- | --- |
| `users` | `fullName`, `email`, `passwordHash`, `role`, `status`, password-reset token hash/expiry, timestamps | Email is unique and normalized to lowercase. Password and reset-token fields are excluded from normal queries/JSON. Roles are `admin`, `manager`, `stock_manager`, and `cashier`. |
| `refreshTokens` | `userId`, `tokenHash`, `expiresAt`, `revokedAt`, `createdAt` | References `users`; token hash is unique. Raw refresh tokens are not stored. |
| `categories` | `name`, `description`, `status`, timestamps | Name is unique. Status is `active` or `archived`. |
| `units` | `name`, `symbol`, `status`, timestamps | Name and symbol are unique. Status is `active` or `archived`. |
| `products` | `sku`, `name`, `description`, `categoryId`, `unitId`, `purchasePrice`, `minimumStock`, `reorderQuantity`, `imageUrl`, `status`, timestamps | SKU is unique and uppercased. Category and unit are ObjectId references. Status is `active`, `inactive`, or `archived`. |
| `suppliers` | `name`, contact person, phone, email, address, notes, status, timestamps | Supplier records are deactivated rather than physically deleted by the API. |
| `purchases` | purchase number, supplier, status, item snapshots, totals, notes, lifecycle actors/timestamps | Purchase number is unique. Items reference products. Status is `draft`, `submitted`, `approved`, `received`, or `cancelled`. |
| `stockBalances` | `productId`, `quantity`, `updatedAt` | One unique balance per product. Quantity uses BSON Decimal128. |
| `stockMovements` | product, movement type, quantity, reference, reason, notes, optional image/idempotency key, actor, creation time | Product and actor reference other collections. Optional idempotency key is unique when present. Updates and deletes are rejected by model middleware. |
| `stockAdjustments` | product, current/requested quantity, difference, reason, status, requester/reviewer and review details, timestamps | Quantities use Decimal128. Status is `pending`, `approved`, or `rejected`. |
| `stockCounts` | count number, status, notes, creator/reviewer, submit/review details, timestamps | Count number is unique. Status is `draft`, `submitted`, `approved`, or `rejected`. |
| `stockCountItems` | count session, product, system/physical quantity, difference, notes | Quantities use Decimal128. `(stockCountId, productId)` is unique. |
| `expenseCategories` | `name`, `description`, `status`, timestamps | Name is unique. Status is `active` or `archived`. |
| `expenses` | `title`, `categoryId`, `amount`, `referenceNo`, `note`, `createdBy`, timestamps | References `expenseCategories` and `users`. Amount is rounded to 2 decimal places. |
| `dailyBalances` | `date`, `openingBalance`, `totalSell`, `closingBalance`, `notes`, `status`, `recordedBy`, timestamps | `date` (`YYYY-MM-DD`) is unique. References `users`. Status is `open` or `closed`. |
| `auditLogs` | actor, action, entity type/ID, old/new data, request reference, creation time | Append-only through model middleware. No update/delete API is exposed. |

## Relationships

```text
Category 1 ── * Product * ── 1 Unit
Product  1 ── 1 StockBalance
Product  1 ── * StockMovement
Supplier 1 ── * Purchase * ── * Product (embedded purchase items)
Product  1 ── * StockAdjustment
StockCount 1 ── * StockCountItem * ── 1 Product
User 1 ── * RefreshToken
User 1 ── * Purchase / StockMovement / Adjustment / StockCount / AuditLog
```

## Quantity and ledger rules

- Balances, movement quantities, adjustment quantities, and stock-count quantities use Decimal128 to preserve fractional units.
- Purchase item quantity also uses Decimal128; purchase prices and totals are monetary numbers rounded by backend helpers.
- API serialization converts Decimal128 quantities into JSON numbers.
- Movement `quantity` is a positive magnitude. Movement types determine direction:
  - Increases: `opening_stock`, `purchase_in`, `stock_in`, `adjustment_in`.
  - Decreases: `stock_out`, `damaged_out`, `expired_out`, `adjustment_out`.
- Stock-out and negative correction updates use conditional balance updates to prevent the balance from going below zero.
- Stock balance, ledger, and audit writes for critical inventory operations are performed in MongoDB transactions.

## Indexes

The models define unique indexes for user email, category name, unit name/symbol, product SKU, purchase number, stock balance product, refresh token hash, and optional movement idempotency key. Additional query indexes cover product category/status/text search, supplier name/status, purchase creation/supplier dates, stock movement product/date, and status/date lookups for adjustments and stock counts.

## Bootstrap data

At server startup, `bootstrapDatabase()` ensures an administrator exists and inserts the default units only if the units collection is empty. The standalone seed command additionally inserts sample categories, product/initial stock, and a supplier when absent. It is intended for setup/demo use, not as a production migration system.

## Transactions

Transactions are used for product creation with opening stock, manual stock-in/out, purchase receiving, adjustment approval, and stock-count approval. Transaction support requires a replica set or supported sharded cluster; configure Atlas or a local replica set before running these workflows.

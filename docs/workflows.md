# Inventory Workflows

All workflow actions are performed by the backend API. The frontend does not write to MongoDB directly.

## Product creation and opening stock

1. An admin creates a product with SKU, category, a default unit, optional additional stock units, price, thresholds, and opening quantities. Opening quantities can be entered for the default unit and each enabled additional unit. When editing an existing product, entered additional-unit quantities are added to its balance; they do not overwrite it.
2. Each product has a default balance plus independent balances for its configured additional units (for example, Fish can show `5 kg / 30 pcs`). Balances do not convert into one another: receiving or using pieces changes only the `pcs` balance; the `kg` balance changes only when a `kg` movement is recorded. Minimum-stock alerts and stock value use the default unit and its configured price.
3. The service validates the category/unit and unique SKU.
4. Product, initial balance, optional `opening_stock` movement, and audit record are written in one transaction.
5. A zero opening quantity creates a zero balance but no movement.

## Purchase lifecycle

Current supported path:

```text
draft -> submitted -> received
   \          \
    \-----------> cancelled
```

1. An admin or manager creates a draft purchase with a supplier and one or more product items.
2. Each item's unit must be enabled for that product. Its quantity and unit price use the selected unit. The service calculates item subtotals and purchase totals. Draft creation does not change stock.
3. The purchase can be edited only while it is a draft.
4. A draft can be submitted. The current API has no purchase-approval endpoint, although the model permits an `approved` status.
5. A submitted (or already-approved) purchase is received in a transaction. The service conditionally changes its status, increments each product balance, creates one `purchase_in` movement per item, and writes an audit record.
6. A second receive attempt is rejected; the purchase status transition prevents duplicate receiving.
7. Draft, submitted, and approved purchases can be cancelled; a received purchase cannot be cancelled by this route.

## Expense recording

1. An admin or manager creates an expense category, such as rent or utilities.
2. The user records an expense with its title, active category, amount, reference number, and optional note. The system can generate the reference number automatically.
3. Expense records are retained for history. Categories can be archived and reactivated without changing past expenses.
4. The monthwise report groups expense amounts and record counts by creation month for the selected year.

## Daily cash balance

1. An admin or manager records a day's `date` (`YYYY-MM-DD`), `openingBalance`, `totalSell`, and optional `notes` on `/cash-balance`.
2. The backend validates one record per date, calculates `closingBalance = openingBalance + totalSell` (rounded to 2 decimal places), stores the record in `dailyBalances`, and writes an audit log.
3. After saving, the UI pre-fills the next `openingBalance` with the saved `closingBalance` for faster daily entry.

## Manual stock-in

1. Admin or stock manager submits product, one of its enabled units, positive quantity, reason, and optional reference/notes/idempotency key. A cut/processed output can be recorded in `pcs` without changing the product's `kg` balance.
2. The service validates the product, enabled unit, and quantity.
3. In a transaction it increments the balance, creates an immutable movement (`opening_stock` for the exact reason `Opening stock`, otherwise `stock_in`), and records an audit event.
4. A repeated idempotency key reuses the recorded movement rather than applying the increment again.

## Manual stock-out

1. Admin or stock manager submits product, one of its enabled units, positive quantity, reason, and optional movement type, reference, notes, image URL, and idempotency key. Only the selected unit balance is decreased.
2. A conditional update only decrements the balance if enough stock exists; otherwise the operation fails with `INSUFFICIENT_STOCK`.
3. The transaction creates a `stock_out`, `damaged_out`, or `expired_out` movement and an audit record.
4. A repeated idempotency key does not apply the decrement a second time.

## Stock adjustment

```text
request -> pending -> approved
                   \-> rejected
```

1. Admin or stock manager submits a desired quantity and reason.
2. The service records the current quantity, requested quantity, and difference. The request does not change stock.
3. Admin or manager reviews it. A requester cannot approve their own request.
4. Approval runs transactionally: claim the pending request, verify stock has not changed since submission, apply the difference without making stock negative, create a corresponding adjustment movement, and write an audit event.
5. A stale request or insufficient balance is rejected with a conflict; it must be resubmitted against the new balance.
6. Rejection records reviewer, time, and optional review notes without changing stock.

## Physical stock count

```text
draft -> submitted -> approved
                    \-> rejected
```

1. Admin or stock manager creates a draft count, optionally with product IDs. Current system balances are captured for those products.
2. The stock manager records physical quantities. Items can be added/updated only while the count is a draft.
3. A non-empty count is submitted; no stock is changed at this stage.
4. Admin or manager approves or rejects. A creator cannot approve their own count.
5. Approval transactionally checks that each current balance still matches the recorded system quantity, applies the discrepancies, creates adjustment-in/out movements, and writes an audit event.
6. If any product has changed since the count was recorded, the transaction fails rather than silently overwriting newer stock.

## Audit and reporting

Important service operations append audit records with the actor, action, entity, optional old/new values, and request reference. Stock movements form a separate immutable ledger. Dashboard and report endpoints read balances and movements; reports can return JSON or CSV where supported.

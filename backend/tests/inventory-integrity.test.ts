import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { bootstrapDatabase } from '../src/database/bootstrap';
import { StockMovementModel } from '../src/modules/stock/stockMovement.model';
import { UnitModel } from '../src/modules/units/unit.model';
import { clearTestDatabase, setupTestDatabase, teardownTestDatabase } from './helpers/testDb';

const app = createApp();

describe('Inventory & Transaction Integrity', () => {
  let adminToken: string;
  let managerToken: string;
  let stockManagerToken: string;
  let categoryId: string;
  let unitId: string;
  let supplierId: string;

  beforeAll(async () => {
    await setupTestDatabase();
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  beforeEach(async () => {
    await clearTestDatabase();
    await bootstrapDatabase();

    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: env.ADMIN_EMAIL,
      password: env.ADMIN_PASSWORD,
    });
    adminToken = adminLogin.body.data.accessToken;

    await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fullName: 'Manager User',
        email: 'manager@test.com',
        password: 'Password123!',
        role: 'manager',
      });
    const mgrLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'manager@test.com',
      password: 'Password123!',
    });
    managerToken = mgrLogin.body.data.accessToken;

    await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fullName: 'Stock Manager User',
        email: 'stock@test.com',
        password: 'Password123!',
        role: 'stock_manager',
      });
    const smLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'stock@test.com',
      password: 'Password123!',
    });
    stockManagerToken = smLogin.body.data.accessToken;

    const catRes = await request(app)
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Grocery' });
    categoryId = catRes.body.data._id;

    const unit = await UnitModel.findOne({ symbol: 'kg' }).lean();
    unitId = unit!._id.toString();

    const supRes = await request(app)
      .post('/api/v1/suppliers')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ name: 'ABC Suppliers', phone: '01700000000' });
    supplierId = supRes.body.data._id;
  });

  it('enforces unique SKU, atomic purchase receiving, and prevents duplicate receive', async () => {
    const pieceUnit = await UnitModel.findOne({ symbol: 'pcs' }).lean();
    expect(pieceUnit).toBeTruthy();
    const prodRes = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: 'PRD-001',
        name: 'Fish',
        categoryId,
        unitId,
        additionalUnitIds: [pieceUnit!._id.toString()],
        purchasePrice: 65,
        minimumStock: 10,
        reorderQuantity: 25,
        openingStock: 5.5,
      });
    expect(prodRes.status).toBe(201);
    expect(prodRes.body.data.currentStock).toBe(5.5);
    const productId = prodRes.body.data._id;

    const dupSkuRes = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: 'PRD-001',
        name: 'Other Rice',
        categoryId,
        unitId,
        purchasePrice: 50,
      });
    expect(dupSkuRes.status).toBe(409);

    // Create draft purchase: must NOT increase stock
    const poRes = await request(app)
      .post('/api/v1/purchases')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        supplierId,
        items: [{ productId, quantity: 10.25, unitPrice: 65 }],
      });
    expect(poRes.status).toBe(201);
    expect(typeof poRes.body.data.items[0].quantity).toBe('number');
    const poId = poRes.body.data._id;

    let stockRes = await request(app)
      .get(`/api/v1/stock/${productId}`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(stockRes.body.data.currentStock).toBe(5.5);

    // Submit and receive purchase
    await request(app)
      .post(`/api/v1/purchases/${poId}/submit`)
      .set('Authorization', `Bearer ${managerToken}`);

    const receiveRes = await request(app)
      .post(`/api/v1/purchases/${poId}/receive`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(receiveRes.status).toBe(200);
    expect(receiveRes.body.data.status).toBe('received');

    stockRes = await request(app)
      .get(`/api/v1/stock/${productId}`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(stockRes.body.data.currentStock).toBe(15.75);
    expect(stockRes.body.data.balances).toEqual(
      expect.arrayContaining([expect.objectContaining({ quantity: 0 })]),
    );

    // Duplicate receive must fail
    const dupReceiveRes = await request(app)
      .post(`/api/v1/purchases/${poId}/receive`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(dupReceiveRes.status).toBe(409);
  });

  it('prevents negative stock on stock-out and enforces adjustment approval workflow', async () => {
    const prodRes = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: 'PRD-002',
        name: 'Sugar',
        categoryId,
        unitId,
        purchasePrice: 80,
        openingStock: 10,
      });
    const productId = prodRes.body.data._id;

    // Attempt stock-out > available
    const overOutRes = await request(app)
      .post('/api/v1/stock/out')
      .set('Authorization', `Bearer ${stockManagerToken}`)
      .send({ productId, quantity: 15, reason: 'Internal consumption' });
    expect(overOutRes.status).toBe(400);
    expect(overOutRes.body.error.code).toBe('INSUFFICIENT_STOCK');

    // Valid stock-out (damaged)
    const validOutRes = await request(app)
      .post('/api/v1/stock/out')
      .set('Authorization', `Bearer ${stockManagerToken}`)
      .send({ productId, quantity: 2.5, reason: 'Damaged stock' });
    expect(validOutRes.status).toBe(201);
    expect(validOutRes.body.data.balance).toBe(7.5);
    expect(validOutRes.body.data.movement.movementType).toBe('damaged_out');

    // Submit adjustment request
    const adjRes = await request(app)
      .post('/api/v1/adjustments')
      .set('Authorization', `Bearer ${stockManagerToken}`)
      .send({ productId, requestedQuantity: 6, reason: 'Physical mismatch' });
    expect(adjRes.status).toBe(201);
    const adjId = adjRes.body.data._id;

    // Stock Manager cannot approve
    const smApproveRes = await request(app)
      .post(`/api/v1/adjustments/${adjId}/approve`)
      .set('Authorization', `Bearer ${stockManagerToken}`)
      .send({});
    expect(smApproveRes.status).toBe(403);

    // Manager approves -> stock becomes 6
    const mgrApproveRes = await request(app)
      .post(`/api/v1/adjustments/${adjId}/approve`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ reviewNotes: 'Verified' });
    expect(mgrApproveRes.status).toBe(200);
    expect(mgrApproveRes.body.data.status).toBe('approved');

    const stockRes = await request(app)
      .get(`/api/v1/stock/${productId}`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(stockRes.body.data.currentStock).toBe(6);

    // Stock movements are immutable
    await expect(StockMovementModel.deleteMany({})).rejects.toThrow();
  });

  it('keeps independent balances per unit for one product', async () => {
    const pieceUnit = await UnitModel.findOne({ symbol: 'pcs' }).lean();
    expect(pieceUnit).toBeTruthy();
    const fishRes = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: 'FISH-001',
        name: 'Fish',
        categoryId,
        unitId,
        additionalUnitIds: [pieceUnit!._id.toString()],
        additionalOpeningStock: [{ unitId: pieceUnit!._id.toString(), quantity: 10 }],
        purchasePrice: 100,
        openingStock: 5,
      });
    const fishId = fishRes.body.data._id;

    const initialStockRes = await request(app)
      .get('/api/v1/stock')
      .query({ search: 'Fish' })
      .set('Authorization', `Bearer ${managerToken}`);
    expect(initialStockRes.body.data[0].balances).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ quantity: 5 }),
        expect.objectContaining({ quantity: 10 }),
      ]),
    );

    const preparedRes = await request(app)
      .post('/api/v1/stock/in')
      .set('Authorization', `Bearer ${stockManagerToken}`)
      .send({
        productId: fishId,
        unitId: pieceUnit!._id.toString(),
        quantity: 20,
        reason: 'Prepared / cut product',
      });
    expect(preparedRes.status).toBe(201);
    expect(preparedRes.body.data.balance).toBe(30);

    const usePiecesRes = await request(app)
      .post('/api/v1/stock/out')
      .set('Authorization', `Bearer ${stockManagerToken}`)
      .send({
        productId: fishId,
        unitId: pieceUnit!._id.toString(),
        quantity: 10,
        reason: 'Internal consumption',
      });
    expect(usePiecesRes.status).toBe(201);
    expect(usePiecesRes.body.data.balance).toBe(20);

    const stockRes = await request(app)
      .get(`/api/v1/stock/${fishId}`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(stockRes.body.data.balances).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ quantity: 5 }),
        expect.objectContaining({ quantity: 20 }),
      ]),
    );
    expect(
      stockRes.body.data.balances.map((balance: { unit: { symbol: string } }) => balance.unit.symbol),
    ).toEqual(expect.arrayContaining(['kg', 'pcs']));
  });

  it('rejects units that are not enabled for a product', async () => {
    const pieceUnit = await UnitModel.findOne({ symbol: 'pcs' }).lean();
    expect(pieceUnit).toBeTruthy();
    const riceRes = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: 'RICE-KG-ONLY',
        name: 'Rice',
        categoryId,
        unitId,
        purchasePrice: 65,
        openingStock: 50,
      });
    const stockInRes = await request(app)
      .post('/api/v1/stock/in')
      .set('Authorization', `Bearer ${stockManagerToken}`)
      .send({
        productId: riceRes.body.data._id,
        unitId: pieceUnit!._id.toString(),
        quantity: 1,
        reason: 'Other authorized addition',
      });
    expect(stockInRes.status).toBe(400);
    expect(stockInRes.body.error.code).toBe('UNIT_NOT_ALLOWED');
  });

  it('rejects stale adjustment requests after newer stock movements', async () => {
    const prodRes = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: 'PRD-003',
        name: 'Tea',
        categoryId,
        unitId,
        purchasePrice: 35,
        openingStock: 10,
      });
    const productId = prodRes.body.data._id;

    const adjRes = await request(app)
      .post('/api/v1/adjustments')
      .set('Authorization', `Bearer ${stockManagerToken}`)
      .send({ productId, requestedQuantity: 8, reason: 'Physical mismatch' });
    expect(adjRes.status).toBe(201);

    await request(app)
      .post('/api/v1/stock/in')
      .set('Authorization', `Bearer ${stockManagerToken}`)
      .send({ productId, quantity: 2, reason: 'Opening stock' });

    const approveRes = await request(app)
      .post(`/api/v1/adjustments/${adjRes.body.data._id}/approve`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({});

    expect(approveRes.status).toBe(409);
    expect(approveRes.body.error.code).toBe('STALE_ADJUSTMENT_REQUEST');

    const stockRes = await request(app)
      .get(`/api/v1/stock/${productId}`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(stockRes.body.data.currentStock).toBe(12);
  });
});

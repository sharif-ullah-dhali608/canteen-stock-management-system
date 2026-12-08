import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { bootstrapDatabase } from '../src/database/bootstrap';
import { clearTestDatabase, setupTestDatabase, teardownTestDatabase } from './helpers/testDb';

const app = createApp();

describe('Expenses', () => {
  let adminToken: string;
  let managerToken: string;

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
        fullName: 'Expense Manager',
        email: 'expense-manager@test.com',
        password: 'Password123!',
        role: 'manager',
      });
    const managerLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'expense-manager@test.com',
      password: 'Password123!',
    });
    managerToken = managerLogin.body.data.accessToken;
  });

  it('records expenses, rejects duplicate references, and aggregates the selected year by month', async () => {
    const categoryRes = await request(app)
      .post('/api/v1/expenses/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Rent', description: 'Building rent' });
    expect(categoryRes.status).toBe(201);
    const categoryId = categoryRes.body.data._id;

    const firstExpense = await request(app)
      .post('/api/v1/expenses')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        title: 'Office Rent',
        categoryId,
        amount: 120.5,
      });
    expect(firstExpense.status).toBe(201);
    expect(firstExpense.body.data.amount).toBe(120.5);
    expect(firstExpense.body.data.categoryId.name).toBe('Rent');
    expect(firstExpense.body.data.referenceNo).toMatch(/^EXP-\d+-[A-F0-9]{6}$/);

    const secondExpense = await request(app)
      .post('/api/v1/expenses')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        title: 'Kitchen Rent',
        categoryId,
        amount: 80,
        referenceNo: 'EXP-TEST-002',
      });
    expect(secondExpense.status).toBe(201);

    const duplicateReference = await request(app)
      .post('/api/v1/expenses')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        title: 'Duplicate',
        categoryId,
        amount: 10,
        referenceNo: 'EXP-TEST-002',
      });
    expect(duplicateReference.status).toBe(409);

    const listRes = await request(app)
      .get('/api/v1/expenses')
      .set('Authorization', `Bearer ${managerToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(2);

    const year = new Date().getUTCFullYear();
    const reportRes = await request(app)
      .get('/api/v1/expenses/monthly-report')
      .query({ year })
      .set('Authorization', `Bearer ${managerToken}`);
    expect(reportRes.status).toBe(200);
    expect(reportRes.body.data.totalCount).toBe(2);
    expect(reportRes.body.data.totalAmount).toBe(200.5);
    expect(reportRes.body.data.months[new Date().getUTCMonth()]).toEqual({
      month: new Date().getUTCMonth() + 1,
      amount: 200.5,
      count: 2,
    });
  });

  it('does not allow recording against an archived category or access from a cashier', async () => {
    const blankCategory = await request(app)
      .post('/api/v1/expenses/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: '   ' });
    expect(blankCategory.status).toBe(400);

    const categoryRes = await request(app)
      .post('/api/v1/expenses/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Utilities' });
    const categoryId = categoryRes.body.data._id;

    const archived = await request(app)
      .delete(`/api/v1/expenses/categories/${categoryId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(archived.status).toBe(200);

    const expenseRes = await request(app)
      .post('/api/v1/expenses')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ title: 'Electricity', categoryId, amount: 300 });
    expect(expenseRes.status).toBe(400);
    expect(expenseRes.body.error.code).toBe('INVALID_EXPENSE_CATEGORY');

    const registration = await request(app)
      .post('/api/v1/auth/register')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fullName: 'Expense Cashier',
        email: 'expense-cashier@test.com',
        password: 'Password123!',
      });
    expect(registration.status).toBe(201);

    const cashierLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'expense-cashier@test.com',
      password: 'Password123!',
    });
    const cashierRes = await request(app)
      .get('/api/v1/expenses')
      .set('Authorization', `Bearer ${cashierLogin.body.data.accessToken}`);
    expect(cashierRes.status).toBe(403);
  });
});

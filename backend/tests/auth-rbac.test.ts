import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { bootstrapDatabase } from '../src/database/bootstrap';
import { clearTestDatabase, setupTestDatabase, teardownTestDatabase } from './helpers/testDb';

const app = createApp();

describe('Authentication & RBAC Security', () => {
  beforeAll(async () => {
    await setupTestDatabase();
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  beforeEach(async () => {
    await clearTestDatabase();
    await bootstrapDatabase();
  });

  it('restricts registration to admins and always assigns cashier', async () => {
    const registration = {
      fullName: 'Test User',
      email: 'cashier@test.com',
      password: 'Password123!',
      role: 'admin',
    };

    const publicRes = await request(app)
      .post('/api/v1/auth/register')
      .send(registration);
    expect(publicRes.status).toBe(401);

    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: env.ADMIN_EMAIL,
      password: env.ADMIN_PASSWORD,
    });
    const res = await request(app)
      .post('/api/v1/auth/register')
      .set('Authorization', `Bearer ${adminLogin.body.data.accessToken}`)
      .send(registration);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.role).toBe('cashier');
    expect(res.body.data.passwordHash).toBeUndefined();
  });

  it('logs in admin, rotates refresh token, and revokes on logout', async () => {
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: env.ADMIN_EMAIL,
      password: env.ADMIN_PASSWORD,
    });

    expect(loginRes.status).toBe(200);
    const { accessToken, refreshToken } = loginRes.body.data;
    expect(accessToken).toBeTruthy();
    expect(refreshToken).toBeTruthy();

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.role).toBe('admin');

    const refreshRes = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.refreshToken).not.toBe(refreshToken);

    // Reusing old rotated refresh token must fail
    const reuseRes = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });
    expect(reuseRes.status).toBe(401);

    // Logout revokes the new refresh token
    const newRefresh = refreshRes.body.data.refreshToken;
    await request(app).post('/api/v1/auth/logout').send({ refreshToken: newRefresh });
    const afterLogoutRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: newRefresh });
    expect(afterLogoutRes.status).toBe(401);
  });

  it('allows an authenticated user to set and remove their profile image', async () => {
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: env.ADMIN_EMAIL,
      password: env.ADMIN_PASSWORD,
    });
    const token = loginRes.body.data.accessToken;
    const profileImage = 'data:image/webp;base64,AAAA';

    const updateRes = await request(app)
      .patch('/api/v1/auth/profile-image')
      .set('Authorization', `Bearer ${token}`)
      .send({ profileImage });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.profileImage).toBe(profileImage);

    const removeRes = await request(app)
      .patch('/api/v1/auth/profile-image')
      .set('Authorization', `Bearer ${token}`)
      .send({ profileImage: '' });
    expect(removeRes.status).toBe(200);
    expect(removeRes.body.data.profileImage).toBe('');
  });

  it('resets a password with the development token and accepts the new password', async () => {
    const requestResetRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: env.ADMIN_EMAIL });

    expect(requestResetRes.status).toBe(200);
    const resetToken = requestResetRes.body.data.resetToken;
    expect(resetToken).toBeTruthy();

    const resetRes = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: resetToken, newPassword: 'NewPassword123!' });

    expect(resetRes.status).toBe(200);

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: env.ADMIN_EMAIL,
      password: 'NewPassword123!',
    });
    expect(loginRes.status).toBe(200);
  });

  it('blocks unauthorized and forbidden role access', async () => {
    const unauthRes = await request(app).get('/api/v1/products');
    expect(unauthRes.status).toBe(401);

    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: env.ADMIN_EMAIL,
      password: env.ADMIN_PASSWORD,
    });
    await request(app)
      .post('/api/v1/auth/register')
      .set('Authorization', `Bearer ${adminLogin.body.data.accessToken}`)
      .send({
        fullName: 'Cashier One',
        email: 'c1@test.com',
        password: 'Password123!',
      });

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'c1@test.com',
      password: 'Password123!',
    });
    const cashierToken = loginRes.body.data.accessToken;

    const createCatRes = await request(app)
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ name: 'Beverages' });
    expect(createCatRes.status).toBe(403);
  });
});

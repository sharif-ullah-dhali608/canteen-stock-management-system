# Canteen Stock Management System

A single-canteen inventory management application for products, stock, suppliers, purchases, adjustments, physical counts, reports, and audit history. This is not a point-of-sale or billing application.

## Stack

- Frontend: React, TypeScript, Vite, Tailwind CSS, DaisyUI
- Backend: Node.js, Express, TypeScript, Mongoose, Zod
- Database: MongoDB (MongoDB Atlas recommended)
- Authentication: JWT access/refresh tokens and bcrypt password hashing

## Project layout

```text
backend/     Express REST API and integration tests
frontend/    React web application
docs/        Architecture, data, API, security, and operational documentation
```

## Local development

Requirements: Node.js 22 LTS, npm, and MongoDB Atlas or a local MongoDB replica set for transaction-based workflows.

1. Install dependencies:

   ```bash
   npm --prefix backend ci
   npm --prefix frontend ci
   ```

2. Copy `backend/.env.example` to `backend/.env` and set `MONGODB_URI` and local secrets. Keep `.env` out of source control.
3. Optionally copy `frontend/.env.example` to `frontend/.env.local` to set the API URL.
4. Start both applications in separate terminals:

   ```bash
   npm run dev:backend
   npm run dev:frontend
   ```

Open `http://localhost:5173`. The API health check is at `http://localhost:5001/api/v1/health`.

The backend bootstrap creates an administrator and default units when needed. Set `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `ADMIN_NAME` before the first start; do not use development credentials in production.

## Build, test, and lint

```bash
npm run build
npm test
npm run lint
```

Backend tests use an in-memory MongoDB replica set. Do not run seed or test commands against production data.

## Documentation

- [Architecture](docs/architecture.md)
- [Database design](docs/database-design.md)
- [REST API](docs/api-documentation.md)
- [Roles and permissions](docs/role-permissions.md)
- [Security](docs/security.md)
- [Inventory workflows](docs/workflows.md)
- [Deployment](docs/deployment.md)
- [Testing](docs/testing.md)

Documentation describes current behavior and calls out known gaps, including the absence of purchase approval and password-reset email delivery.

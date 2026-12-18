# BiteDash — Food Delivery App

A full-stack food ordering portfolio project built with Node.js, Express and SQLite.

## Features
- Responsive customer storefront with category filters, search and persistent cart.
- Checkout with customer/contact/address validation and cash-on-delivery or pay-at-pickup selection.
- Persistent order creation and order history lookup by phone number.
- Admin dashboard protected by an environment-configured admin key: create/edit/delete menu items and update order status.
- REST API, SQLite persistence, input validation, parameterized SQL, security headers and automated tests.
- GitHub Actions CI.

> Payments are order preferences only. No live payment gateway, courier dispatch, or real-time GPS tracking is integrated.

## Requirements
- Node.js 20+

## Run locally
```bash
npm install
cp .env.example .env
npm run dev
```
Open http://localhost:3000

Set a strong `ADMIN_KEY` in `.env` before using the admin API. The default local database is created automatically at `data/food-delivery.sqlite`.

## API
- `GET /api/menu` — list menu items; supports `?category=` and `?q=`.
- `POST /api/orders` — create an order.
- `GET /api/orders?phone=...` — find orders for a phone number.
- `GET /api/admin/orders` — admin order list (requires `x-admin-key`).
- `PATCH /api/admin/orders/:id` — update order status (admin).
- `POST /api/admin/menu`, `PATCH /api/admin/menu/:id`, `DELETE /api/admin/menu/:id` — menu management (admin).

## Tests
```bash
npm test
```

## Project structure
- `src/server.js` — HTTP server and API routes
- `src/db.js` — SQLite schema and seed data
- `public/` — storefront and admin UI
- `test/` — API tests using a temporary SQLite database

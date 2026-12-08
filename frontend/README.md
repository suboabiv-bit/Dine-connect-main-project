# DineConnect

DineConnect is a restaurant ordering and management web application. Customers can browse a sample menu and build an order. Separate, role-protected dashboards let restaurant owners, managers, kitchen staff, and administrators manage restaurant operations.

## Features

- Customer-facing sample menu with categories, item details, a cart, and order review. Restaurant QR links load real menu and table availability.
- Restaurant owner dashboard for sales, orders, menu items, staff, and restaurant profile.
- Separate management and kitchen interfaces with role-based access.
- Express API with MongoDB persistence for accounts, restaurants, menus, and orders.
- Restaurant-scoped table availability, order confirmation, active bills, payment recording, and table release after bill closure.
- Responsive React interface for desktop and mobile layouts.

> **Demo menu:** The customer menu currently uses sample items bundled with the frontend. It does not identify a restaurant, so it cannot submit those sample items as a real backend order. Restaurant-scoped order creation requires a restaurant and menu items configured in the backend.

## Technology

- Frontend: React 19, Vite 8
- Backend: Node.js, Express 5
- Database: MongoDB with Mongoose
- Authentication: JWT in an HttpOnly cookie
- Charts: Recharts

## Requirements

- Node.js 20.19.x or newer within the 20.x line, or 22.12.x or newer
- npm
- MongoDB configured as a replica set (MongoDB Atlas works) because table locking and bill operations use transactions

## Run locally

Run these commands from the repository root.

1. Install frontend dependencies:

   ```sh
   npm install
   ```

2. Install backend dependencies:

   ```sh
   npm install --prefix backend
   ```

3. Create `backend/.env`:

   ```env
   MONGO_URI=mongodb://127.0.0.1:27017/dineconnect?replicaSet=rs0
   JWT_SECRET=replace-with-a-long-random-secret
   PORT=5000
   FRONTEND_ORIGIN=http://localhost:5173
   ```

   The frontend defaults to the deployed Railway API. For local development, set `VITE_API_URL=http://localhost:5000` in the frontend environment. Set `PORT=5000` for the backend. Keep `.env` private; it is ignored by Git.

   A local MongoDB server must be started as a replica set and initialized once (for example, `rs.initiate()` in `mongosh`). Standalone MongoDB servers cannot run the required transactions.

   The one-time migration creates 10 table records per existing restaurant and associates legacy in-progress orders with an open bill. Historical completed/cancelled orders remain in order history; legacy records do not contain payment data that can safely be inferred.

4. Optionally configure a bootstrap administrator in `backend/.env`:

   ```env
   ADMIN_USERNAME=admin
   ADMIN_PASSWORD=replace-with-a-strong-password
   ADMIN_EMAIL=admin@example.com
   ADMIN_NAME=DineConnect Administrator
   ```

   `ADMIN_USERNAME` and `ADMIN_PASSWORD` must both be set to create an administrator. The password must contain at least eight characters. Omit these variables to skip administrator provisioning.

5. Start the backend and frontend in separate terminals:

   ```sh
   npm run migrate:table-bills --prefix backend
   npm run dev --prefix backend
   ```

   ```sh
   npm run dev
   ```

6. Open [http://localhost:5173](http://localhost:5173). The backend health endpoint is [http://localhost:5000](http://localhost:5000).

To use a different backend URL, set `VITE_API_URL` in the frontend environment, for example:

```env
VITE_API_URL=http://localhost:5000
```

`VITE_API_URL` is optional; when omitted, the frontend uses the deployed Railway API URL. Set it only to override that default (for example, when developing locally):

```sh
npm run build
```

Serve the production frontend over HTTPS. Production authentication cookies are marked `Secure` and use `SameSite=None`.

## Deploy to Vercel and Railway

- **Railway:** Set the service root directory to `backend`. Use `npm ci` as the build command and `npm start` as the start command. Railway supplies `PORT`; do not hardcode it.
- **Vercel:** Set the project root directory to `frontend`, the build command to `npm run build`, and the output directory to `dist`. Select Node.js 22.x.
- The frontend and backend include the deployed production URLs and local development origins as defaults. `VITE_API_URL` and `CORS_ORIGINS` (or `FRONTEND_URL`) are optional overrides; Vercel preview domains are allowed automatically.
- Set Railway's `MONGO_URI` to the MongoDB Atlas connection string and `JWT_SECRET` to a strong private secret. Keep both only in Railway's backend environment; neither belongs in Vercel.
- Set `NODE_ENV=production` in Railway. Add the optional `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_EMAIL`, `ADMIN_NAME`, and `ADMIN_RESTAURANT_SLUG` only if needed.

## User roles

- **Customer:** Can explore the sample menu and prepare an order for review without an administrator or owner login. Real order submission requires a configured restaurant-specific menu.
- **Owner:** Registers through **Restaurant Owner Sign In / Register** and manages their assigned restaurant.
- **Manager:** Uses the manager dashboard and permissions for their restaurant.
- **Kitchen:** Uses the kitchen dashboard to view and update restaurant orders.
- **Administrator:** Uses the separate Admin Login. An account can be provisioned with the optional `ADMIN_*` environment variables above.

Owner, manager, and kitchen access is scoped to the restaurant assigned to the signed-in user. Do not share administrator or owner credentials with customers.

## API overview

All API routes are served by the backend.

| Area | Route examples |
| --- | --- |
| Health and authentication | `GET /api/health`, `POST /api/auth/register-owner`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` |
| Public restaurants, tables, and orders | `GET /api/public/default-restaurant`, `GET /api/public/restaurants/:slug/menu`, `GET /api/public/restaurants/:slug/tables`, `POST /api/public/restaurants/:slug/orders`, `GET /api/public/restaurants/:slug/orders/:orderId`, `GET /api/items/:id/customization-options` |
| Admin orders and sales | `GET /api/admin/orders`, `POST /api/admin/orders/:orderId/confirm`, `PATCH /api/admin/orders/:orderId/status`, `GET /api/admin/sales/summary`, `GET /api/admin/sales/orders`, `GET /api/admin/sales/daily`, `GET /api/admin/sales/monthly`, `GET /api/admin/sales/events` |
| Admin bills | `GET /api/admin/bills/:billId`, `POST /api/admin/bills/:billId/payment`, `POST /api/admin/bills/:billId/close` |
| Owner dashboard | `GET /api/owner/dashboard` |
| Owner orders | `GET /api/owner/orders`, `GET /api/owner/orders/:orderId`, `PATCH /api/owner/orders/:orderId/status` |
| Owner menu | `GET|POST /api/owner/food-items`, `PATCH|DELETE /api/owner/food-items/:itemId` |
| Owner staff and profile | `/api/owner/staff`, `PATCH /api/owner/profile` |
| Kitchen, manager, and admin | `/api/kitchen`, `/api/manager`, `/api/orders` |

Protected routes require an authenticated user with the appropriate role. See `backend/routes/` for the complete route definitions.

## Project layout

```text
src/                  React application and customer/admin/owner interfaces
src/components/       Reusable pages and dashboard components
backend/config/       Database and administrator setup
backend/controllers/  Backend business logic
backend/models/       Mongoose data models
backend/routes/       Express API routes
```

## Available scripts

From the project root:

```sh
npm run dev       # Start the Vite development server
npm run build     # Build the frontend for production
npm run preview   # Preview the production build
npm run lint      # Run Oxlint
```

From `backend/`:

```sh
npm run dev       # Start/restart the API during development
npm start         # Start the API
npm run migrate:table-bills  # Backfill existing restaurants, tables, and active orders (run before deployment)
```

## Security notes

- Never commit `.env` files, database credentials, or JWT secrets.
- Use a unique, long `JWT_SECRET` and a strong administrator password.
- Use HTTPS in production. The backend includes the production frontend and localhost in its CORS allowlist and accepts Vercel preview hosts.
- Protect administrator and owner accounts; their permissions can manage restaurant data.

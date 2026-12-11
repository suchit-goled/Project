# ElectroNova

MERN electronics marketplace demonstrating customer shopping, seller operations and store administration.

[Hosted demo](https://project-omega-lime-77.vercel.app) · [Two-minute walkthrough](docs/DEMO.md) · [Security and validation](docs/VALIDATION.md)

The hosted site may run an older revision. Screenshots below were captured locally with a disposable MongoDB and synthetic marketplace data; some external product images were unavailable in the capture environment.

| Storefront | Product discovery | Product details |
|---|---|---|
| ![Storefront](docs/screenshots/review-storefront.png) | ![Product list](docs/screenshots/review-products.png) | ![Product details](docs/screenshots/review-product-detail.png) |

## Implemented

- React storefront, category/search filters, wishlist, cart, checkout and order history.
- Express API with Mongoose models, controllers, services and repositories.
- JWT authentication, server-side role/ownership checks, password hashing and reset workflow.
- Seller/store models, inventory, seller orders, commissions and shipment workflows.
- Razorpay order creation, stored gateway-order association, signature and captured-payment checks, and atomic paid-state updates.
- Backend API/security tests, frontend component tests and GitHub Actions.

## Demonstration and limits

Marketplace seed names, ratings, orders and contact details are synthetic. Seeded revenue and customer counts are demonstration data, not adoption metrics. This is a portfolio application, not a claim of production certification, high availability or a measured concurrency capacity.

Online checkout requires configured Razorpay credentials. An unconfigured gateway returns an error; it does not issue fake payment IDs. Use Razorpay test credentials for evaluation and never use real money for the walkthrough. No webhook reconciliation or refund workflow is claimed.

## Local setup

Requirements: Node.js 22+, npm and MongoDB. Use a new disposable database for demo seeding.

```bash
git clone https://github.com/suchit-goled/Project.git
cd Project
npm run install:all
cp Backend-project/.env.example Backend-project/.env
```

Set `MONGO_URI`, `FRONTEND_URL` and a randomly generated `JWT_SECRET`. Example secret generation:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Leave optional email, Cloudinary and Razorpay variables unset until you configure those services. Production startup rejects missing/weak JWT secrets. Development without a secret uses an ephemeral random secret; sessions expire on restart.

```bash
# Terminal 1: seed a new demo database, then start the API
cd Backend-project
npm run seed:marketplace
npm run dev
# Terminal 2: from the repository root
cd electromart
npm start
```

API: `http://localhost:8000`; frontend: `http://localhost:3000`. Configure `REACT_APP_API_URL` when using a different API origin. Read [DEMO.md](docs/DEMO.md) before running the seeder: it creates publicly known demo credentials.

## Verification

```bash
NODE_ENV=test npm run test:backend
CI=true npm run test:frontend
npm run build:frontend
npm run security:audit
```

Backend tests include gateway mismatch/replay cases and security gates; most isolate persistence using mocks. They are not substitutes for a real MongoDB/gateway integration test. Dependency audit results are point-in-time results, not a security guarantee. See [validation notes](docs/VALIDATION.md) for evidence and deployment prerequisites.

## My contribution

Built the frontend state and shopping flows, Express API layers, MongoDB schemas and administration workflows. The repository exposes the implementation so reviewers can inspect decisions and tests.

## Planned

Gateway webhook reconciliation, real payment integration smoke tests, durable worker infrastructure and measured performance/load results.

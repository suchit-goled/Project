# Validation — 11 December 2026

## Executed locally

- Backend: **162 tests passed**, including a real MongoDB 7.0.14 integration test of the unique payment index and competing pending-to-paid updates. No test was skipped in this run.
- Frontend: **85 tests / 31 suites passed**; production build passed.
- Backend dependency audit after a compatible lockfile update: **0 reported vulnerabilities** at review time. This is not a permanent guarantee.
- Screenshots captured from a locally seeded disposable MongoDB using Chromium headless. No gateway charges were made. External product photographs were unavailable in this environment.

The new payment tests reject a payment associated with a different order, mismatched amount/currency/order/capture status, invalid signature and duplicate payment IDs. They cover exact-retry idempotency and a lost compare-and-set update. Gateway API responses are mocked; database index/atomicity behavior has a separate real MongoDB test.

The rate-limit test now enables the real limiter in its isolated test process, checks both authentication and password routes, and keeps other test files independent of quota consumption. Tests do not disable production limiting.

## Reproduce

```bash
cd Backend-project
npm ci
NODE_ENV=test MONGO_INTEGRATION_URI=mongodb://127.0.0.1:27017 npm test
npm run security:audit
```

Use a disposable MongoDB instance. The integration test creates and drops a randomly named test database. GitHub Actions supplies MongoDB 7.0 as a service. Without `MONGO_INTEGRATION_URI`, only that integration test is explicitly skipped.

## Before deployment

1. Configure a strong production `JWT_SECRET`; if a prior deployment used the known fallback, rotate it and invalidate prior sessions.
2. Configure real Razorpay test/live credentials deliberately. Unconfigured online payments now return 503 instead of mock success.
3. Inspect existing non-empty `razorpayPaymentId` values for duplicates and create the unique partial index before enabling checkout (`Order.createIndexes()` from an authenticated maintenance process). Do not run broad index synchronization against a production database without reviewing existing indexes.
4. Orders created by older revisions may lack a gateway association. Start a new checkout association before verifying an unpaid historical order. Already-paid records should be reviewed as historical payments, not marked paid again.
5. Keep known seed accounts in disposable demo environments only. Remove or rotate existing demo users before using real data.

Not implemented here: real gateway smoke tests, webhook reconciliation, refunds, a comprehensive concurrency-safe inventory redesign, or an external penetration test. The current order-cancellation/refund behavior remains a limitation for real commerce.

GitHub CI results must be checked on the pull request; local results alone do not prove the hosted workflow is green.

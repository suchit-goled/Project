# Two-minute review

Hosted entry: https://project-omega-lime-77.vercel.app (may be an older revision).

1. Open the storefront and select Products; filter a category and open a product.
2. On a locally seeded disposable database, sign in using `customer1@electronova.demo` with password `Marketplace@123`.
3. Add the product to the cart, adjust quantity, enter a synthetic delivery address and place a Cash on Delivery order.
4. Open My Orders and inspect the order details. Cancel a pending order to complete the journey.

The seeder also creates `admin@electronova.com` with role `superadmin` and known password `Marketplace@123`. Some admin routes currently accept only `admin`; this is an existing role consistency limitation. Never seed these accounts into an environment with real users, orders or payment credentials. Do not publish these credentials as production access.

For Razorpay verification use test credentials and test payments only. Do not collect real money. Screenshots show a disposable MongoDB seed; external images may be unavailable in restricted networks. Sample ratings and totals are synthetic.

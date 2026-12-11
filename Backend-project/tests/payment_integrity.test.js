import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import controller from "../src/controllers/payment.controller.js";
import Order from "../src/models/order.model.js";
import Cart from "../src/models/Cart.js";
import User from "../src/models/user.model.js";
import service from "../src/services/payment.service.js";
import repository from "../src/repositories/payment.repository.js";

const originals = { find: Order.findById, update: Order.findOneAndUpdate,
  verify: service.verifyPayment, create: service.createOrder, fetch: repository.fetchPayment,
  cart: Cart.deleteMany, user: User.findById };
afterEach(() => Object.assign(Order, { findById: originals.find, findOneAndUpdate: originals.update }) &&
  Object.assign(service, { verifyPayment: originals.verify, createOrder: originals.create }) &&
  Object.assign(repository, { fetchPayment: originals.fetch }) &&
  Object.assign(Cart, { deleteMany: originals.cart }) && Object.assign(User, { findById: originals.user }));
const id = "60d0fe4f5311236168a109ca";
function setup(overrides = {}) {
  const order = { _id: id, userId: id, total: 100, orderStatus: "Pending", paymentStatus: "Pending", razorpayOrderId: "order_bound", ...overrides };
  let writes = 0;
  Order.findById = async () => order;
  Order.findOneAndUpdate = async () => { writes++; return { ...order, paymentStatus: "Paid" }; };
  service.verifyPayment = async () => true;
  repository.fetchPayment = async () => ({ id: "pay_one", order_id: "order_bound", amount: 10000, currency: "INR", status: "captured" });
  Cart.deleteMany = async () => {};
  User.findById = async () => null;
  const req = { user: { _id: id, role: "user" }, body: { orderId: id, razorpay_order_id: "order_bound", razorpay_payment_id: "pay_one", razorpay_signature: "valid" } };
  const res = { statusCode: 200, status(n) { this.statusCode = n; return this; }, json(data) { this.body = data; return this; } };
  const next = (error) => { throw error; };
  return { order, req, res, next, writes: () => writes };
}
test("valid captured payment marks only its bound order paid", async () => {
  const s = setup(); let filter;
  Order.findOneAndUpdate = async (f, update) => { filter = f; assert.equal(update.$set.razorpayPaymentId, "pay_one"); return { ...s.order, paymentStatus: "Paid" }; };
  await controller.verifyPayment(s.req, s.res, s.next);
  assert.equal(s.res.statusCode, 200);
  assert.equal(filter.razorpayOrderId, "order_bound");
  assert.deepEqual(filter.orderStatus, { $ne: "Cancelled" });
});
test("cross-order payment replay is rejected before gateway verification", async () => {
  const s = setup(); s.req.body.razorpay_order_id = "order_other";
  await controller.verifyPayment(s.req, s.res, s.next);
  assert.equal(s.res.statusCode, 400); assert.equal(s.writes(), 0);
});
for (const [field, value] of [["amount", 1], ["currency", "USD"], ["status", "authorized"], ["order_id", "order_other"]]) {
  test(`gateway ${field} mismatch cannot mark an order paid`, async () => {
    const s = setup(); const payment = await repository.fetchPayment();
    repository.fetchPayment = async () => ({ ...payment, [field]: value });
    await controller.verifyPayment(s.req, s.res, s.next);
    assert.equal(s.res.statusCode, 400); assert.equal(s.writes(), 0);
  });
}
test("exact retry is idempotent and a different payment on a paid order is rejected", async () => {
  const s = setup({ paymentStatus: "Paid", razorpayPaymentId: "pay_one" });
  await controller.verifyPayment(s.req, s.res, s.next);
  assert.equal(s.res.statusCode, 200); assert.equal(s.writes(), 0);
  s.req.body.razorpay_payment_id = "pay_replay";
  await controller.verifyPayment(s.req, s.res, s.next);
  assert.equal(s.res.statusCode, 409);
});
test("concurrent cancellation loses compare-and-set and does not clear cart", async () => {
  const s = setup(); Order.findOneAndUpdate = async () => null;
  Cart.deleteMany = async () => assert.fail("cart must remain intact");
  await controller.verifyPayment(s.req, s.res, s.next); assert.equal(s.res.statusCode, 409);
});
test("unique payment constraint violation is returned as conflict", async () => {
  const s = setup(); Order.findOneAndUpdate = async () => { throw Object.assign(new Error("duplicate"), { code: 11000 }); };
  await controller.verifyPayment(s.req, s.res, s.next); assert.equal(s.res.statusCode, 409);
});
test("forged signature never reaches gateway or database mutation", async () => {
  const s = setup(); service.verifyPayment = async () => false;
  repository.fetchPayment = async () => assert.fail("signature must be checked first");
  await controller.verifyPayment(s.req, s.res, s.next); assert.equal(s.res.statusCode, 400); assert.equal(s.writes(), 0);
});
test("checkout persists gateway order association", async () => {
  const s = setup(); service.createOrder = async () => ({ id: "order_new" });
  Order.findOneAndUpdate = async (filter, update) => {
    assert.equal(filter.total, 100); assert.equal(update.$set.razorpayOrderId, "order_new"); return s.order;
  };
  await controller.createOrder(s.req, s.res, s.next); assert.equal(s.res.statusCode, 200);
});

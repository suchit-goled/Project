import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import Order from '../src/models/order.model.js';

test('MongoDB enforces payment uniqueness and atomic pending-to-paid updates', {
  skip: !process.env.MONGO_INTEGRATION_URI,
}, async () => {
  await mongoose.connect(process.env.MONGO_INTEGRATION_URI, { dbName: `payment_test_${randomUUID().replaceAll('-', '')}` });
  try {
    await Order.init();
    const [first, second] = await Order.create([
      { userId: 'customer-a', total: 100, razorpayOrderId: 'gateway-a' },
      { userId: 'customer-b', total: 200, razorpayOrderId: 'gateway-b' },
    ]);
    const filter = { _id: first._id, razorpayOrderId: 'gateway-a', paymentStatus: { $ne: 'Paid' }, orderStatus: { $ne: 'Cancelled' } };
    const markPaid = () => Order.findOneAndUpdate(filter, {
      $set: { paymentStatus: 'Paid', razorpayPaymentId: 'payment-once' },
    }, { new: true });
    const results = await Promise.all([markPaid(), markPaid()]);
    assert.equal(results.filter(Boolean).length, 1, 'only one competing verification commits');
    await assert.rejects(Order.findOneAndUpdate({ _id: second._id }, {
      $set: { paymentStatus: 'Paid', razorpayPaymentId: 'payment-once' },
    }), { code: 11000 });
    assert.equal((await Order.findById(second._id)).paymentStatus, 'Pending');
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});

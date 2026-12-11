import mongoose from "mongoose";
import paymentService from "../services/payment.service.js";
import paymentRepository from "../repositories/payment.repository.js";
import ApiResponse from "../utils/apiResponse.js";
import orderModel from "../models/order.model.js";
import Cart from "../models/Cart.js";
import User from "../models/user.model.js";
import { sendEmail } from "../utils/sendEmail.js";
import { orderConfirmationTemplate } from "../templates/orderConfirmationEmail.js";
import env from "../config/env.js";

class PaymentController {

    async getKey(req, res, next) {
        try {
            return ApiResponse.success(
                res,
                { keyId: env.razorpay_key_id },
                "Razorpay public key fetched successfully."
            );
        } catch (error) {
            next(error);
        }
    }

    async createOrder(req, res, next) {
        try {
            const { orderId } = req.body;

            if (!orderId) {
                return ApiResponse.error(res, "Order ID is required", 400);
            }

            if (!mongoose.isValidObjectId(orderId)) {
                return ApiResponse.error(res, "Invalid order ID format", 400);
            }

            const order = await orderModel.findById(orderId);
            if (!order) {
                return ApiResponse.error(res, "Order not found", 404);
            }

            if (String(order.userId) !== req.user._id.toString() && req.user.role !== "admin") {
                return ApiResponse.error(res, "Access denied", 403);
            }

            if (order.paymentStatus === "Paid") {
                return ApiResponse.error(res, "Order has already been paid", 400);
            }

            if (order.orderStatus === "Cancelled") {
                return ApiResponse.error(res, "Cannot process payment for a cancelled order", 400);
            }

            // Store the gateway association before returning it to the browser.
            const razorpayOrder = await paymentService.createOrder(orderId);
            const bound = await orderModel.findOneAndUpdate(
                { _id: orderId, total: order.total, paymentStatus: { $ne: "Paid" }, orderStatus: { $ne: "Cancelled" } },
                { $set: { razorpayOrderId: razorpayOrder.id } },
                { new: true }
            );
            if (!bound) return ApiResponse.error(res, "Order changed; retry checkout", 409);

            return ApiResponse.success(
                res,
                {
                    ...razorpayOrder,
                    keyId: env.razorpay_key_id
                },
                "Payment order created successfully."
            );
        } catch (error) {
            next(error);
        }
    }

    async verifyPayment(req, res, next) {
        try {
            const {
                orderId,
                razorpay_order_id,
                razorpay_payment_id,
                razorpay_signature
            } = req.body;

            if (!orderId || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
                return ApiResponse.error(res, "All payment verification fields are required", 400);
            }

            if (!mongoose.isValidObjectId(orderId)) {
                return ApiResponse.error(res, "Invalid order ID format", 400);
            }

            const existingOrder = await orderModel.findById(orderId);
            if (!existingOrder) {
                return ApiResponse.error(res, "Order not found.", 404);
            }

            if (String(existingOrder.userId) !== req.user._id.toString() && req.user.role !== "admin") {
                return ApiResponse.error(res, "Access denied.", 403);
            }

            if (existingOrder.orderStatus === "Cancelled") {
                return ApiResponse.error(res, "Cannot verify payment for a cancelled order.", 400);
            }

            if (!existingOrder.razorpayOrderId || existingOrder.razorpayOrderId !== razorpay_order_id) {
                return ApiResponse.error(res, "Payment does not belong to this order", 400);
            }

            if (existingOrder.paymentStatus === "Paid") {
                if (existingOrder.razorpayPaymentId !== razorpay_payment_id) {
                    return ApiResponse.error(res, "Order was paid with a different payment", 409);
                }
                return ApiResponse.success(
                    res,
                    existingOrder,
                    "Payment already verified."
                );
            }

            const verified = await paymentService.verifyPayment({
                razorpay_order_id,
                razorpay_payment_id,
                razorpay_signature
            });

            if (!verified) {
                return ApiResponse.error(res, "Payment verification failed.", 400);
            }

            const payment = await paymentRepository.fetchPayment(razorpay_payment_id);
            if (payment.id !== razorpay_payment_id || payment.order_id !== existingOrder.razorpayOrderId ||
                payment.status !== "captured" || payment.currency !== "INR" ||
                payment.amount !== Math.round(existingOrder.total * 100)) {
                return ApiResponse.error(res, "Gateway payment amount, currency, order or capture status mismatch", 400);
            }
            // Compare-and-set prevents a concurrent cancellation or another verification from winning twice.
            const order = await orderModel.findOneAndUpdate(
                { _id: orderId, razorpayOrderId: razorpay_order_id, total: existingOrder.total,
                  paymentStatus: { $ne: "Paid" }, orderStatus: { $ne: "Cancelled" } },
                { $set: { paymentStatus: "Paid", orderStatus: "Confirmed", razorpayPaymentId: razorpay_payment_id } },
                { new: true }
            );
            if (!order) return ApiResponse.error(res, "Order changed; refresh before retrying", 409);

            await Cart.deleteMany({ userId: order.userId });

            // Asynchronously dispatch payment confirmation email in the background without blocking client response
            (async () => {
                try {
                    const user = await User.findById(order.userId);
                    if (user && user.email) {
                        await sendEmail({
                            email: user.email,
                            subject: `Payment Confirmed - Order #${order._id}`,
                            html: orderConfirmationTemplate(order, user),
                        });
                    }
                } catch (emailError) {
                    console.error("Failed to send payment confirmation email:", emailError.message);
                }
            })();

            return ApiResponse.success(
                res,
                order,
                "Payment verified successfully."
            );
        } catch (error) {
            if (error.code === 11000) return ApiResponse.error(res, "Payment has already been used", 409);
            next(error);
        }
    }

}

export default new PaymentController();

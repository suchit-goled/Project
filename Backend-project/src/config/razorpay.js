import Razorpay from "razorpay";
import env from "./env.js";

const unavailable = async () => {
  const error = new Error("Razorpay is not configured; online payments are unavailable");
  error.statusCode = 503;
  throw error;
};
const razorpay = env.razorpay_key_id && env.razorpay_key_secret
  ? new Razorpay({ key_id: env.razorpay_key_id, key_secret: env.razorpay_key_secret })
  : { orders: { create: unavailable, fetch: unavailable }, payments: { fetch: unavailable } };
export default razorpay;

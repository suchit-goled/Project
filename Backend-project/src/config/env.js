import dotenv from "dotenv";
import { randomBytes } from "node:crypto";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Explicitly load .env from Backend-project directory first, then process.cwd() fallback
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config();

const configuredSecret = process.env.JWT_SECRET?.trim();
if (process.env.NODE_ENV === "production" && (!configuredSecret || configuredSecret.length < 32 || /default|change|your_|super_secret/i.test(configuredSecret))) {
  throw new Error("Configure a strong JWT_SECRET (at least 32 characters) before production startup");
}
const jwtSecret = configuredSecret || randomBytes(32).toString("hex");

export default {
  node_env: process.env.NODE_ENV || "development",
  port: parseInt(process.env.PORT || "8000", 10),
  mongo_uri: process.env.MONGO_URI,
  jwt_secret: jwtSecret,
  jwt_expires_in: process.env.JWT_EXPIRES_IN || "7d",

  razorpay_key_id: process.env.RAZORPAY_KEY_ID || "",
  razorpay_key_secret: process.env.RAZORPAY_KEY_SECRET || "",

  cloudinary_cloud_name: process.env.CLOUDINARY_CLOUD_NAME || "",
  cloudinary_api_key: process.env.CLOUDINARY_API_KEY || "",
  cloudinary_api_secret: process.env.CLOUDINARY_API_SECRET || "",

  email_user: process.env.EMAIL_USER || "",
  email_pass: process.env.EMAIL_PASS || "",
  smtp_host: process.env.SMTP_HOST || "",
  smtp_port: parseInt(process.env.SMTP_PORT || "587", 10),
  smtp_secure: process.env.SMTP_SECURE === "true",
  email_from: process.env.EMAIL_FROM || "",

  frontend_url: process.env.FRONTEND_URL || "http://localhost:3000",

  // Architecture System Controls
  trust_proxy: process.env.TRUST_PROXY || "1",
  cache_ttl: parseInt(process.env.CACHE_DEFAULT_TTL || "300", 10),
  redis_url: process.env.REDIS_URL || "",
};

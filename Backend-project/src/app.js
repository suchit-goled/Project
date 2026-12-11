import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";

import productRoutes from "./routes/product.routes.js";
import cartRoutes from "./routes/cart.routes.js";
import authRoutes from "./routes/auth.routes.js";
import orderRoutes from "./routes/order.routes.js";
import addressRoutes from "./routes/address.routes.js";
import wishlistRoutes from "./routes/wishlist.routes.js";
import reviewRoutes from "./routes/review.routes.js";
import paymentRoutes from "./routes/payment.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import passwordRoutes from "./routes/password.routes.js";
import userRoutes from "./routes/user.routes.js";
import homeRoutes from "./routes/home.routes.js";
import contactRoutes from "./routes/contact.routes.js";
import storeRoutes from "./routes/store.routes.js";
import categoryRoutes from "./routes/category.routes.js";
import deliveryRoutes from "./routes/delivery.routes.js";
import sellerRoutes from "./routes/seller.routes.js";
import shipmentRoutes from "./routes/shipment.routes.js";

import errorMiddleware from "./middleware/error.middleware.js";
import mongoSanitize from "./middleware/sanitize.middleware.js";
import env from "./config/env.js";
import ApiResponse from "./utils/apiResponse.js";

import { checkDatabaseHealth, isDatabaseConnected } from "./config/database.js";
import cacheService from "./cache/cacheService.js";
import messageQueue from "./queue/messageQueue.js";
import initBackgroundWorkers from "./workers/jobWorker.js";

// Initialize Background Workers for Async Queue Processing
initBackgroundWorkers();

const app = express();
app.disable("x-powered-by");

// Load Balancer Layer: Trust reverse proxy / ALB / Cloudflare headers
app.set("trust proxy", parseInt(env.trust_proxy || "1", 10));

// 1. Security Headers via Helmet
app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    noSniff: true,
    referrerPolicy: { policy: "strict-origin-when-cross-origin" }
}));

// 2. CORS Security
const allowedOrigins = [
    "http://localhost:3000",
    "http://localhost:5173",
    "https://electronovashop.vercel.app",
    env.frontend_url
].filter(Boolean);

app.use(cors({
    origin: (origin, callback) => {
        // Allow requests with no origin (e.g. mobile apps, curl, server-to-server)
        if (!origin || allowedOrigins.includes(origin)) {
            callback(null, true);
        } else if (env.node_env === "production") {
            callback(new Error(`Origin ${origin} not allowed by CORS policy`));
        } else {
            callback(null, true); // Permissive in dev/test
        }
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "Cache-Control", "X-Skip-Cache"]
}));

// 3. CDN & Edge Cache-Control Header Policy
app.use((req, res, next) => {
    // For public GET requests on hot reads (products, categories, stores, home)
    if (req.method === "GET" && (
        req.path.startsWith("/api/products") ||
        req.path.startsWith("/api/categories") ||
        req.path.startsWith("/api/stores") ||
        req.path.startsWith("/api/home")
    )) {
        res.setHeader("Cache-Control", "public, max-age=60, s-maxage=300, stale-while-revalidate=600");
    } else if (
        req.path.startsWith("/api/auth") ||
        req.path.startsWith("/api/cart") ||
        req.path.startsWith("/api/orders") ||
        req.path.startsWith("/api/payment") ||
        req.path.startsWith("/api/admin") ||
        req.path.startsWith("/api/users") ||
        req.path.startsWith("/api/seller")
    ) {
        // Stateful & sensitive routes must never be cached at the edge
        res.setHeader("Cache-Control", "private, no-cache, no-store, must-revalidate");
        res.setHeader("Pragma", "no-cache");
    }
    next();
});

// 4. Body Parsing with safe size limit & NoSQL Injection Sanitization
app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: true, limit: "5mb" }));
app.use(mongoSanitize);

// 5. Rate Limiting
const globalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 1000, // Limit each IP to 1000 requests per window
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === "test" && process.env.TEST_RATE_LIMITS !== "true",
    message: {
        success: false,
        message: "Too many requests from this IP, please try again after 15 minutes"
    }
});
app.use("/api", globalLimiter);

// Stricter rate limit for authentication & password reset endpoints
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 50, // 50 attempts per 15 mins
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === "test" && process.env.TEST_RATE_LIMITS !== "true",
    message: {
        success: false,
        message: "Too many authentication attempts, please try again after 15 minutes"
    }
});
app.use("/api/auth", authLimiter);
app.use("/api/password", authLimiter);

// Dedicated rate limit for contact form to mitigate automated spam
const contactLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 20, // 20 submissions per 15 mins
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === "test" && process.env.TEST_RATE_LIMITS !== "true",
    message: {
        success: false,
        message: "Too many contact submissions from this IP, please try again later."
    }
});
app.use("/api/contact", contactLimiter);

// Dedicated rate limit for payment operations to mitigate automated card fraud and payment replay attacks
const paymentLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 60, // 60 payment attempts per 15 mins
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === "test" && process.env.TEST_RATE_LIMITS !== "true",
    message: {
        success: false,
        message: "Too many payment requests from this IP, please try again after 15 minutes"
    }
});
app.use("/api/payment", paymentLimiter);

// 6. Root & Health Probes (Load Balancer & CDN Integration)
app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        message: "🚀 ElectroNova Backend Running Securely",
        version: "2.6.0",
        timestamp: new Date().toISOString()
    });
});

// Liveness Probe: Verifies App Server process is running
app.get(["/healthz", "/live"], (req, res) => {
    res.status(200).json({
        status: "alive",
        uptime: process.uptime(),
        timestamp: new Date().toISOString()
    });
});

// Readiness Probe: Verifies database connectivity for Load Balancer traffic routing
app.get("/ready", (req, res) => {
    const isConnected = isDatabaseConnected();
    if (isConnected) {
        return res.status(200).json({
            ready: true,
            database: "connected",
            timestamp: new Date().toISOString()
        });
    }
    return res.status(503).json({
        ready: false,
        database: "reconnecting",
        message: "Database connection undergoing failover or reconnection",
        timestamp: new Date().toISOString()
    });
});

// Comprehensive Telemetry: Observability across Cache, Database, Queue & Workers
app.get("/api/health", async (req, res) => {
    const dbHealth = await checkDatabaseHealth();
    const cacheStats = cacheService.getStats();
    const queueStats = messageQueue.getStats();

    res.status(200).json({
        status: "healthy",
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
        architecture: {
            entryLayer: {
                cdn: "Edge Caching Configured",
                loadBalancer: {
                    trustedProxies: env.trust_proxy,
                    clientIp: req.ip,
                    protocol: req.protocol
                }
            },
            compute: {
                type: "Stateless Express App Server",
                workers: "Active In-Process Worker Pool",
                memory: process.memoryUsage()
            },
            dataAndAsync: {
                database: dbHealth,
                cache: cacheStats,
                messageQueue: queueStats
            }
        }
    });
});

// 7. API Routes
app.use("/api/products", productRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/address", addressRoutes);
app.use("/api/wishlist", wishlistRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/payment", paymentRoutes);
app.use("/api/password", passwordRoutes);
app.use("/api/users", userRoutes);
app.use("/api/home", homeRoutes);
app.use("/api/contact", contactRoutes);
app.use("/api/stores", storeRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/delivery", deliveryRoutes);
app.use("/api/seller", sellerRoutes);
app.use("/api/shipments", shipmentRoutes);

// 8. 404 Handler for Unmatched API Routes
app.use((req, res, next) => {
    return ApiResponse.error(
        res,
        `Cannot ${req.method} ${req.originalUrl} - Route Not Found`,
        404
    );
});

// 9. Centralized Error Handling Middleware
app.use(errorMiddleware);

export default app;

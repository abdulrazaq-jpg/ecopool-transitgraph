
import express from "express";
import cors from "cors";

import connectDB from "./config/db.js";
import authRoutes from "./routes/authRoutes.js";
import licenseRoutes from "./routes/licenseRoutes.js";
import rideRoutes from "./routes/rideRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";

import errorHandler from "./middleware/errorMiddleware.js";

// Create Express application
const app = express();

const DEFAULT_ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "https://ecopool-2026.vercel.app"
];

const getAllowedOrigins = () => {
    const origins = new Set(DEFAULT_ALLOWED_ORIGINS);

    if (process.env.FRONTEND_URL) {
        process.env.FRONTEND_URL.split(",").forEach((origin) => {
            const normalized = origin.trim().replace(/\/+$/, "");
            if (normalized) {
                origins.add(normalized);
            }
        });
    }

    return origins;
};

const corsOptions = {
    origin: (origin, callback) => {
        if (!origin) {
            return callback(null, true);
        }

        const normalizedOrigin = origin.trim().replace(/\/+$/, "");
        if (getAllowedOrigins().has(normalizedOrigin)) {
            return callback(null, true);
        }

        const error = new Error("Not allowed by CORS");
        error.statusCode = 403;
        return callback(error);
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    optionsSuccessStatus: 204
};

// Apply CORS before all routes (and handle OPTIONS preflight requests)
app.use(cors(corsOptions));
app.options("/{*splat}", cors(corsOptions));

// Middleware to parse JSON request bodies
app.use(express.json());

// Health check route
app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "EcoPool backend is running"
    });
});

// Ensure MongoDB connection is established (reuses cached connection in serverless)
app.use("/api", async (req, res, next) => {
    if (req.method === "OPTIONS") {
        return next();
    }

    try {
        await connectDB();
        next();
    } catch (error) {
        next(error);
    }
});

// Authentication routes
app.use("/api/auth", authRoutes);

// Driving license routes
app.use("/api/licenses", licenseRoutes);

// Ride routes
app.use("/api/rides", rideRoutes);

// Notification routes
app.use("/api/notifications", notificationRoutes);

// Global error handler (must remain last)
app.use(errorHandler);

// Export application
export default app;

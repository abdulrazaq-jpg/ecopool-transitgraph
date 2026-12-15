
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

// Allow requests from the React frontend (configured FRONTEND_URL + local dev)
const allowedOrigins = new Set(["http://localhost:5173"]);
if (process.env.FRONTEND_URL) {
    process.env.FRONTEND_URL.split(",").forEach((origin) => {
        const normalized = origin.trim().replace(/\/+$/, "");
        if (normalized) {
            allowedOrigins.add(normalized);
        }
    });
}

app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.has(origin.replace(/\/+$/, ""))) {
            return callback(null, true);
        }
        return callback(new Error("Not allowed by CORS"));
    }
}));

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

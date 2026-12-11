
import express from "express";
import cors from "cors";

import authRoutes from "./routes/authRoutes.js";
import licenseRoutes from "./routes/licenseRoutes.js";
import rideRoutes from "./routes/rideRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";

import errorHandler from "./middleware/errorMiddleware.js";

// Create Express application
const app = express();

// Allow requests from the React frontend
app.use(cors({
    origin: "http://localhost:5173"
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

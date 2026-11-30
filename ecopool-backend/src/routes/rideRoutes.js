import express from "express";

import { createRide } from "../controllers/rideController.js";

import authMiddleware from "../middleware/authMiddleware.js";
import { createRideValidator } from "../validators/rideValidator.js";
import validate from "../middleware/validationMiddleware.js";

const router = express.Router();

// Create a new ride
router.post(
    "/",
    authMiddleware,
    createRideValidator,
    validate,
    createRide
);

export default router;
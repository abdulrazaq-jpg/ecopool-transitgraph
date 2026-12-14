
import express from "express";

import {
    createRide,
    previewRoute,
    getMileageDefaultsController,
    estimateFuelCostController,
    searchRides,
    getRideById,
    getMyPublishedRides,
    getAvailableRides,
    updateRide,
    cancelRide
} from "../controllers/rideController.js";

import {
    createRideRequest,
    getMyRideRequests,
    getHostRideRequests,
    respondToRideRequest,
    cancelRideRequest
} from "../controllers/rideRequestController.js";

import authMiddleware from "../middleware/authMiddleware.js";

import {
    createRideValidator,
    searchRidesValidator
} from "../validators/rideValidator.js";

import validate from "../middleware/validationMiddleware.js";

const router = express.Router();

// ==========================================
// HOST: GET DEFAULT VEHICLE MILEAGES
// ==========================================

router.get(
    "/mileage-defaults",
    authMiddleware,
    getMileageDefaultsController
);

// ==========================================
// HOST: ESTIMATE FUEL COST
// ==========================================

router.post(
    "/fuel-estimate",
    authMiddleware,
    estimateFuelCostController
);

// ==========================================
// HOST: PREVIEW DRIVING ROUTE
// ==========================================

router.post(
    "/route-preview",
    authMiddleware,
    previewRoute
);

// ==========================================
// FIND AVAILABLE RIDES
// ==========================================

router.get(
    "/search",
    authMiddleware,
    searchRidesValidator,
    validate,
    searchRides
);

// ==========================================
// DASHBOARD: GET AVAILABLE RIDES
// ==========================================

router.get(
    "/available",
    authMiddleware,
    getAvailableRides
);

// ==========================================
// GET MY PUBLISHED RIDES
// ==========================================

router.get(
    "/my-published",
    authMiddleware,
    getMyPublishedRides
);

// ==========================================
// HOST: UPDATE A PUBLISHED RIDE
// ==========================================

router.put(
    "/:id",
    authMiddleware,
    updateRide
);

// ==========================================
// HOST: CANCEL A PUBLISHED RIDE
// ==========================================

router.patch(
    "/:id/cancel",
    authMiddleware,
    cancelRide
);

// ==========================================
// PASSENGER: VIEW MY REQUESTS
// ==========================================

router.get(
    "/my-requests",
    authMiddleware,
    getMyRideRequests
);

// ==========================================
// PASSENGER: CANCEL MY RIDE REQUEST
// ==========================================

router.patch(
    "/requests/:requestId/cancel",
    authMiddleware,
    cancelRideRequest
);

// ==========================================
// HOST: VIEW REQUESTS FOR MY RIDES
// ==========================================

router.get(
    "/host/requests",
    authMiddleware,
    getHostRideRequests
);

// ==========================================
// HOST: ACCEPT OR REJECT A REQUEST
// ==========================================

router.patch(
    "/requests/:requestId/respond",
    authMiddleware,
    respondToRideRequest
);

// ==========================================
// PASSENGER: REQUEST TO JOIN A RIDE
// ==========================================

router.post(
    "/:id/request",
    authMiddleware,
    createRideRequest
);

// ==========================================
// GET INDIVIDUAL RIDE DETAILS
// ==========================================

router.get(
    "/:id",
    authMiddleware,
    getRideById
);

// ==========================================
// CREATE A NEW RIDE
// ==========================================

router.post(
    "/",
    authMiddleware,
    createRideValidator,
    validate,
    createRide
);

export default router;

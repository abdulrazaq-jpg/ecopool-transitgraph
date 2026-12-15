import express from "express";

import {
    registerUser,
    loginUser,
    getCurrentUser,
    updateProfile,
    changePassword,
    forgotPassword,
    resetPassword
} from "../controllers/authController.js";

import {
    registerValidator,
    loginValidator,
    updateProfileValidator,
    changePasswordValidator,
    forgotPasswordValidator,
    resetPasswordValidator
} from "../validators/authValidator.js";

import validate from "../middleware/validationMiddleware.js";
import authMiddleware from "../middleware/authMiddleware.js";
import upload from "../middleware/uploadMiddleware.js";
import { forgotPasswordRateLimiter } from "../middleware/rateLimitMiddleware.js";

const router = express.Router();

// Registration route
router.post(
    "/register",
    registerValidator,
    validate,
    registerUser
);

// Login route
router.post(
    "/login",
    loginValidator,
    validate,
    loginUser
);

// Forgot password route
router.post(
    "/forgot-password",
    forgotPasswordRateLimiter,
    forgotPasswordValidator,
    validate,
    forgotPassword
);

// Reset password route
router.post(
    "/reset-password",
    resetPasswordValidator,
    validate,
    resetPassword
);

// Get currently authenticated user
router.get(
    "/me",
    authMiddleware,
    getCurrentUser
);

// Update authenticated user's profile
router.put(
    "/profile",
    authMiddleware,
    upload.single("profilePhoto"),
    updateProfileValidator,
    validate,
    updateProfile
);

// Change authenticated user's password
router.put(
    "/change-password",
    authMiddleware,
    changePasswordValidator,
    validate,
    changePassword
);

export default router;
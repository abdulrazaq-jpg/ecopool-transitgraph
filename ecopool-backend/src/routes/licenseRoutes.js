import express from "express";

import {
    uploadLicense,
    getMyLicense
} from "../controllers/licenseController.js";

import authMiddleware from "../middleware/authMiddleware.js";
import upload from "../middleware/uploadMiddleware.js";

const router = express.Router();

// Upload or replace driving license
router.post(
    "/upload",
    authMiddleware,
    upload.single("license"),
    uploadLicense
);

// Get current user's license information
router.get(
    "/me",
    authMiddleware,
    getMyLicense
);

export default router;
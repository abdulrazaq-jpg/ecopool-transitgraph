
import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";

import {
    getNotifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    deleteNotification
} from "../controllers/notificationController.js";

const router = express.Router();

// ==========================================
// GET ALL NOTIFICATIONS
// ==========================================

router.get(
    "/",
    authMiddleware,
    getNotifications
);

// ==========================================
// MARK ALL NOTIFICATIONS AS READ
// ==========================================

router.patch(
    "/read-all",
    authMiddleware,
    markAllNotificationsAsRead
);

// ==========================================
// MARK ONE NOTIFICATION AS READ
// ==========================================

router.patch(
    "/:notificationId/read",
    authMiddleware,
    markNotificationAsRead
);

// ==========================================
// DELETE A NOTIFICATION
// ==========================================

router.delete(
    "/:notificationId",
    authMiddleware,
    deleteNotification
);

export default router;

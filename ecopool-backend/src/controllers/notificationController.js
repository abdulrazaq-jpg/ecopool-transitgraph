
import mongoose from "mongoose";
import Notification from "../models/Notification.js";

// ==========================================
// GET ALL NOTIFICATIONS FOR LOGGED-IN USER
// ==========================================

export const getNotifications = async (req, res, next) => {
    try {
        const userId = req.user.userId;

        const notifications = await Notification.find({
            recipient: userId
        })
            .populate("sender", "fullName")
            .populate("ride", "source destination date time")
            .sort({ createdAt: -1 });

        const unreadCount = await Notification.countDocuments({
            recipient: userId,
            isRead: false
        });

        return res.status(200).json({
            success: true,
            count: notifications.length,
            unreadCount,
            notifications
        });

    } catch (error) {
        next(error);
    }
};


// ==========================================
// MARK A SINGLE NOTIFICATION AS READ
// ==========================================

export const markNotificationAsRead = async (req, res, next) => {
    try {
        const userId = req.user.userId;
        const { notificationId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(notificationId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid notification ID."
            });
        }

        const notification = await Notification.findOneAndUpdate(
            {
                _id: notificationId,
                recipient: userId
            },
            {
                isRead: true
            },
            {
                new: true
            }
        );

        if (!notification) {
            return res.status(404).json({
                success: false,
                message: "Notification not found."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Notification marked as read.",
            notification
        });

    } catch (error) {
        next(error);
    }
};


// ==========================================
// MARK ALL NOTIFICATIONS AS READ
// ==========================================

export const markAllNotificationsAsRead = async (req, res, next) => {
    try {
        const userId = req.user.userId;

        await Notification.updateMany(
            {
                recipient: userId,
                isRead: false
            },
            {
                isRead: true
            }
        );

        return res.status(200).json({
            success: true,
            message: "All notifications marked as read."
        });

    } catch (error) {
        next(error);
    }
};


// ==========================================
// DELETE A SINGLE NOTIFICATION
// ==========================================

export const deleteNotification = async (req, res, next) => {
    try {
        const userId = req.user.userId;
        const { notificationId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(notificationId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid notification ID."
            });
        }

        const notification = await Notification.findOneAndDelete({
            _id: notificationId,
            recipient: userId
        });

        if (!notification) {
            return res.status(404).json({
                success: false,
                message: "Notification not found."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Notification deleted successfully."
        });

    } catch (error) {
        next(error);
    }
};

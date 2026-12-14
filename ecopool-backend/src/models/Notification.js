
import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
    {
        // User who receives the notification
        recipient: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        // User who triggered the notification
        sender: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        // Notification heading
        title: {
            type: String,
            required: true,
            trim: true
        },

        // Notification message
        message: {
            type: String,
            required: true,
            trim: true
        },

        // Notification category
        type: {
            type: String,
            enum: [
            "RIDE_REQUEST",
            "REQUEST_ACCEPTED",
            "REQUEST_REJECTED",
            "RIDE_CANCELLED",
            "REQUEST_CANCELLED"
            ],
            required: true
        },

        // Related ride
        ride: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Ride",
            default: null
        },

        // Related ride request
        rideRequest: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "RideRequest",
            default: null
        },

        // Read status
        isRead: {
            type: Boolean,
            default: false
        }
    },
    {
        timestamps: true
    }
);

// Efficiently retrieve a user's notifications
notificationSchema.index({
    recipient: 1,
    createdAt: -1
});

const Notification = mongoose.model(
    "Notification",
    notificationSchema
);

export default Notification;

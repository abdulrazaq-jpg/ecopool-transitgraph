
import mongoose from "mongoose";

const rideRequestSchema = new mongoose.Schema(
    {
        // Ride that the passenger wants to join
        ride: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Ride",
            required: true
        },

        // User who requested to join the ride
        passenger: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        // Current request status
        status: {
            type: String,
            enum: ["PENDING", "ACCEPTED", "REJECTED", "CANCELLED"],
            default: "PENDING"
        },

        // Request lifecycle timestamps
        requestedAt: {
            type: Date,
            default: Date.now
        },

        respondedAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true
    }
);

// Prevent multiple pending or accepted requests
// from the same passenger for the same ride.
//
// Rejected and cancelled requests do not block
// the passenger from requesting again.
rideRequestSchema.index(
    { ride: 1, passenger: 1 },
    {
        unique: true,
        partialFilterExpression: {
            status: { $in: ["PENDING", "ACCEPTED"] }
        }
    }
);

// Export RideRequest model
const RideRequest = mongoose.model(
    "RideRequest",
    rideRequestSchema
);

export default RideRequest;

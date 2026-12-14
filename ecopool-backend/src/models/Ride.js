import mongoose from "mongoose";

const rideSchema = new mongoose.Schema(
    {
        // User who published this ride
        publisher: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        // Journey details
        source: {
            type: String,
            required: [true, "Source location is required."],
            trim: true
        },

        destination: {
            type: String,
            required: [true, "Destination is required."],
            trim: true
        },

        date: {
            type: Date,
            required: [true, "Travel date is required."]
        },

        time: {
            type: String,
            required: [true, "Departure time is required."],
            trim: true
        },

        // Passenger capacity (excluding driver)
        totalSeats: {
            type: Number,
            required: true,
            min: 1,
            max: 7,
            validate: [
                {
                    validator: Number.isInteger,
                    message: "Total seats must be a whole number."
                },
                {
                    validator: function (value) {
                        if (this.vehicle === "Bike") {
                            return value === 1;
                        }
                        return true;
                    },
                    message: "Bike rides can have at most 1 passenger seat."
                }
            ]
        },

        availableSeats: {
            type: Number,
            required: true,
            min: 0,
            validate: {
                validator: function (value) {
                    return Number.isInteger(value) &&
                        value <= this.totalSeats;
                },
                message: "Available seats cannot exceed total seats."
            }
        },

        // Vehicle details
        vehicle: {
            type: String,
            required: true,
            enum: ["Car", "Bike", "Other"]
        },

        vehicleType: {
            type: String,
            enum: ["Two-wheeler", "Four-wheeler", null],
            default: null
        },

        fuelType: {
            type: String,
            enum: ["Petrol", "Diesel", null],
            default: null
        },

        vehicleMileage: {
            type: Number,
            min: 0.1,
            default: null
        },

        vehicleNumber: {
            type: String,
            trim: true,
            default: ""
        },

        // Route details (calculated via OpenRouteService / HeiGIT)
        distanceKm: {
            type: Number,
            min: 0,
            default: null
        },

        estimatedDurationMinutes: {
            type: Number,
            min: 0,
            default: null
        },

        // Fuel price snapshot & automatic cost estimates
        fuelPricePerLitre: {
            type: Number,
            min: 0,
            default: null
        },

        fuelPriceLocation: {
            type: String,
            trim: true,
            default: null
        },

        fuelPriceUpdatedAt: {
            type: Date,
            default: null
        },

        totalFuelCostEstimate: {
            type: Number,
            min: 0,
            default: null
        },

        fuelCostPerPerson: {
            type: Number,
            min: 0,
            default: null
        },

        // Estimated total journey fuel cost
        fuelCostEstimate: {
            type: Number,
            required: true,
            min: 0
        },

        description: {
            type: String,
            trim: true,
            maxlength: 500,
            default: ""
        },

        // Ride lifecycle
        status: {
            type: String,
            enum: ["ACTIVE", "CANCELLED", "COMPLETED"],
            default: "ACTIVE"
        }
    },
    {
        timestamps: true
    }
);

// Export Ride model
const Ride = mongoose.model("Ride", rideSchema);

export default Ride;
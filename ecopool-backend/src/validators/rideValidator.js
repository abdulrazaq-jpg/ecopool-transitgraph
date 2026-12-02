import { body } from "express-validator";

// ==========================================
// CREATE RIDE VALIDATION
// ==========================================

export const createRideValidator = [

    // Validate source
    body("source")
        .trim()
        .notEmpty()
        .withMessage("Source location is required."),

    // Validate destination
    body("destination")
        .trim()
        .notEmpty()
        .withMessage("Destination is required.")
        .custom((destination, { req }) => {
            const source = req.body.source;

            if (
                typeof source === "string" &&
                typeof destination === "string" &&
                destination.trim().toLowerCase() ===
                source.trim().toLowerCase()
            ) {
                throw new Error("Source and destination cannot be the same.");
            }

            return true;
        }),

    // Validate travel date
    body("date")
        .notEmpty()
        .withMessage("Travel date is required.")
        .isISO8601()
        .withMessage("Please provide a valid travel date.")
        .custom((date) => {
            const travelDate = new Date(date);

            const today = new Date();
            today.setHours(0, 0, 0, 0);

            if (travelDate < today) {
                throw new Error("Travel date must be today or in the future.");
            }

            return true;
        }),

    // Validate departure time
    body("time")
        .trim()
        .notEmpty()
        .withMessage("Departure time is required.")
        .matches(/^([01]\d|2[0-3]):[0-5]\d$/)
        .withMessage("Time must be in HH:MM format."),

    // Validate passenger seats
    body("totalSeats")
        .notEmpty()
        .withMessage("Total seats are required.")
        .isInt({ min: 1, max: 7 })
        .withMessage("Total seats must be between 1 and 7.")
        .custom((value, { req }) => {
            if (req.body.vehicle === "Bike" && Number(value) > 1) {
                throw new Error("Bike rides can have at most 1 passenger seat.");
            }

            return true;
        }),

    // Validate vehicle type
    body("vehicle")
        .notEmpty()
        .withMessage("Vehicle type is required.")
        .isIn(["Car", "Bike", "Other"])
        .withMessage("Vehicle must be Car, Bike or Other."),

    // Validate vehicle number
    body("vehicleNumber")
        .optional({ values: "falsy" })
        .isString()
        .withMessage("Vehicle number must be a string.")
        .trim(),

    // Validate fuel cost estimate
    body("fuelCostEstimate")
        .notEmpty()
        .withMessage("Fuel cost estimate is required.")
        .isFloat({ min: 0 })
        .withMessage("Fuel cost estimate must be a non-negative number."),

    // Validate description
    body("description")
        .optional({ values: "falsy" })
        .isString()
        .withMessage("Description must be a string.")
        .trim()
        .isLength({ max: 500 })
        .withMessage("Description cannot exceed 500 characters.")

];
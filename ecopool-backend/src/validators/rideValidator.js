
import { body, query } from "express-validator";

// ==========================================
// CREATE RIDE VALIDATION
// ==========================================

export const createRideValidator = [

    body("source")
        .trim()
        .notEmpty()
        .withMessage("Source location is required."),

    body("destination")
        .trim()
        .notEmpty()
        .withMessage("Destination is required.")
        .custom((destination, { req }) => {
            const source = req.body.source;

            if (
                typeof source === "string" &&
                destination.trim().toLowerCase() ===
                source.trim().toLowerCase()
            ) {
                throw new Error("Source and destination cannot be the same.");
            }

            return true;
        }),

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

    body("time")
        .trim()
        .notEmpty()
        .withMessage("Departure time is required.")
        .matches(/^([01]\d|2[0-3]):[0-5]\d$/)
        .withMessage("Time must be in HH:MM format."),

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

    body("vehicle")
        .notEmpty()
        .withMessage("Vehicle is required.")
        .isIn(["Car", "Bike", "Other"])
        .withMessage("Vehicle must be Car, Bike or Other."),

    body("vehicleType")
        .optional({ values: "null" })
        .isIn(["Two-wheeler", "Four-wheeler"])
        .withMessage("Vehicle type must be Two-wheeler or Four-wheeler."),

    body("fuelType")
        .optional({ values: "null" })
        .isIn(["Petrol", "Diesel"])
        .withMessage("Fuel type must be Petrol or Diesel."),

    body("vehicleMileage")
        .optional({ values: "null" })
        .custom((value) => {
            if (value === "") return true;
            const num = Number(value);
            if (!Number.isFinite(num) || num <= 0) {
                throw new Error("Vehicle mileage must be a positive number.");
            }
            return true;
        }),

    body("vehicleNumber")
        .optional({ values: "falsy" })
        .isString()
        .withMessage("Vehicle number must be a string.")
        .trim(),

    body("fuelCostEstimate")
        .optional({ values: "null" })
        .isFloat({ min: 0 })
        .withMessage("Fuel cost estimate must be a non-negative number."),

    body("description")
        .optional({ values: "falsy" })
        .isString()
        .withMessage("Description must be a string.")
        .trim()
        .isLength({ max: 500 })
        .withMessage("Description cannot exceed 500 characters.")

];


// ==========================================
// FIND RIDES SEARCH VALIDATION
// ==========================================

export const searchRidesValidator = [

    query("source")
        .trim()
        .notEmpty()
        .withMessage("Starting location is required."),

    query("destination")
        .trim()
        .notEmpty()
        .withMessage("Destination is required.")
        .custom((destination, { req }) => {
            const source = req.query.source;

            if (
                typeof source === "string" &&
                destination.toLowerCase() === source.toLowerCase()
            ) {
                throw new Error(
                    "Starting location and destination cannot be the same."
                );
            }

            return true;
        }),

    query("date")
        .notEmpty()
        .withMessage("Travel date is required.")
        .matches(/^\d{4}-\d{2}-\d{2}$/)
        .withMessage("Travel date must be in YYYY-MM-DD format.")
        .custom((date) => {
            const parsedDate = new Date(`${date}T00:00:00.000Z`);

            if (
                Number.isNaN(parsedDate.getTime()) ||
                parsedDate.toISOString().slice(0, 10) !== date
            ) {
                throw new Error("Please provide a valid travel date.");
            }

            return true;
        }),

    query("departureTime")
        .optional()
        .isString()
        .bail()
        .matches(/^([01]\d|2[0-3]):[0-5]\d$/)
        .withMessage("Departure time must be in HH:MM format."),

    query("minSeats")
        .optional()
        .matches(/^[1-7]$/)
        .withMessage("Minimum available seats must be between 1 and 7."),

    query("vehicle")
        .optional()
        .isIn(["Car", "Bike", "Other"])
        .withMessage("Vehicle must be Car, Bike or Other.")

];
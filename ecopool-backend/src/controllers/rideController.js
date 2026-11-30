import Ride from "../models/Ride.js";
import LicenseVerification from "../models/LicenseVerification.js";

// ==========================================
// CREATE A NEW RIDE
// ==========================================

export const createRide = async (req, res, next) => {

    try {

        // 1. Identify the authenticated user
        const userId = req.user.userId;

        // 2. Check whether the user has submitted a driving license
        const license = await LicenseVerification.findOne({
            user: userId,
            status: "SUBMITTED"
        });

        if (!license) {
            return res.status(403).json({
                success: false,
                message: "Please submit your driving license before publishing a ride."
            });
        }

        // 3. Extract permitted ride details
        const {
            source,
            destination,
            date,
            time,
            totalSeats,
            vehicle,
            vehicleNumber,
            fuelCostEstimate,
            description
        } = req.body;

        // 4. Combine date and time to validate departure datetime
        const departureDateTime = new Date(date);

        const [hours, minutes] = time.split(":");

        departureDateTime.setHours(
            Number(hours),
            Number(minutes),
            0,
            0
        );

        if (departureDateTime <= new Date()) {
            return res.status(400).json({
                success: false,
                message: "Departure date and time must be in the future."
            });
        }

        // 5. Create the ride
        const ride = await Ride.create({

            publisher: userId,

            source,
            destination,
            date,
            time,

            totalSeats: Number(totalSeats),
            availableSeats: Number(totalSeats),

            vehicle,
            vehicleNumber,
            fuelCostEstimate: Number(fuelCostEstimate),
            description,

            status: "ACTIVE"

        });

        // 6. Return successful response
        return res.status(201).json({
            success: true,
            message: "Ride published successfully.",
            ride
        });

    } catch (error) {

        next(error);

    }

};
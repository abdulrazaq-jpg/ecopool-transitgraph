
import mongoose from "mongoose";
import Ride from "../models/Ride.js";
import LicenseVerification from "../models/LicenseVerification.js";
import RideRequest from "../models/RideRequest.js";
import Notification from "../models/Notification.js";

const hasRideDeparted = (ride) => {
    if (!ride?.date || !ride?.time) return true;

    const departure = new Date(ride.date);
    const [hours, minutes] = String(ride.time).split(":");

    departure.setHours(
        Number(hours),
        Number(minutes),
        0,
        0
    );

    return Number.isNaN(departure.getTime()) || departure <= new Date();
};

// ==========================================
// CREATE A NEW RIDE
// ==========================================

export const createRide = async (req, res, next) => {
    try {
        const userId = req.user.userId;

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

        return res.status(201).json({
            success: true,
            message: "Ride published successfully.",
            ride
        });

    } catch (error) {
        next(error);
    }
};


// ==========================================
// SEARCH AVAILABLE RIDES
// ==========================================

export const searchRides = async (req, res, next) => {
    try {
        const userId = req.user.userId;

        const {
            source,
            destination,
            date,
            minSeats,
            vehicle
        } = req.query;

        if (
            typeof source !== "string" ||
            !source.trim() ||
            typeof destination !== "string" ||
            !destination.trim() ||
            typeof date !== "string" ||
            !date.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Starting location, destination and travel date are required."
            });
        }

        if (
            source.trim().toLowerCase() ===
            destination.trim().toLowerCase()
        ) {
            return res.status(400).json({
                success: false,
                message: "Starting location and destination cannot be the same."
            });
        }

        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            return res.status(400).json({
                success: false,
                message: "Invalid travel date format. Use YYYY-MM-DD."
            });
        }

        const startDate = new Date(`${date}T00:00:00.000Z`);

        if (
            Number.isNaN(startDate.getTime()) ||
            startDate.toISOString().slice(0, 10) !== date
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid travel date."
            });
        }

        const endDate = new Date(startDate);
        endDate.setUTCDate(endDate.getUTCDate() + 1);

        if (
            minSeats !== undefined &&
            !/^[1-7]$/.test(String(minSeats))
        ) {
            return res.status(400).json({
                success: false,
                message: "Minimum available seats must be between 1 and 7."
            });
        }

        if (
            vehicle &&
            !["Car", "Bike", "Other"].includes(vehicle)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid vehicle type."
            });
        }

        const escapeRegex = (value) => {
            return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        };

        const searchQuery = {
            status: "ACTIVE",
            availableSeats: {
                $gt: 0,
                ...(minSeats !== undefined
                    ? { $gte: Number(minSeats) }
                    : {})
            },
            publisher: {
                $ne: userId
            },
            date: {
                $gte: startDate,
                $lt: endDate
            },
            source: {
                $regex: escapeRegex(source.trim()),
                $options: "i"
            },
            destination: {
                $regex: escapeRegex(destination.trim()),
                $options: "i"
            }
        };

        if (vehicle) {
            searchQuery.vehicle = vehicle;
        }

        let rides = await Ride.find(searchQuery)
            .populate("publisher", "fullName")
            .sort({ date: 1, time: 1 });

        const now = new Date();

        rides = rides.filter((ride) => {
            const departureDateTime = new Date(ride.date);
            const [hours, minutes] = ride.time.split(":");

            departureDateTime.setHours(
                Number(hours),
                Number(minutes),
                0,
                0
            );

            return departureDateTime > now;
        });

        return res.status(200).json({
            success: true,
            count: rides.length,
            rides
        });

    } catch (error) {
        next(error);
    }
};


// ==========================================
// GET ALL AVAILABLE RIDES FOR DASHBOARD
// ==========================================

export const getAvailableRides = async (req, res, next) => {
    try {
        const userId = req.user.userId;

        let rides = await Ride.find({
            status: "ACTIVE",
            availableSeats: { $gt: 0 },
            publisher: { $ne: userId }
        })
            .populate("publisher", "fullName")
            .sort({ date: 1, time: 1 });

        const now = new Date();

        rides = rides.filter((ride) => {
            const departureDateTime = new Date(ride.date);
            const [hours, minutes] = ride.time.split(":");

            departureDateTime.setHours(
                Number(hours),
                Number(minutes),
                0,
                0
            );

            return departureDateTime > now;
        });

        return res.status(200).json({
            success: true,
            count: rides.length,
            rides
        });

    } catch (error) {
        next(error);
    }
};


// ==========================================
// GET RIDE DETAILS BY ID
// ==========================================

export const getRideById = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid ride ID."
            });
        }

        const ride = await Ride.findById(id)
            .populate("publisher", "fullName");

        if (!ride) {
            return res.status(404).json({
                success: false,
                message: "Ride not found."
            });
        }

        return res.status(200).json({
            success: true,
            ride
        });

    } catch (error) {
        next(error);
    }
};


// ==========================================
// GET RIDES PUBLISHED BY LOGGED-IN USER
// ==========================================

export const getMyPublishedRides = async (req, res, next) => {
    try {
        const userId = req.user.userId;

        const rides = await Ride.find({
            publisher: userId
        }).sort({ date: -1, time: -1 });

        const rideIds = rides.map((ride) => ride._id);

        const requestCounts = await RideRequest.aggregate([
            {
                $match: {
                    ride: { $in: rideIds }
                }
            },
            {
                $group: {
                    _id: "$ride",
                    totalRequests: {
                        $sum: 1
                    },
                    pendingRequests: {
                        $sum: {
                            $cond: [
                                { $eq: ["$status", "PENDING"] },
                                1,
                                0
                            ]
                        }
                    }
                }
            }
        ]);

        const countMap = new Map(
            requestCounts.map((item) => [
                item._id.toString(),
                item
            ])
        );

        const ridesWithCounts = rides.map((ride) => {
            const counts = countMap.get(ride._id.toString());

            return {
                ...ride.toObject(),
                requestCount: counts?.totalRequests || 0,
                pendingRequestCount: counts?.pendingRequests || 0
            };
        });

        return res.status(200).json({
            success: true,
            count: ridesWithCounts.length,
            rides: ridesWithCounts
        });

    } catch (error) {
        next(error);
    }
};


// ==========================================
// HOST: UPDATE A PUBLISHED RIDE
// ==========================================

export const updateRide = async (req, res, next) => {
    try {
        const userId = req.user.userId;
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid ride ID."
            });
        }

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

        if (
            typeof source !== "string" || !source.trim() ||
            typeof destination !== "string" || !destination.trim() ||
            !date || !time || totalSeats === undefined ||
            !vehicle || fuelCostEstimate === undefined
        ) {
            return res.status(400).json({
                success: false,
                message: "Please provide all required ride details."
            });
        }

        if (
            source.trim().toLowerCase() ===
            destination.trim().toLowerCase()
        ) {
            return res.status(400).json({
                success: false,
                message: "Starting point and destination cannot be the same."
            });
        }

        const updatedDate = new Date(date);

        if (Number.isNaN(updatedDate.getTime())) {
            return res.status(400).json({
                success: false,
                message: "Invalid travel date."
            });
        }

        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
            return res.status(400).json({
                success: false,
                message: "Invalid departure time."
            });
        }

        const [hours, minutes] = time.split(":");

        const departureDateTime = new Date(updatedDate);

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

        if (!["Car", "Bike", "Other"].includes(vehicle)) {
            return res.status(400).json({
                success: false,
                message: "Invalid vehicle type."
            });
        }

        const seats = Number(totalSeats);

        if (
            !Number.isInteger(seats) ||
            seats < 1 ||
            seats > 7 ||
            (vehicle === "Bike" && seats > 1)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid number of passenger seats."
            });
        }

        const fuelCost = Number(fuelCostEstimate);

        if (!Number.isFinite(fuelCost) || fuelCost < 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid estimated fuel cost."
            });
        }

        if (
            description !== undefined &&
            (
                typeof description !== "string" ||
                description.length > 500
            )
        ) {
            return res.status(400).json({
                success: false,
                message: "Description cannot exceed 500 characters."
            });
        }

        const ride = await Ride.findById(id);

        if (!ride) {
            return res.status(404).json({
                success: false,
                message: "Ride not found."
            });
        }

        if (ride.publisher.toString() !== userId) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to edit this ride."
            });
        }

        if (ride.status !== "ACTIVE") {
            return res.status(409).json({
                success: false,
                message: "Only active rides can be edited."
            });
        }

        if (hasRideDeparted(ride)) {
            return res.status(400).json({
                success: false,
                message: "Past rides cannot be edited."
            });
        }

        const occupiedSeats =
            ride.totalSeats - ride.availableSeats;

        if (seats < occupiedSeats) {
            return res.status(400).json({
                success: false,
                message: `At least ${occupiedSeats} passenger seats are already occupied.`
            });
        }

        ride.source = source.trim();
        ride.destination = destination.trim();
        ride.date = updatedDate;
        ride.time = time;
        ride.totalSeats = seats;
        ride.availableSeats = seats - occupiedSeats;
        ride.vehicle = vehicle;
        ride.vehicleNumber = vehicleNumber?.trim() || "";
        ride.fuelCostEstimate = fuelCost;
        ride.description = description?.trim() || "";

        await ride.save();

        return res.status(200).json({
            success: true,
            message: "Ride updated successfully.",
            ride
        });

    } catch (error) {
        next(error);
    }
};


// ==========================================
// HOST: CANCEL A PUBLISHED RIDE
// ==========================================

export const cancelRide = async (req, res, next) => {
    const session = await mongoose.startSession();

    try {
        const userId = req.user.userId;
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid ride ID."
            });
        }

        await session.withTransaction(async () => {

            const ride = await Ride.findById(id).session(session);

            if (!ride) {
                const error = new Error("Ride not found.");
                error.statusCode = 404;
                throw error;
            }

            if (ride.publisher.toString() !== userId) {
                const error = new Error(
                    "You are not authorized to cancel this ride."
                );
                error.statusCode = 403;
                throw error;
            }

            if (ride.status !== "ACTIVE") {
                const error = new Error(
                    "Only active rides can be cancelled."
                );
                error.statusCode = 409;
                throw error;
            }

            const affectedRequests = await RideRequest.find({
                ride: ride._id,
                status: {
                    $in: ["PENDING", "ACCEPTED"]
                }
            }).session(session);

            await RideRequest.updateMany(
                {
                    ride: ride._id,
                    status: {
                        $in: ["PENDING", "ACCEPTED"]
                    }
                },
                {
                    $set: {
                        status: "CANCELLED",
                        respondedAt: new Date()
                    }
                },
                { session }
            );

            ride.status = "CANCELLED";

            await ride.save({ session });

            if (affectedRequests.length > 0) {
                const notifications = affectedRequests.map((request) => ({
                    recipient: request.passenger,
                    sender: userId,
                    title: "Ride Cancelled",
                    message: request.status === "ACCEPTED"
                        ? "The host has cancelled the ride you were accepted for."
                        : "The host has cancelled the ride you requested to join.",
                    type: "RIDE_CANCELLED",
                    ride: ride._id,
                    rideRequest: request._id
                }));

                await Notification.create(
                    notifications,
                    {
                        session,
                        ordered: true
                    }
                );
            }
        });

        return res.status(200).json({
            success: true,
            message: "Ride cancelled successfully."
        });

    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message
            });
        }

        next(error);

    } finally {
        await session.endSession();
    }
};

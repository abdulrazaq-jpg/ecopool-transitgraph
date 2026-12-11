
import mongoose from "mongoose";
import Ride from "../models/Ride.js";
import LicenseVerification from "../models/LicenseVerification.js";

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

        return res.status(200).json({
            success: true,
            count: rides.length,
            rides
        });

    } catch (error) {
        next(error);
    }
};


import mongoose from "mongoose";
import Ride from "../models/Ride.js";
import User from "../models/User.js";
import LicenseVerification from "../models/LicenseVerification.js";
import RideRequest from "../models/RideRequest.js";
import Notification from "../models/Notification.js";
import { calculateDrivingRoute } from "../services/routeService.js";
import {
    VALID_VEHICLE_TYPES,
    VALID_FUEL_TYPES,
    getMileageDefaults,
    resolveVehicleMileage,
    getFuelPrice,
    calculateFuelCosts,
    calculatePerPersonShare,
    enrichRideWithFuelShare
} from "../services/fuelService.js";

export const getAcceptedPassengerCount = async (rideId, session = null) => {
    const query = RideRequest.distinct("passenger", {
        ride: rideId,
        status: "ACCEPTED"
    });
    if (session) {
        query.session(session);
    }
    const passengers = await query;
    return passengers.length;
};

export const getAcceptedPassengerCountMap = async (rideIds) => {
    if (!rideIds || rideIds.length === 0) {
        return new Map();
    }

    const rows = await RideRequest.aggregate([
        {
            $match: {
                ride: { $in: rideIds },
                status: "ACCEPTED"
            }
        },
        {
            $group: {
                _id: "$ride",
                acceptedPassengers: { $addToSet: "$passenger" }
            }
        },
        {
            $project: {
                _id: 1,
                acceptedCount: { $size: "$acceptedPassengers" }
            }
        }
    ]);

    return new Map(rows.map((row) => [row._id.toString(), row.acceptedCount]));
};

const inferVehicleType = (vehicle, vehicleType) => {
    if (vehicleType !== undefined && vehicleType !== null && vehicleType !== "") {
        return vehicleType;
    }
    return vehicle === "Bike" ? "Two-wheeler" : "Four-wheeler";
};

const ONE_HOUR_MS = 60 * 60 * 1000;

// Get other publishers in the authenticated user's community.
const getCommunityPublisherIds = async (user) => {
    if (!["Student", "Faculty"].includes(user.accountType)) {
        const error = new Error("Invalid user account type.");
        error.statusCode = 403;
        throw error;
    }

    return User.distinct("_id", {
        accountType: user.accountType,
        _id: { $ne: user.userId }
    });
};

const getRideDepartureDateTime = (ride) => {
    if (!ride?.date || !ride?.time) return null;

    const parsedDate = new Date(ride.date);
    if (Number.isNaN(parsedDate.getTime())) return null;

    const datePart = parsedDate.toISOString().slice(0, 10);
    const [year, month, day] = datePart.split("-").map(Number);

    const timeMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(ride.time).trim());
    if (!timeMatch) return null;

    const hours = Number(timeMatch[1]);
    const minutes = Number(timeMatch[2]);

    const departure = new Date(year, month - 1, day, hours, minutes, 0, 0);
    return Number.isNaN(departure.getTime()) ? null : departure;
};

const hasRideDeparted = (ride) => {
    const departure = getRideDepartureDateTime(ride);
    return !departure || departure <= new Date();
};

// ==========================================
// GET DEFAULT MILEAGES
// ==========================================

export const getMileageDefaultsController = async (req, res, next) => {
    try {
        const defaults = await getMileageDefaults();

        return res.status(200).json({
            success: true,
            defaults
        });
    } catch (error) {
        next(error);
    }
};


// ==========================================
// PREVIEW FUEL COST ESTIMATE
// ==========================================

export const estimateFuelCostController = async (req, res, next) => {
    try {
        const {
            source,
            destination,
            vehicle,
            vehicleType,
            fuelType,
            vehicleMileage,
            rideId
        } = req.body;

        const resolvedVehicleType = inferVehicleType(vehicle, vehicleType);
        const resolvedFuelType = fuelType || "Petrol";

        if (!VALID_VEHICLE_TYPES.includes(resolvedVehicleType)) {
            return res.status(400).json({
                success: false,
                message: "Vehicle type must be Two-wheeler or Four-wheeler."
            });
        }

        if (!VALID_FUEL_TYPES.includes(resolvedFuelType)) {
            return res.status(400).json({
                success: false,
                message: "Fuel type must be Petrol or Diesel."
            });
        }

        const resolvedMileage = await resolveVehicleMileage(
            resolvedVehicleType,
            vehicleMileage
        );

        const route = await calculateDrivingRoute(source, destination);

        const fuelSnapshot = await getFuelPrice({
            fuelType: resolvedFuelType,
            city: route.sourceLocation?.city,
            state: route.sourceLocation?.state
        });

        const acceptedPassengerCount =
            rideId && mongoose.Types.ObjectId.isValid(rideId)
                ? await getAcceptedPassengerCount(rideId)
                : 0;

        const { totalFuelCostEstimate, fuelCostPerPerson } = calculateFuelCosts({
            distanceKm: route.distanceKm,
            vehicleMileage: resolvedMileage,
            fuelPricePerLitre: fuelSnapshot.fuelPricePerLitre,
            acceptedPassengerCount
        });

        return res.status(200).json({
            success: true,
            distanceKm: route.distanceKm,
            estimatedDurationMinutes: route.estimatedDurationMinutes,
            vehicleType: resolvedVehicleType,
            fuelType: resolvedFuelType,
            vehicleMileage: resolvedMileage,
            fuelPricePerLitre: fuelSnapshot.fuelPricePerLitre,
            fuelPriceLocation: fuelSnapshot.fuelPriceLocation,
            fuelPriceUpdatedAt: fuelSnapshot.fuelPriceUpdatedAt,
            totalFuelCostEstimate,
            fuelCostPerPerson
        });

    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message
            });
        }

        next(error);
    }
};


// ==========================================
// PREVIEW DRIVING ROUTE (DISTANCE & DURATION)
// ==========================================

export const previewRoute = async (req, res, next) => {
    try {
        const { source, destination } = req.body;

        const route = await calculateDrivingRoute(source, destination);

        return res.status(200).json({
            success: true,
            distanceKm: route.distanceKm,
            estimatedDurationMinutes: route.estimatedDurationMinutes
        });

    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message
            });
        }

        next(error);
    }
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
            vehicleType,
            fuelType,
            vehicleMileage,
            vehicleNumber,
            description
        } = req.body;

        const resolvedVehicleType = inferVehicleType(vehicle, vehicleType);
        const resolvedFuelType = fuelType || "Petrol";

        if (!VALID_VEHICLE_TYPES.includes(resolvedVehicleType)) {
            return res.status(400).json({
                success: false,
                message: "Vehicle type must be Two-wheeler or Four-wheeler."
            });
        }

        if (!VALID_FUEL_TYPES.includes(resolvedFuelType)) {
            return res.status(400).json({
                success: false,
                message: "Fuel type must be Petrol or Diesel."
            });
        }

        const resolvedMileage = await resolveVehicleMileage(
            resolvedVehicleType,
            vehicleMileage
        );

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

        const route = await calculateDrivingRoute(source, destination);

        const fuelSnapshot = await getFuelPrice({
            fuelType: resolvedFuelType,
            city: route.sourceLocation?.city,
            state: route.sourceLocation?.state
        });

        const acceptedPassengerCount = 0;

        const { totalFuelCostEstimate, fuelCostPerPerson } = calculateFuelCosts({
            distanceKm: route.distanceKm,
            vehicleMileage: resolvedMileage,
            fuelPricePerLitre: fuelSnapshot.fuelPricePerLitre,
            acceptedPassengerCount
        });

        const ride = await Ride.create({
            publisher: userId,
            source,
            destination,
            date,
            time,
            totalSeats: Number(totalSeats),
            availableSeats: Number(totalSeats),
            vehicle,
            vehicleType: resolvedVehicleType,
            fuelType: resolvedFuelType,
            vehicleMileage: resolvedMileage,
            vehicleNumber,
            distanceKm: route.distanceKm,
            estimatedDurationMinutes: route.estimatedDurationMinutes,
            fuelPricePerLitre: fuelSnapshot.fuelPricePerLitre,
            fuelPriceLocation: fuelSnapshot.fuelPriceLocation,
            fuelPriceUpdatedAt: fuelSnapshot.fuelPriceUpdatedAt,
            totalFuelCostEstimate,
            fuelCostPerPerson,
            fuelCostEstimate: totalFuelCostEstimate,
            description,
            status: "ACTIVE"
        });

        return res.status(201).json({
            success: true,
            message: "Ride published successfully.",
            ride
        });

    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message
            });
        }

        next(error);
    }
};


// ==========================================
// RIDE DISCOVERY DEPARTURE ELIGIBILITY
// ==========================================

const isUpcomingDiscoveryRide = (ride) => {
    if (!ride?.date || !ride?.time) {
        return false;
    }

    const parsedDate = new Date(ride.date);

    if (Number.isNaN(parsedDate.getTime())) {
        return false;
    }

    const datePart = parsedDate.toISOString().slice(0, 10);
    const time = String(ride.time).trim();

    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
        return false;
    }

    // EcoPool travel dates and times use Indian Standard Time.
    const departure = new Date(
        `${datePart}T${time}:00+05:30`
    );

    return (
        !Number.isNaN(departure.getTime()) &&
        departure.getTime() > Date.now()
    );
};


// ==========================================
// SEARCH AVAILABLE RIDES
// ==========================================

export const searchRides = async (req, res, next) => {
    try {
        const communityPublisherIds =
            await getCommunityPublisherIds(req.user);

        const {
            source,
            destination,
            date,
            departureTime,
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
                message:
                    "Starting location, destination and travel date are required."
            });
        }

        if (
            source.trim().toLowerCase() ===
            destination.trim().toLowerCase()
        ) {
            return res.status(400).json({
                success: false,
                message:
                    "Starting location and destination cannot be the same."
            });
        }

        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            return res.status(400).json({
                success: false,
                message:
                    "Invalid travel date format. Use YYYY-MM-DD."
            });
        }

        const startDate = new Date(
            `${date}T00:00:00.000Z`
        );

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

        // Optional departure time validation
        if (
            departureTime !== undefined &&
            (
                typeof departureTime !== "string" ||
                !/^([01]\d|2[0-3]):[0-5]\d$/.test(
                    departureTime
                )
            )
        ) {
            return res.status(400).json({
                success: false,
                message:
                    "Departure time must be in HH:MM format."
            });
        }

        if (
            minSeats !== undefined &&
            !/^[1-7]$/.test(String(minSeats))
        ) {
            return res.status(400).json({
                success: false,
                message:
                    "Minimum available seats must be between 1 and 7."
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
            return value.replace(
                /[.*+?^${}()|[\]\\]/g,
                "\\$&"
            );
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
                $in: communityPublisherIds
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

        // Optional vehicle filter
        if (vehicle) {
            searchQuery.vehicle = vehicle;
        }

        // Optional exact departure time filter
        if (departureTime !== undefined) {
            searchQuery.time = departureTime;
        }

        let rides = await Ride.find(searchQuery)
            .populate("publisher", "fullName")
            .sort({ date: 1, time: 1 });

        // Exclude departed rides using IST
        rides = rides.filter(isUpcomingDiscoveryRide);

        const acceptedCountMap =
            await getAcceptedPassengerCountMap(
                rides.map((ride) => ride._id)
            );

        const enrichedRides = rides.map((ride) =>
            enrichRideWithFuelShare(
                ride,
                acceptedCountMap.get(
                    ride._id.toString()
                ) || 0
            )
        );

        return res.status(200).json({
            success: true,
            count: enrichedRides.length,
            rides: enrichedRides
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
        const communityPublisherIds =
            await getCommunityPublisherIds(req.user);

        let rides = await Ride.find({
            status: "ACTIVE",

            availableSeats: {
                $gt: 0
            },

            publisher: {
                $in: communityPublisherIds
            }
        })
            .populate("publisher", "fullName")
            .sort({ date: 1, time: 1 });

        // Exclude departed rides using IST
        rides = rides.filter(isUpcomingDiscoveryRide);

        const acceptedCountMap =
            await getAcceptedPassengerCountMap(
                rides.map((ride) => ride._id)
            );

        const enrichedRides = rides.map((ride) =>
            enrichRideWithFuelShare(
                ride,
                acceptedCountMap.get(
                    ride._id.toString()
                ) || 0
            )
        );

        return res.status(200).json({
            success: true,
            count: enrichedRides.length,
            rides: enrichedRides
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
            .populate("publisher", "fullName accountType");

        if (!ride || !ride.publisher) {
            return res.status(404).json({
                success: false,
                message: "Ride not found."
            });
        }

        if (ride.publisher.accountType !== req.user.accountType) {
            return res.status(403).json({
                success: false,
                message: "You cannot access rides from another community."
            });
        }

        const acceptedPassengerCount = await getAcceptedPassengerCount(ride._id);
        const enrichedRide = enrichRideWithFuelShare(ride, acceptedPassengerCount);

        return res.status(200).json({
            success: true,
            ride: enrichedRide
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
                    },
                    acceptedPassengers: {
                        $addToSet: {
                            $cond: [
                                { $eq: ["$status", "ACCEPTED"] },
                                "$passenger",
                                "$$REMOVE"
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
            const acceptedCount = counts?.acceptedPassengers?.length || 0;

            return {
                ...enrichRideWithFuelShare(ride, acceptedCount),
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
            vehicleType,
            fuelType,
            vehicleMileage,
            vehicleNumber,
            fuelCostEstimate,
            description
        } = req.body;

        if (
            typeof source !== "string" || !source.trim() ||
            typeof destination !== "string" || !destination.trim() ||
            !date || !time || totalSeats === undefined || !vehicle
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

        let fuelCost = 0;
        if (fuelCostEstimate !== undefined && fuelCostEstimate !== null && fuelCostEstimate !== "") {
            fuelCost = Number(fuelCostEstimate);
            if (!Number.isFinite(fuelCost) || fuelCost < 0) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid estimated fuel cost."
                });
            }
        }

        const hasVehicleTypeField =
            vehicleType !== undefined && vehicleType !== null && vehicleType !== "";
        const hasFuelTypeField =
            fuelType !== undefined && fuelType !== null && fuelType !== "";
        const hasCustomMileageField =
            vehicleMileage !== undefined && vehicleMileage !== null && vehicleMileage !== "";

        if (hasVehicleTypeField && !VALID_VEHICLE_TYPES.includes(vehicleType)) {
            return res.status(400).json({
                success: false,
                message: "Vehicle type must be Two-wheeler or Four-wheeler."
            });
        }

        if (hasFuelTypeField && !VALID_FUEL_TYPES.includes(fuelType)) {
            return res.status(400).json({
                success: false,
                message: "Fuel type must be Petrol or Diesel."
            });
        }

        if (hasCustomMileageField) {
            const parsedMileage = Number(vehicleMileage);
            if (!Number.isFinite(parsedMileage) || parsedMileage <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Vehicle mileage must be a positive number."
                });
            }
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

        const trimmedSource = source.trim();
        const trimmedDestination = destination.trim();

        const resolvedVehicleType = hasVehicleTypeField
            ? vehicleType
            : (ride.vehicleType || inferVehicleType(vehicle, null));
        const resolvedFuelType = hasFuelTypeField
            ? fuelType
            : (ride.fuelType || "Petrol");

        const locationsChanged =
            trimmedSource.toLowerCase() !== ride.source.trim().toLowerCase() ||
            trimmedDestination.toLowerCase() !== ride.destination.trim().toLowerCase();

        const vehicleTypeChanged = resolvedVehicleType !== ride.vehicleType;
        const fuelTypeChanged = resolvedFuelType !== ride.fuelType;
        const mileageChanged =
            (hasCustomMileageField && Number(Number(vehicleMileage).toFixed(2)) !== ride.vehicleMileage) ||
            (vehicleTypeChanged && !hasCustomMileageField);

        const missingRouteOrFuelSnapshot =
            ride.distanceKm === null ||
            ride.distanceKm === undefined ||
            ride.fuelPricePerLitre === null ||
            ride.fuelPricePerLitre === undefined ||
            ride.totalFuelCostEstimate === null ||
            ride.totalFuelCostEstimate === undefined;

        const acceptedPassengerCount = await getAcceptedPassengerCount(ride._id);

        let routeResult = null;

        if (locationsChanged || ride.distanceKm === null || ride.distanceKm === undefined) {
            routeResult = await calculateDrivingRoute(trimmedSource, trimmedDestination);
            ride.distanceKm = routeResult.distanceKm;
            ride.estimatedDurationMinutes = routeResult.estimatedDurationMinutes;
        }

        const resolvedMileage = hasCustomMileageField
            ? await resolveVehicleMileage(resolvedVehicleType, vehicleMileage)
            : (vehicleTypeChanged || !ride.vehicleMileage)
                ? await resolveVehicleMileage(resolvedVehicleType, null)
                : ride.vehicleMileage;

        if (locationsChanged || fuelTypeChanged || ride.fuelPricePerLitre === null || ride.fuelPricePerLitre === undefined) {
            const locationMeta = routeResult
                ? routeResult.sourceLocation
                : (await calculateDrivingRoute(trimmedSource, trimmedDestination)).sourceLocation;

            const fuelSnapshot = await getFuelPrice({
                fuelType: resolvedFuelType,
                city: locationMeta?.city,
                state: locationMeta?.state
            });

            ride.fuelPricePerLitre = fuelSnapshot.fuelPricePerLitre;
            ride.fuelPriceLocation = fuelSnapshot.fuelPriceLocation;
            ride.fuelPriceUpdatedAt = fuelSnapshot.fuelPriceUpdatedAt;
        }

        if (
            locationsChanged ||
            vehicleTypeChanged ||
            fuelTypeChanged ||
            mileageChanged ||
            missingRouteOrFuelSnapshot
        ) {
            const { totalFuelCostEstimate, fuelCostPerPerson } = calculateFuelCosts({
                distanceKm: ride.distanceKm,
                vehicleMileage: resolvedMileage,
                fuelPricePerLitre: ride.fuelPricePerLitre,
                acceptedPassengerCount
            });

            ride.totalFuelCostEstimate = totalFuelCostEstimate;
            ride.fuelCostPerPerson = fuelCostPerPerson;
            ride.fuelCostEstimate = totalFuelCostEstimate;
        } else {
            const hasManualFuelCost =
                fuelCostEstimate !== undefined &&
                fuelCostEstimate !== null &&
                fuelCostEstimate !== "";

            const nextTotalFuelCost = hasManualFuelCost
                ? Number(fuelCost.toFixed(2))
                : (ride.totalFuelCostEstimate ?? ride.fuelCostEstimate ?? fuelCost);

            ride.totalFuelCostEstimate = nextTotalFuelCost;
            ride.fuelCostPerPerson = calculatePerPersonShare(
                nextTotalFuelCost,
                acceptedPassengerCount
            );
            ride.fuelCostEstimate = nextTotalFuelCost;
        }

        ride.source = trimmedSource;
        ride.destination = trimmedDestination;
        ride.date = updatedDate;
        ride.time = time;
        ride.totalSeats = seats;
        ride.availableSeats = seats - occupiedSeats;
        ride.vehicle = vehicle;
        ride.vehicleType = resolvedVehicleType;
        ride.fuelType = resolvedFuelType;
        ride.vehicleMileage = resolvedMileage;
        ride.vehicleNumber = vehicleNumber?.trim() || "";
        ride.description = description?.trim() || "";

        await ride.save();

        return res.status(200).json({
            success: true,
            message: "Ride updated successfully.",
            ride
        });

    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message
            });
        }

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

            const departureDateTime = getRideDepartureDateTime(ride);
            const remainingMs = departureDateTime
                ? departureDateTime.getTime() - Date.now()
                : -1;

            if (remainingMs <= 0) {
                const error = new Error(
                    "This ride has already departed and cannot be cancelled."
                );
                error.statusCode = 400;
                throw error;
            }

            if (remainingMs <= ONE_HOUR_MS) {
                const error = new Error(
                    "Rides cannot be cancelled within 1 hour of departure."
                );
                error.statusCode = 400;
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

            const totalCost = ride.totalFuelCostEstimate ?? ride.fuelCostEstimate;
            if (
                totalCost !== null &&
                totalCost !== undefined
            ) {
                ride.fuelCostPerPerson = calculatePerPersonShare(
                    totalCost,
                    0
                );
            }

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

import mongoose from "mongoose";
import Ride from "../models/Ride.js";
import User from "../models/User.js";
import RideRequest from "../models/RideRequest.js";
import Notification from "../models/Notification.js";

import {
    calculatePerPersonShare,
    enrichRideWithFuelShare
} from "../services/fuelService.js";

import {
    getAcceptedPassengerCount,
    getAcceptedPassengerCountMap
} from "./rideController.js";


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

    return Number.isNaN(departure.getTime()) ||
        departure <= new Date();
};


// ==========================================
// PASSENGER: SEND REQUEST TO JOIN A RIDE
// ==========================================

export const createRideRequest = async (req, res, next) => {
    try {
        const userId = req.user.userId;
        const { id } = req.params;

        // 1. Validate ride ID
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid ride ID."
            });
        }

        // 2. Find the ride
        const ride = await Ride.findById(id);

        if (!ride) {
            return res.status(404).json({
                success: false,
                message: "Ride not found."
            });
        }

        // 3. Prevent requesting your own ride
        if (ride.publisher.toString() === userId) {
            return res.status(403).json({
                success: false,
                message: "You cannot request to join your own ride."
            });
        }

        // 4. Verify community-based access
        const publisher = await User.findById(ride.publisher)
            .select("accountType");

        if (!publisher) {
            return res.status(404).json({
                success: false,
                message: "Ride host not found."
            });
        }

        if (publisher.accountType !== req.user.accountType) {
            return res.status(403).json({
                success: false,
                message: "You cannot request rides from another community."
            });
        }

        // 5. Check ride availability
        if (ride.status !== "ACTIVE") {
            return res.status(400).json({
                success: false,
                message: "This ride is no longer active."
            });
        }

        if (hasRideDeparted(ride)) {
            return res.status(400).json({
                success: false,
                message: "This ride has already departed and can no longer receive requests."
            });
        }

        if (ride.availableSeats <= 0) {
            return res.status(400).json({
                success: false,
                message: "No available seats left for this ride."
            });
        }

        // 6. Check for an existing pending or accepted request
        const existingRequest = await RideRequest.findOne({
            ride: id,
            passenger: userId,
            status: {
                $in: ["PENDING", "ACCEPTED"]
            }
        });

        if (existingRequest) {
            return res.status(409).json({
                success: false,
                message: existingRequest.status === "ACCEPTED"
                    ? "Your request for this ride has already been accepted."
                    : "You have already requested to join this ride."
            });
        }

        // 7. Save request in MongoDB
        const newRequest = await RideRequest.create({
            ride: id,
            passenger: userId
        });

        // 8. Notify the ride host
        await Notification.create({
            recipient: ride.publisher,
            sender: userId,
            title: "New Ride Request",
            message: "A passenger has requested to join your ride.",
            type: "RIDE_REQUEST",
            ride: ride._id,
            rideRequest: newRequest._id
        });

        return res.status(201).json({
            success: true,
            message: "Ride request submitted successfully!",
            request: newRequest
        });

    } catch (error) {

        // Handle duplicate requests caused by simultaneous submissions
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "You already have an active request for this ride."
            });
        }

        next(error);
    }
};


// ==========================================
// PASSENGER: VIEW MY RIDE REQUESTS
// ==========================================

export const getMyRideRequests = async (req, res, next) => {
    try {
        const userId = req.user.userId;

        const requests = await RideRequest.find({
            passenger: userId
        })
            .populate({
                path: "ride",
                select: "source destination date time vehicle availableSeats totalSeats status publisher totalFuelCostEstimate fuelCostPerPerson fuelCostEstimate distanceKm fuelPricePerLitre fuelPriceLocation",
                populate: {
                    path: "publisher",
                    select: "fullName"
                }
            })
            .sort({
                requestedAt: -1
            });

        const rideIds = requests
            .map((reqItem) => reqItem.ride?._id)
            .filter(Boolean);

        const acceptedCountMap =
            await getAcceptedPassengerCountMap(rideIds);

        const enrichedRequests = requests.map((reqItem) => {

            const reqObj = reqItem.toObject();

            if (reqObj.ride) {

                const acceptedCount =
                    acceptedCountMap.get(
                        reqObj.ride._id.toString()
                    ) || 0;

                reqObj.ride = enrichRideWithFuelShare(
                    reqObj.ride,
                    acceptedCount
                );
            }

            return reqObj;
        });

        return res.status(200).json({
            success: true,
            count: enrichedRequests.length,
            requests: enrichedRequests
        });

    } catch (error) {
        next(error);
    }
};


// ==========================================
// HOST: VIEW REQUESTS FOR MY PUBLISHED RIDES
// ==========================================

export const getHostRideRequests = async (req, res, next) => {
    try {
        const userId = req.user.userId;

        // 1. Find rides published by the logged-in host
        const rides = await Ride.find({
            publisher: userId
        }).select("_id");

        const rideIds = rides.map((ride) => ride._id);

        // 2. Find requests belonging to those rides
        const requests = await RideRequest.find({
            ride: {
                $in: rideIds
            }
        })
            .populate({
                path: "passenger",
                select: "fullName email accountType contactNumber"
            })
            .populate({
                path: "ride",
                select: "source destination date time availableSeats totalSeats status"
            })
            .sort({
                requestedAt: -1
            });

        return res.status(200).json({
            success: true,
            count: requests.length,
            requests
        });

    } catch (error) {
        next(error);
    }
};


// ==========================================
// HOST: ACCEPT OR REJECT A RIDE REQUEST
// ==========================================

export const respondToRideRequest = async (req, res, next) => {

    const session = await mongoose.startSession();

    try {
        const userId = req.user.userId;
        const { requestId } = req.params;
        const { action } = req.body;

        // 1. Validate request ID
        if (!mongoose.Types.ObjectId.isValid(requestId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid request ID."
            });
        }

        // 2. Validate action
        if (!["ACCEPT", "REJECT"].includes(action)) {
            return res.status(400).json({
                success: false,
                message: "Action must be ACCEPT or REJECT."
            });
        }

        let updatedRequest;

        // 3. Use a MongoDB transaction
        await session.withTransaction(async () => {

            const request = await RideRequest.findById(requestId)
                .session(session);

            if (!request) {

                const error = new Error(
                    "Ride request not found."
                );

                error.statusCode = 404;
                throw error;
            }

            // 4. Verify that the logged-in user owns the ride
            const ride = await Ride.findOne({
                _id: request.ride,
                publisher: userId
            }).session(session);

            if (!ride) {

                const error = new Error(
                    "You are not authorized to manage this request."
                );

                error.statusCode = 403;
                throw error;
            }

            // 5. Only pending requests can be handled
            if (request.status !== "PENDING") {

                const error = new Error(
                    "This request has already been processed."
                );

                error.statusCode = 409;
                throw error;
            }

            // 6. Accept or reject
            if (action === "ACCEPT") {

                // Verify that the passenger belongs
                // to the same community as the host.
                const passenger = await User.findById(
                    request.passenger
                )
                    .select("accountType")
                    .session(session);

                if (!passenger) {

                    const error = new Error(
                        "Passenger not found."
                    );

                    error.statusCode = 404;
                    throw error;
                }

                if (
                    passenger.accountType !== req.user.accountType
                ) {

                    const error = new Error(
                        "You cannot accept ride requests from another community."
                    );

                    error.statusCode = 403;
                    throw error;
                }

                // Prevent accepting requests for departed rides
                if (hasRideDeparted(ride)) {

                    const error = new Error(
                        "Cannot accept requests for a ride that has already departed."
                    );

                    error.statusCode = 400;
                    throw error;
                }

                // Only decrement if the ride is active and has seats
                const updatedRide = await Ride.findOneAndUpdate(
                    {
                        _id: ride._id,
                        status: "ACTIVE",
                        availableSeats: {
                            $gt: 0
                        }
                    },
                    {
                        $inc: {
                            availableSeats: -1
                        }
                    },
                    {
                        new: true,
                        session
                    }
                );

                if (!updatedRide) {

                    const error = new Error(
                        "No available seats left or this ride is no longer active."
                    );

                    error.statusCode = 400;
                    throw error;
                }

                request.status = "ACCEPTED";

            } else {

                // Rejection does not change available seats.
                // Existing cross-community requests can be rejected.
                request.status = "REJECTED";
            }

            request.respondedAt = new Date();

            await request.save({
                session
            });

            // Recalculate fuel cost per person after acceptance
            if (action === "ACCEPT") {

                const acceptedCount =
                    await getAcceptedPassengerCount(
                        ride._id,
                        session
                    );

                const updatedRideDoc = await Ride.findById(
                    ride._id
                ).session(session);

                const totalCost =
                    updatedRideDoc?.totalFuelCostEstimate ??
                    updatedRideDoc?.fuelCostEstimate;

                if (
                    updatedRideDoc &&
                    totalCost !== null &&
                    totalCost !== undefined
                ) {

                    updatedRideDoc.totalFuelCostEstimate =
                        totalCost;

                    updatedRideDoc.fuelCostPerPerson =
                        calculatePerPersonShare(
                            totalCost,
                            acceptedCount
                        );

                    await updatedRideDoc.save({
                        session
                    });
                }
            }

            // 7. Create notification for the passenger
            await Notification.create(
                [
                    {
                        recipient: request.passenger,
                        sender: userId,

                        title: action === "ACCEPT"
                            ? "Ride Request Accepted"
                            : "Ride Request Rejected",

                        message: action === "ACCEPT"
                            ? "Your request to join the ride has been accepted by the host."
                            : "Your request to join the ride has been rejected by the host.",

                        type: action === "ACCEPT"
                            ? "REQUEST_ACCEPTED"
                            : "REQUEST_REJECTED",

                        ride: request.ride,
                        rideRequest: request._id
                    }
                ],
                {
                    session
                }
            );

            updatedRequest = request;
        });

        return res.status(200).json({
            success: true,

            message: action === "ACCEPT"
                ? "Passenger request accepted successfully!"
                : "Passenger request rejected successfully.",

            request: updatedRequest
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


// ==========================================
// PASSENGER: CANCEL MY RIDE REQUEST
// ==========================================

export const cancelRideRequest = async (req, res, next) => {

    const session = await mongoose.startSession();

    try {
        const userId = req.user.userId;
        const { requestId } = req.params;

        // 1. Validate request ID
        if (!mongoose.Types.ObjectId.isValid(requestId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid request ID."
            });
        }

        let updatedRequest;

        await session.withTransaction(async () => {

            // 2. Find the passenger's request
            const request = await RideRequest.findOne({
                _id: requestId,
                passenger: userId
            }).session(session);

            if (!request) {

                const error = new Error(
                    "Ride request not found."
                );

                error.statusCode = 404;
                throw error;
            }

            // 3. Only pending or accepted requests can be cancelled
            if (
                !["PENDING", "ACCEPTED"].includes(request.status)
            ) {

                const error = new Error(
                    "Only pending or accepted requests can be cancelled."
                );

                error.statusCode = 400;
                throw error;
            }

            const wasAccepted =
                request.status === "ACCEPTED";

            const ride = await Ride.findById(
                request.ride
            ).session(session);

            // 4. Release a seat if an accepted request is cancelled
            if (wasAccepted) {

                if (!ride || ride.status !== "ACTIVE") {

                    const error = new Error(
                        "Cannot cancel an accepted request for an inactive ride."
                    );

                    error.statusCode = 400;
                    throw error;
                }

                if (hasRideDeparted(ride)) {

                    const error = new Error(
                        "Cannot cancel an accepted request after the ride has departed."
                    );

                    error.statusCode = 400;
                    throw error;
                }

                await Ride.findOneAndUpdate(
                    {
                        _id: ride._id,
                        status: "ACTIVE",
                        $expr: {
                            $lt: [
                                "$availableSeats",
                                "$totalSeats"
                            ]
                        }
                    },
                    {
                        $inc: {
                            availableSeats: 1
                        }
                    },
                    {
                        new: true,
                        session
                    }
                );
            }

            // 5. Update request status
            request.status = "CANCELLED";
            request.respondedAt = new Date();

            await request.save({
                session
            });

            // Update per-person fuel estimate when
            // an accepted passenger cancels
            if (wasAccepted && ride) {

                const totalCost =
                    ride.totalFuelCostEstimate ??
                    ride.fuelCostEstimate;

                if (
                    totalCost !== null &&
                    totalCost !== undefined
                ) {

                    const remainingAcceptedCount =
                        await getAcceptedPassengerCount(
                            ride._id,
                            session
                        );

                    await Ride.updateOne(
                        {
                            _id: ride._id
                        },
                        {
                            $set: {
                                totalFuelCostEstimate: totalCost,

                                fuelCostPerPerson:
                                    calculatePerPersonShare(
                                        totalCost,
                                        remainingAcceptedCount
                                    )
                            }
                        },
                        {
                            session
                        }
                    );
                }
            }

            // 6. Notify the ride host
            if (ride) {

                await Notification.create(
                    [
                        {
                            recipient: ride.publisher,
                            sender: userId,
                            title: "Ride Request Cancelled",

                            message: wasAccepted
                                ? "A passenger has cancelled their accepted seat for your ride."
                                : "A passenger has cancelled their request to join your ride.",

                            type: "REQUEST_CANCELLED",
                            ride: ride._id,
                            rideRequest: request._id
                        }
                    ],
                    {
                        session
                    }
                );
            }

            updatedRequest = request;
        });

        return res.status(200).json({
            success: true,
            message: "Ride request cancelled successfully.",
            request: updatedRequest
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
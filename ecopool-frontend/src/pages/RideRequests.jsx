
import React, { useEffect, useState } from "react";
import { useLocation, Link } from "react-router-dom";
import axios from "axios";

const API_URL = "http://localhost:8000";

function RideRequests() {
    const location = useLocation();

    // RIDE ID PASSED FROM MY PUBLISHED RIDES
    const selectedRideId = location.state?.rideId;

    // REQUEST ID PASSED FROM NOTIFICATION (IF ANY)
    const selectedRequestId = location.state?.requestId;

    const [requests, setRequests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [actionLoading, setActionLoading] = useState("");

    // GET AUTH TOKEN
    const getToken = () => {
        return (
            localStorage.getItem("token") ||
            sessionStorage.getItem("token")
        );
    };

    // FETCH HOST RIDE REQUESTS
    const fetchRequests = async (showLoader = true) => {
        try {
            if (showLoader) setLoading(true);

            setError("");

            const token = getToken();

            if (!token) {
                setError("Please log in to view ride requests.");
                setRequests([]);
                return;
            }

            const response = await axios.get(
                `${API_URL}/api/rides/host/requests`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            if (response.data.success) {
                const allRequests = response.data.requests || [];

                // FILTER REQUESTS FOR THE SELECTED RIDE
                const filteredRequests = selectedRideId
                    ? allRequests.filter((request) => {
                        const requestRideId =
                            request.ride?._id || request.ride;

                        return (
                            requestRideId?.toString() ===
                            selectedRideId.toString()
                        );
                    })
                    : allRequests;

                setRequests(filteredRequests);
            }

        } catch (error) {
            console.error("FETCH RIDE REQUESTS ERROR:", error);
            console.error("SERVER RESPONSE:", error.response?.data);

            setError(
                error.response?.data?.message ||
                error.message ||
                "Unable to fetch ride requests. Please try again."
            );

        } finally {
            if (showLoader) setLoading(false);
        }
    };

    useEffect(() => {
        fetchRequests();
    }, [selectedRideId]);

    // ACCEPT OR REJECT REQUEST
    const handleRequestAction = async (requestId, action) => {
        const actionText = action === "ACCEPT" ? "accept" : "reject";

        const confirmed = window.confirm(
            `Are you sure you want to ${actionText} this passenger request?`
        );

        if (!confirmed) return;

        try {
            setActionLoading(`${requestId}-${action}`);
            setError("");

            const token = getToken();

            const response = await axios.patch(
                `${API_URL}/api/rides/requests/${requestId}/respond`,
                { action },
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            if (response.data.success) {
                alert(
                    action === "ACCEPT"
                        ? "Passenger request accepted successfully!"
                        : "Passenger request rejected successfully!"
                );

                await fetchRequests(false);
            }

        } catch (error) {
            console.error("REQUEST ACTION ERROR:", error);
            console.error("SERVER RESPONSE:", error.response?.data);

            alert(
                error.response?.data?.message ||
                error.message ||
                "Unable to update request. Please try again."
            );

        } finally {
            setActionLoading("");
        }
    };

    // FORMAT DATE
    const formatDate = (value) => {
        if (!value) return "Not available";

        return new Date(value).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "long",
            year: "numeric",
            timeZone: "UTC"
        });
    };

    const formatDateTime = (value) => {
        if (!value) return "Not available";

        return new Date(value).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
            timeZone: "UTC"
        });
    };

    // SUMMARY COUNTS
    const pendingCount = requests.filter(
        (request) => request.status === "PENDING"
    ).length;

    const acceptedCount = requests.filter(
        (request) => request.status === "ACCEPTED"
    ).length;

    const rejectedCount = requests.filter(
        (request) => request.status === "REJECTED"
    ).length;

    // STATUS STYLE
    const getStatusStyle = (status) => {
        switch (status) {
            case "PENDING":
                return "bg-yellow-100 text-yellow-700";
            case "ACCEPTED":
                return "bg-green-100 text-green-700";
            case "REJECTED":
                return "bg-red-100 text-red-700";
            case "CANCELLED":
                return "bg-gray-100 text-gray-700";
            default:
                return "bg-gray-100 text-gray-700";
        }
    };

    // LOADING STATE
    if (loading) {
        return (
            <div className="min-h-screen bg-[#f5faf7] flex items-center justify-center">
                <p className="text-lg font-semibold text-green-700">
                    Loading ride requests...
                </p>
            </div>
        );
    }

    // MAIN PAGE
    return (
        <div className="min-h-screen bg-[#f5faf7] text-[#172033] font-sans">

            <main className="max-w-6xl mx-auto px-5 py-10">

                {/* Header */}
                <div className="mb-8">
                    <Link
                        to="/my-published-rides"
                        className="text-green-600 font-semibold hover:text-green-700"
                    >
                        ← Back to My Published Rides
                    </Link>

                    <h1 className="text-3xl font-bold mt-6 mb-2">
                        Manage Ride Requests
                    </h1>

                    <p className="text-gray-500">
                        Review and manage passengers who want to join your rides.
                    </p>
                </div>

                {/* Error Message */}
                {error && (
                    <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl mb-6">
                        {error}

                        <button
                            onClick={() => fetchRequests()}
                            className="block mt-2 font-semibold underline"
                        >
                            Try Again
                        </button>
                    </div>
                )}

                {/* Summary Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mb-9">

                    <div className="bg-white p-6 rounded-xl shadow-sm">
                        <p className="text-gray-500 text-sm mb-2">
                            Total Requests
                        </p>
                        <h2 className="text-3xl font-bold">
                            {requests.length}
                        </h2>
                    </div>

                    <div className="bg-white p-6 rounded-xl shadow-sm">
                        <p className="text-gray-500 text-sm mb-2">
                            Pending Requests
                        </p>
                        <h2 className="text-3xl font-bold text-yellow-600">
                            {pendingCount}
                        </h2>
                    </div>

                    <div className="bg-white p-6 rounded-xl shadow-sm">
                        <p className="text-gray-500 text-sm mb-2">
                            Accepted Requests
                        </p>
                        <h2 className="text-3xl font-bold text-green-600">
                            {acceptedCount}
                        </h2>
                    </div>

                </div>

                {/* Request List Heading */}
                <div className="flex justify-between items-center mb-5">
                    <h2 className="text-2xl font-semibold">
                        Passenger Requests
                    </h2>

                    <span className="text-sm text-gray-500">
                        {rejectedCount} rejected
                    </span>
                </div>

                {/* No Requests */}
                {requests.length === 0 ? (

                    <div className="bg-white p-12 text-center rounded-xl shadow-sm">
                        <h3 className="text-xl font-semibold mb-2">
                            No requests received for this ride yet.
                        </h3>

                        <p className="text-gray-500">
                            Passenger requests will appear here when someone requests
                            to join this ride.
                        </p>
                    </div>

                ) : (

                    /* Request Cards */
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

                        {requests.map((request) => {

                            const passenger = request.passenger || {};
                            const ride = request.ride || {};
                            const requestId = request._id;

                            const isSelected =
                                selectedRequestId?.toString() ===
                                requestId?.toString();

                            const isProcessing =
                                actionLoading.startsWith(`${requestId}-`);

                            return (
                                <div
                                    key={requestId}
                                    className={`p-6 rounded-xl transition ${
                                        isSelected
                                            ? "bg-green-50 border-2 border-green-500 shadow-lg"
                                            : "bg-white border border-gray-100 shadow-sm hover:shadow-md"
                                    }`}
                                >

                                    {/* Notification Highlight */}
                                    {isSelected && (
                                        <div className="mb-4 flex items-center gap-2">
                                            <span className="w-2 h-2 rounded-full bg-green-600"></span>

                                            <span className="text-sm font-bold text-green-700">
                                                New request from your notification
                                            </span>
                                        </div>
                                    )}

                                    {/* Passenger Information */}
                                    <div className="flex justify-between items-start gap-3 mb-5">
                                        <div>
                                            <h3 className="text-lg font-bold">
                                                {passenger.fullName || "EcoPool Member"}
                                            </h3>

                                            <p className="text-sm text-gray-500 mt-1">
                                                {passenger.email || "Email not available"}
                                            </p>

                                            <span className="inline-block mt-2 bg-green-50 text-green-700 text-xs font-semibold px-3 py-1 rounded-full">
                                                {passenger.accountType || "Member"}
                                            </span>

                                            {passenger.contactNumber && (
                                                <p className="text-sm text-gray-500 mt-2">
                                                    Contact: {passenger.contactNumber}
                                                </p>
                                            )}
                                        </div>

                                        <span
                                            className={`px-3 py-1 rounded-full text-xs font-bold ${getStatusStyle(
                                                request.status
                                            )}`}
                                        >
                                            {request.status}
                                        </span>
                                    </div>

                                    {/* Requested Ride */}
                                    <div className="bg-[#f4faf6] p-4 rounded-lg mb-5">
                                        <p className="text-xs text-gray-500 font-semibold mb-3">
                                            REQUESTED RIDE
                                        </p>

                                        <div className="flex justify-between items-center gap-3">
                                            <div className="min-w-0">
                                                <p className="text-xs text-gray-500">
                                                    FROM
                                                </p>

                                                <h4 className="font-semibold break-words">
                                                    {ride.source || "Not available"}
                                                </h4>
                                            </div>

                                            <span className="text-xl text-green-600">
                                                →
                                            </span>

                                            <div className="min-w-0">
                                                <p className="text-xs text-gray-500">
                                                    TO
                                                </p>

                                                <h4 className="font-semibold break-words">
                                                    {ride.destination || "Not available"}
                                                </h4>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-2 gap-4 mt-4">
                                            <div>
                                                <p className="text-xs text-gray-500">
                                                    Travel Date
                                                </p>

                                                <p className="font-semibold text-sm mt-1">
                                                    {formatDate(ride.date)}
                                                </p>
                                            </div>

                                            <div>
                                                <p className="text-xs text-gray-500">
                                                    Departure
                                                </p>

                                                <p className="font-semibold text-sm mt-1">
                                                    {ride.time || "Not available"}
                                                </p>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Request Details */}
                                    <div className="flex justify-between items-center gap-3 text-sm mb-5">
                                        <div>
                                            <p className="text-gray-500">
                                                Request submitted
                                            </p>

                                            <p className="font-semibold mt-1">
                                                {formatDateTime(request.requestedAt)}
                                            </p>
                                        </div>

                                        <div className="text-right">
                                            <p className="text-gray-500">
                                                Available seats
                                            </p>

                                            <p className="font-semibold mt-1">
                                                {ride.availableSeats ?? "Not available"}
                                            </p>
                                        </div>
                                    </div>

                                    {/* Accept / Reject Actions */}
                                    {request.status === "PENDING" ? (

                                        <div className="flex flex-wrap gap-3">
                                            <button
                                                onClick={() =>
                                                    handleRequestAction(requestId, "ACCEPT")
                                                }
                                                disabled={
                                                    isProcessing ||
                                                    ride.availableSeats <= 0
                                                }
                                                className="flex-1 bg-[#00a651] text-white px-4 py-3 rounded-lg font-semibold hover:bg-green-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
                                            >
                                                {actionLoading === `${requestId}-ACCEPT`
                                                    ? "Accepting..."
                                                    : "Accept Request"}
                                            </button>

                                            <button
                                                onClick={() =>
                                                    handleRequestAction(requestId, "REJECT")
                                                }
                                                disabled={isProcessing}
                                                className="flex-1 bg-red-50 text-red-600 px-4 py-3 rounded-lg font-semibold hover:bg-red-100 transition disabled:opacity-50"
                                            >
                                                {actionLoading === `${requestId}-REJECT`
                                                    ? "Rejecting..."
                                                    : "Reject Request"}
                                            </button>
                                        </div>

                                    ) : (

                                        <div className="border-t border-gray-100 pt-4 text-center">
                                            <p className="text-sm text-gray-500">
                                                This request has been {request.status.toLowerCase()}.
                                            </p>
                                        </div>

                                    )}

                                </div>
                            );
                        })}

                    </div>
                )}

            </main>
        </div>
    );
}

export default RideRequests;

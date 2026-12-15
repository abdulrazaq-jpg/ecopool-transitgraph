
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import {
    Bike,
    CalendarDays,
    CarFront,
    Clock,
    Fuel,
    MapPinCheck,
    MapPinned,
    Route,
    Timer,
    Users,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const API_URL = "http://localhost:8000";

const RideDetails = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const { user, logout } = useAuth();

    const [ride, setRide] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [requestSent, setRequestSent] = useState(false);
    const [requestLoading, setRequestLoading] = useState(false);
    const [requestError, setRequestError] = useState("");

    // ==========================================
    // FETCH RIDE DETAILS FROM BACKEND
    // ==========================================

    const fetchRideDetails = async () => {
        try {
            setLoading(true);
            setError("");

            const token =
                localStorage.getItem("token") ||
                sessionStorage.getItem("token");

            const response = await axios.get(
                `${API_URL}/api/rides/${id}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            setRide(response.data.ride);

        } catch (error) {
            if (error.response?.status === 401) {
                logout();
                navigate("/login");
                return;
            }

            setError(
                error.response?.data?.message ||
                "Unable to load ride details. Please try again."
            );

        } finally {
            setLoading(false);
        }
    };

    // ==========================================
    // SEND REQUEST TO JOIN RIDE
    // ==========================================

    const handleRequestJoin = async () => {
        try {
            setRequestLoading(true);
            setRequestError("");

            const token =
                localStorage.getItem("token") ||
                sessionStorage.getItem("token");

            const response = await axios.post(
                `${API_URL}/api/rides/${id}/request`,
                {},
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            if (response.data.success) {
                setRequestSent(true);
            }

        } catch (error) {
            console.error("REQUEST JOIN ERROR:", error);

            console.error(
                "SERVER RESPONSE:",
                error.response?.data
            );

            if (error.response?.status === 401) {
                logout();
                navigate("/login");
                return;
            }

            setRequestError(
                error.response?.data?.message ||
                error.message ||
                "Unable to send request. Please try again."
            );

        } finally {
            setRequestLoading(false);
        }
    };

    useEffect(() => {
        fetchRideDetails();
    }, [id]);

    // ==========================================
    // FORMAT DATE
    // ==========================================

    const formatDate = (value) => {
        if (!value) return "Not available";

        return new Date(value).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "long",
            year: "numeric",
            timeZone: "UTC"
        });
    };

    // ==========================================
    // LOADING STATE
    // ==========================================

    if (loading) {
        return (
            <div className="min-h-screen bg-[#effcf4] flex items-center justify-center">
                <p className="text-lg font-semibold text-green-700">
                    Loading ride details...
                </p>
            </div>
        );
    }

    // ==========================================
    // ERROR STATE
    // ==========================================

    if (error || !ride) {
        return (
            <div className="min-h-screen bg-[#effcf4] flex items-center justify-center p-5">
                <div className="bg-white rounded-2xl shadow-sm p-10 text-center">

                    <h2 className="text-2xl font-bold text-gray-800">
                        Ride Not Found
                    </h2>

                    <p className="text-gray-500 mt-3">
                        {error || "The ride you are looking for does not exist."}
                    </p>

                    <button
                        onClick={fetchRideDetails}
                        className="mt-5 bg-green-600 text-white px-6 py-3 rounded-lg font-semibold"
                    >
                        Try Again
                    </button>

                    <br />

                    <Link
                        to="/find-rides"
                        className="inline-block mt-5 text-green-700 font-semibold"
                    >
                        Back to Find Rides
                    </Link>

                </div>
            </div>
        );
    }

    const hostName = ride.publisher?.fullName || "EcoPool Member";

    const isOwnRide = Boolean(
        user?.id &&
        ride.publisher?._id &&
        user.id.toString() === ride.publisher._id.toString()
    );

    const isRideExpired = (() => {
        if (!ride.date || !ride.time) return false;
        const departure = new Date(ride.date);
        const [hours, minutes] = String(ride.time).split(":");
        departure.setHours(Number(hours), Number(minutes), 0, 0);
        return departure <= new Date();
    })();

    // ==========================================
    // MAIN RIDE DETAILS PAGE
    // ==========================================

    return (
        <div className="min-h-screen bg-[#effcf4]">

            {/* Navbar */}

            <nav className="bg-white shadow-sm px-6 md:px-10 py-4 flex justify-between items-center">

                <Link to="/" className="text-2xl font-bold text-green-700">
                    EcoPool
                </Link>

                <div className="flex items-center gap-5">

                    <Link
                        to="/find-rides"
                        className="text-gray-600 hover:text-green-700 font-medium"
                    >
                        Find Rides
                    </Link>

                    <Link
                        to="/profile"
                        className="text-gray-600 hover:text-green-700 font-medium"
                    >
                        My Profile
                    </Link>

                </div>

            </nav>

            <main className="max-w-5xl mx-auto px-5 md:px-8 py-10">

                <Link
                    to="/find-rides"
                    className="text-green-700 font-semibold hover:underline"
                >
                    ← Back to Find Rides
                </Link>

                {/* Heading */}

                <section className="mt-7 mb-8">

                    <p className="text-sm font-semibold text-green-700">
                        RIDE INFORMATION
                    </p>

                    <h1 className="text-3xl md:text-4xl font-bold text-gray-800 mt-2">
                        Ride Details
                    </h1>

                    <p className="text-gray-500 mt-2">
                        Review the journey information before requesting to join.
                    </p>

                </section>

                {/* Route Information */}

                <section className="bg-white rounded-2xl shadow-sm p-6 md:p-8 mb-6">

                    <div className="flex justify-between items-center mb-7">

                        <span className="bg-green-50 text-green-700 px-4 py-2 rounded-full text-sm font-semibold">
                            {ride.status === "ACTIVE" ? "Available Ride" : ride.status}
                        </span>

                        <span className="text-green-700" aria-hidden="true">
                            {ride.vehicle === "Bike" ? (
                                <Bike className="icon-lg" />
                            ) : (
                                <CarFront className="icon-lg" />
                            )}
                        </span>

                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">

                        <div>
                            <p className="text-sm text-gray-500">
                                Starting Point
                            </p>

                            <h2 className="text-2xl font-bold text-gray-800 mt-2 icon-inline">
                                <MapPinned className="icon-md text-green-700" aria-hidden="true" />
                                <span>{ride.source}</span>
                            </h2>
                        </div>

                        <div>
                            <p className="text-sm text-gray-500">
                                Destination
                            </p>

                            <h2 className="text-2xl font-bold text-gray-800 mt-2 icon-inline">
                                <MapPinCheck className="icon-md text-green-700" aria-hidden="true" />
                                <span>{ride.destination}</span>
                            </h2>
                        </div>

                    </div>

                    <div className="border-t border-gray-100 my-7" />

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">

                        <div>
                            <p className="text-sm text-gray-500">Travel Date</p>
                            <p className="font-semibold text-gray-800 mt-2 icon-inline">
                                <CalendarDays className="icon-sm text-green-700" aria-hidden="true" />
                                <span>{formatDate(ride.date)}</span>
                            </p>
                        </div>

                        <div>
                            <p className="text-sm text-gray-500">Departure Time</p>
                            <p className="font-semibold text-gray-800 mt-2 icon-inline">
                                <Clock className="icon-sm text-green-700" aria-hidden="true" />
                                <span>{ride.time}</span>
                            </p>
                        </div>

                        <div>
                            <p className="text-sm text-gray-500">Available Seats</p>
                            <p className="font-semibold text-green-700 mt-2 icon-inline">
                                <Users className="icon-sm text-green-700" aria-hidden="true" />
                                <span>{ride.availableSeats} / {ride.totalSeats}</span>
                            </p>
                        </div>

                        {ride.distanceKm !== null && ride.distanceKm !== undefined && (
                            <div>
                                <p className="text-sm text-gray-500">Route Distance</p>
                                <p className="font-semibold text-gray-800 mt-2 icon-inline">
                                    <Route className="icon-sm text-green-700" aria-hidden="true" />
                                    <span>{ride.distanceKm} km</span>
                                </p>
                            </div>
                        )}

                        {ride.estimatedDurationMinutes !== null && ride.estimatedDurationMinutes !== undefined && (
                            <div>
                                <p className="text-sm text-gray-500">Estimated Duration</p>
                                <p className="font-semibold text-gray-800 mt-2 icon-inline">
                                    <Timer className="icon-sm text-green-700" aria-hidden="true" />
                                    <span>{ride.estimatedDurationMinutes} mins</span>
                                </p>
                            </div>
                        )}

                    </div>

                </section>

                {/* Host Information */}

                <section className="bg-white rounded-2xl shadow-sm p-6 md:p-8 mb-6">

                    <h2 className="text-xl font-bold text-gray-800 mb-6">
                        Ride Host Information
                    </h2>

                    <div className="flex items-center gap-4">

                        <div className="w-14 h-14 rounded-full bg-green-100 text-green-700 flex items-center justify-center text-2xl font-bold">
                            {hostName.charAt(0)}
                        </div>

                        <div>
                            <h3 className="font-bold text-gray-800 text-lg">
                                {hostName}
                            </h3>

                            <p className="text-sm text-gray-500">
                                Ride Host
                            </p>
                        </div>

                    </div>

                    <p className="text-gray-600 text-sm mt-6 leading-relaxed">
                        {ride.description || "No additional description provided."}
                    </p>

                </section>

                {/* Vehicle Information */}

                <section className="bg-white rounded-2xl shadow-sm p-6 md:p-8 mb-6">

                    <h2 className="text-xl font-bold text-gray-800 mb-6">
                        Vehicle Information
                    </h2>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">

                        <div>
                            <p className="text-sm text-gray-500">Vehicle</p>
                            <p className="font-semibold text-gray-800 mt-2 icon-inline">
                                {ride.vehicle === "Bike" ? (
                                    <Bike className="icon-sm text-green-700" aria-hidden="true" />
                                ) : (
                                    <CarFront className="icon-sm text-green-700" aria-hidden="true" />
                                )}
                                <span>
                                    {ride.vehicle}
                                    {ride.vehicleType ? ` (${ride.vehicleType})` : ""}
                                </span>
                            </p>
                        </div>

                        <div>
                            <p className="text-sm text-gray-500">Vehicle Number</p>
                            <p className="font-semibold text-gray-800 mt-2">
                                {ride.vehicleNumber || "Not provided"}
                            </p>
                        </div>

                        {ride.fuelType && (
                            <div>
                                <p className="text-sm text-gray-500">Fuel Type</p>
                                <p className="font-semibold text-gray-800 mt-2 icon-inline">
                                    <Fuel className="icon-sm text-green-700" aria-hidden="true" />
                                    <span>{ride.fuelType}</span>
                                </p>
                            </div>
                        )}

                        {ride.vehicleMileage !== null && ride.vehicleMileage !== undefined && (
                            <div>
                                <p className="text-sm text-gray-500">Vehicle Mileage</p>
                                <p className="font-semibold text-gray-800 mt-2">
                                    {ride.vehicleMileage} km/litre
                                </p>
                            </div>
                        )}

                    </div>

                </section>

                {/* Fuel Cost */}

                <section className="bg-white rounded-2xl shadow-sm p-6 md:p-8 mb-6">

                    <h2 className="text-xl font-bold text-gray-800 mb-3">
                        Approximate Fuel Cost
                    </h2>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mt-4">
                        <div>
                            <p className="text-sm text-gray-500">
                                Approximate Total Fuel Cost
                            </p>
                            <p className="text-3xl font-bold text-green-700 mt-1">
                                ₹{Number(
                                    ride.totalFuelCostEstimate ?? ride.fuelCostEstimate ?? 0
                                ).toFixed(2)}
                            </p>
                        </div>

                        {ride.fuelCostPerPerson !== null && ride.fuelCostPerPerson !== undefined && (
                            <div>
                                <p className="text-sm text-gray-500">
                                    Approximate Cost Per Person
                                </p>
                                <p className="text-3xl font-bold text-green-700 mt-1">
                                    ₹{Number(ride.fuelCostPerPerson).toFixed(2)}
                                </p>
                            </div>
                        )}
                    </div>

                    <p className="text-sm text-gray-500 mt-3">
                        Approximate estimate shared equally among the driver and accepted passengers
                        {ride.fuelPricePerLitre !== null && ride.fuelPricePerLitre !== undefined
                            ? ` (based on ₹${Number(ride.fuelPricePerLitre).toFixed(2)}/litre${ride.fuelPriceLocation ? ` in ${ride.fuelPriceLocation}` : ""}).`
                            : "."}
                    </p>

                </section>

                {/* Request to Join */}

                <section className="bg-white rounded-2xl shadow-sm p-6 md:p-8">

                    <h2 className="text-xl font-bold text-gray-800">
                        Interested in this ride?
                    </h2>

                    <p className="text-gray-500 text-sm mt-2">
                        Send a request to the ride host to join this journey.
                    </p>

                    {requestSent ? (

                        <div className="mt-6 bg-green-50 border border-green-200 rounded-xl p-5">

                            <p className="text-green-700 font-semibold">
                                ✓ Request submitted successfully!
                            </p>

                            <p className="text-sm text-green-700 mt-2">
                                Your request has been saved. Waiting for the host to respond.
                            </p>

                        </div>

                    ) : (

                        <>

                            {requestError && (
                                <p className="mt-4 text-red-600 text-sm">
                                    {requestError}
                                </p>
                            )}

                            <button
                                onClick={handleRequestJoin}
                                disabled={
                                    requestLoading ||
                                    isOwnRide ||
                                    isRideExpired ||
                                    ride.availableSeats <= 0 ||
                                    ride.status !== "ACTIVE"
                                }
                                className="mt-6 w-full md:w-auto bg-green-600 text-white px-8 py-3 rounded-lg font-semibold hover:bg-green-700 disabled:bg-gray-400 transition"
                            >
                                {requestLoading
                                    ? "Sending Request..."
                                    : isOwnRide
                                        ? "Your Published Ride"
                                        : isRideExpired
                                            ? "Ride Expired"
                                            : ride.availableSeats <= 0
                                                ? "No Seats Available"
                                                : ride.status !== "ACTIVE"
                                                    ? "Ride Unavailable"
                                                    : "Request to Join"}
                            </button>

                        </>

                    )}

                </section>

            </main>

            <footer className="text-center py-6 text-sm text-gray-500">
                © 2026 EcoPool. Travel Together, Travel Better.
            </footer>

        </div>
    );
};

export default RideDetails;

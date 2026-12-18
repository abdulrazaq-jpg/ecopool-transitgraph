
import {
    useState,
    useEffect,
    useCallback,
    useRef
} from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import {
    Bike,
    CalendarDays,
    CarFront,
    Clock,
    Fuel,
    Route,
    Search,
    Users,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { API_URL } from "../config/api";

const FindRides = () => {
    const { user } = useAuth();

    // Navigate to the correct dashboard
    const dashboardPath =
        user?.accountType === "Faculty"
            ? "/faculty-dashboard"
            : "/student-dashboard";

    // SEARCH INPUT STATES
const [source, setSource] = useState("");
const [destination, setDestination] = useState("");
const [date, setDate] = useState("");
const [departureTime, setDepartureTime] = useState("");
const [minSeats, setMinSeats] = useState("1");
const [vehicle, setVehicle] = useState("");

// SEARCH RESULT STATES
const [rides, setRides] = useState([]);
const [loading, setLoading] = useState(true);
const [error, setError] = useState("");
const [hasSearched, setHasSearched] = useState(false);
const [appliedFilters, setAppliedFilters] = useState(null);

// Prevent older responses from replacing newer results.
const requestSequence = useRef(0);

// GET AUTHENTICATION TOKEN
const getToken = () => {
    return (
        localStorage.getItem("token") ||
        sessionStorage.getItem("token")
    );
};

// FETCH DEFAULT OR FILTERED RIDES
const fetchRides = useCallback(async (filters = null) => {
    const requestId = ++requestSequence.current;

    setLoading(true);
    setError("");
    setRides([]);
    setHasSearched(Boolean(filters));

    const token = getToken();

    if (!token) {
        setError(
            "Your session has expired. Please log in again."
        );
        setLoading(false);
        return;
    }

    try {
        const endpoint = filters
            ? `${API_URL}/api/rides/search`
            : `${API_URL}/api/rides/available`;

        const response = await axios.get(endpoint, {
            ...(filters
                ? {
                    params: {
                        source: filters.source,
                        destination: filters.destination,
                        date: filters.date,
                        minSeats: filters.minSeats,

                        ...(filters.departureTime
                            ? {
                                departureTime:
                                    filters.departureTime
                            }
                            : {}),

                        ...(filters.vehicle
                            ? { vehicle: filters.vehicle }
                            : {})
                    }
                }
                : {}),

            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        if (requestId !== requestSequence.current) {
            return;
        }

        setRides(response.data.rides || []);

    } catch (error) {
        if (requestId !== requestSequence.current) {
            return;
        }

        setRides([]);

        setError(
            error.response?.data?.message ||
            "Unable to fetch rides. Please try again."
        );

    } finally {
        if (requestId === requestSequence.current) {
            setLoading(false);
        }
    }
}, []);

// LOAD AVAILABLE RIDES ON PAGE OPEN
useEffect(() => {
    fetchRides();

    return () => {
        requestSequence.current += 1;
    };
}, [fetchRides, user?.accountType]);

// SEARCH BUTTON
const handleSearch = (e) => {
    e.preventDefault();

    if (!source.trim() || !destination.trim() || !date) {
        setError(
            "Please enter starting location, destination and travel date."
        );
        return;
    }

    if (
        source.trim().toLowerCase() ===
        destination.trim().toLowerCase()
    ) {
        setError(
            "Starting location and destination cannot be the same."
        );
        return;
    }

    const filters = {
        source: source.trim(),
        destination: destination.trim(),
        date,
        departureTime,
        minSeats,
        vehicle
    };

    setAppliedFilters(filters);
    fetchRides(filters);
};

// RETRY DEFAULT OR FILTERED REQUEST
const handleRetry = () => {
    fetchRides(appliedFilters);
};

// CLEAR FILTERS AND RESTORE AVAILABLE RIDES
const clearFilters = () => {
    setSource("");
    setDestination("");
    setDate("");
    setDepartureTime("");
    setMinSeats("1");
    setVehicle("");

    setError("");
    setAppliedFilters(null);

    fetchRides();
};

    // FORMAT DATE
    const formatDate = (value) => {
        if (!value) return "Not available";

        return new Date(value).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
            timeZone: "UTC"
        });
    };

    // GET TODAY'S DATE
    const today = new Date();

    const minimumDate = [
        today.getFullYear(),
        String(today.getMonth() + 1).padStart(2, "0"),
        String(today.getDate()).padStart(2, "0")
    ].join("-");

    return (
        <div className="min-h-screen bg-[#effcf4]">

            {/* NAVBAR */}
            <nav className="bg-white shadow-sm px-6 md:px-10 py-4 flex justify-between items-center">

                <Link to="/" className="text-2xl font-bold text-green-700">
                    EcoPool
                </Link>

                <div className="flex items-center gap-5">

                    <Link
                        to={dashboardPath}
                        className="text-gray-600 hover:text-green-700 font-medium"
                    >
                        Dashboard
                    </Link>

                    <Link
                        to="/profile"
                        className="text-gray-600 hover:text-green-700 font-medium"
                    >
                        My Profile
                    </Link>

                </div>
            </nav>

            <main className="max-w-7xl mx-auto px-5 md:px-8 py-10">

                {/* HEADING */}
                <section className="mb-8">

                    <p className="text-green-700 text-sm font-semibold">
                        ECOPOOL RIDE DISCOVERY
                    </p>

                    <h1 className="text-3xl md:text-4xl font-bold text-gray-800 mt-2">
                        Find Your Ride
                    </h1>

                    <p className="text-gray-500 mt-2">
                        Find people travelling your way and make your journey better.
                    </p>

                </section>

                {/* SEARCH FORM */}
                <section className="bg-white rounded-2xl shadow-sm p-6 md:p-8 mb-10">

                    <h2 className="text-xl font-bold text-gray-800 mb-6">
                        Search for available rides
                    </h2>

                    <form onSubmit={handleSearch}>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">

                            {/* STARTING POINT */}
                            <div>
                                <label className="block text-sm font-semibold text-gray-700 mb-2">
                                    Starting Point
                                </label>

                                <input
                                    type="text"
                                    value={source}
                                    onChange={(e) => setSource(e.target.value)}
                                    placeholder="Enter pickup location"
                                    required
                                    className="w-full border border-gray-200 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-green-500"
                                />
                            </div>

                            {/* DESTINATION */}
                            <div>
                                <label className="block text-sm font-semibold text-gray-700 mb-2">
                                    Destination
                                </label>

                                <input
                                    type="text"
                                    value={destination}
                                    onChange={(e) => setDestination(e.target.value)}
                                    placeholder="Enter destination"
                                    required
                                    className="w-full border border-gray-200 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-green-500"
                                />
                            </div>

                            {/* TRAVEL DATE */}
                            <div>
                                <label className="block text-sm font-semibold text-gray-700 mb-2">
                                    Travel Date
                                </label>

                                <input
                                    type="date"
                                    value={date}
                                    min={minimumDate}
                                    onChange={(e) => setDate(e.target.value)}
                                    required
                                    className="w-full border border-gray-200 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-green-500"
                                />
                            </div>
{/* DEPARTURE TIME */}
<div>
    <label
        htmlFor="departureTime"
        className="block text-sm font-semibold text-gray-700 mb-2"
    >
        Departure Time
    </label>

    <input
        id="departureTime"
        name="departureTime"
        type="time"
        value={departureTime}
        onChange={(e) =>
            setDepartureTime(e.target.value)
        }
        className="w-full border border-gray-200 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-green-500"
    />
</div>
                            {/* MINIMUM SEATS */}
                            <div>
                                <label className="block text-sm font-semibold text-gray-700 mb-2">
                                    Minimum Seats
                                </label>

                                <select
                                    value={minSeats}
                                    onChange={(e) => setMinSeats(e.target.value)}
                                    className="w-full border border-gray-200 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-green-500 bg-white"
                                >
                                    <option value="1">1 or more</option>
                                    <option value="2">2 or more</option>
                                    <option value="3">3 or more</option>
                                    <option value="4">4 or more</option>
                                    <option value="5">5 or more</option>
                                    <option value="6">6 or more</option>
                                    <option value="7">7 or more</option>
                                </select>
                            </div>

                            {/* VEHICLE TYPE */}
                            <div>
                                <label className="block text-sm font-semibold text-gray-700 mb-2">
                                    Vehicle Type
                                </label>

                                <select
                                    value={vehicle}
                                    onChange={(e) => setVehicle(e.target.value)}
                                    className="w-full border border-gray-200 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-green-500 bg-white"
                                >
                                    <option value="">All Vehicles</option>
                                    <option value="Car">Car</option>
                                    <option value="Bike">Bike</option>
                                    <option value="Other">Other</option>
                                </select>
                            </div>

                        </div>

                        {/* BUTTONS */}
                        <div className="flex flex-wrap gap-3 mt-7">

                            <button
                                type="submit"
                                disabled={loading}
                                className="bg-green-600 text-white px-8 py-3 rounded-lg font-semibold hover:bg-green-700 transition disabled:bg-gray-400"
                            >
                                {loading ? "Searching..." : "Search Rides"}
                            </button>

                            <button
                                type="button"
                                onClick={clearFilters}
                                className="bg-green-50 text-green-700 px-8 py-3 rounded-lg font-semibold hover:bg-green-100 transition"
                            >
                                Clear Filters
                            </button>

                        </div>

                    </form>
                </section>

                {/* AVAILABLE RIDES */}
                <section>

                    <div className="flex flex-wrap justify-between items-center gap-3 mb-6">

                        <div>
                            <h2 className="text-2xl font-bold text-gray-800">
                                Available Rides
                            </h2>

                            <p className="text-sm text-gray-500 mt-1">
                               {loading
    ? hasSearched
        ? "Searching for rides..."
        : "Loading available rides..."
    : error
        ? "Unable to load rides"
        : hasSearched
            ? `${rides.length} rides found`
            : `${rides.length} rides available`}
                            </p>
                        </div>

                    </div>

                    {/* LOADING */}
                    {loading && (
                        <div className="bg-white rounded-2xl p-10 text-center shadow-sm">
                           <p className="text-green-700 font-semibold">
    {hasSearched
        ? "Searching for available rides..."
        : "Loading available rides..."}
</p>

                            <p className="text-gray-500 text-sm mt-2">
                                Please wait while we retrieve rides from EcoPool.
                            </p>
                        </div>
                    )}

                    {/* ERROR */}
                    {!loading && error && (
                        <div className="bg-white rounded-2xl p-10 text-center shadow-sm border border-red-100">

                            <h3 className="text-xl font-bold text-red-600">
                                Something went wrong
                            </h3>

                            <p className="text-gray-600 mt-2">
                                {error}
                            </p>

                            <div className="flex justify-center gap-3 mt-5">
                                <button
                                    onClick={handleRetry}
                                    className="bg-green-600 text-white px-6 py-2 rounded-lg font-semibold hover:bg-green-700"
                                >
                                    Retry
                                </button>
                            </div>

                        </div>
                    )}

                    {/* RIDE RESULTS */}
                    {!loading && !error && rides.length > 0 && (

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">

                            {rides.map((ride) => (

                                <div
                                    key={ride._id}
                                    className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 hover:shadow-md transition"
                                >

                                    <div className="flex justify-between items-center mb-5">

                                        <span className="bg-green-50 text-green-700 px-3 py-1 rounded-full text-xs font-semibold">
                                            Available
                                        </span>

                                        <span className="text-green-700" aria-hidden="true">
                                            {ride.vehicle === "Bike" ? (
                                                <Bike className="icon-lg" />
                                            ) : (
                                                <CarFront className="icon-lg" />
                                            )}
                                        </span>

                                    </div>

                                    <p className="text-sm text-gray-500">
                                        Journey
                                    </p>

                                    <h3 className="text-lg font-bold text-gray-800 mt-2">
                                        {ride.source} → {ride.destination}
                                    </h3>

                                    <div className="border-t border-gray-100 my-5" />

                                    <div className="space-y-3 text-sm text-gray-600">

                                        <p className="icon-inline">
                                            <CalendarDays className="icon-sm text-green-700" aria-hidden="true" />
                                            <span>{formatDate(ride.date)}</span>
                                        </p>

                                        <p className="icon-inline">
                                            <Clock className="icon-sm text-green-700" aria-hidden="true" />
                                            <span>{ride.time}</span>
                                        </p>

                                        <p className="icon-inline">
                                            <Users className="icon-sm text-green-700" aria-hidden="true" />
                                            <span>
                                                {ride.availableSeats} seats available
                                                {" "} / {ride.totalSeats} total
                                            </span>
                                        </p>

                                        {ride.distanceKm !== null && ride.distanceKm !== undefined && (
                                            <p className="icon-inline">
                                                <Route className="icon-sm text-green-700" aria-hidden="true" />
                                                <span>Distance: {ride.distanceKm} km</span>
                                            </p>
                                        )}

                                        <p className="icon-inline">
                                            {ride.vehicle === "Bike" ? (
                                                <Bike className="icon-sm text-green-700" aria-hidden="true" />
                                            ) : (
                                                <CarFront className="icon-sm text-green-700" aria-hidden="true" />
                                            )}
                                            <span>
                                                {ride.vehicle}
                                                {ride.vehicleType ? ` (${ride.vehicleType})` : ""}
                                                {ride.fuelType ? ` · ${ride.fuelType}` : ""}
                                            </span>
                                        </p>

                                        {(ride.fuelCostPerPerson ?? ride.fuelCostEstimate) !== undefined && (
                                            <p className="icon-inline">
                                                <Fuel className="icon-sm text-green-700" aria-hidden="true" />
                                                <span>
                                                    Approx. fuel cost per person: ₹
                                                    {Number(
                                                        ride.fuelCostPerPerson ?? ride.fuelCostEstimate
                                                    ).toLocaleString("en-IN", {
                                                        minimumFractionDigits: 2,
                                                        maximumFractionDigits: 2
                                                    })}
                                                </span>
                                            </p>
                                        )}

                                    </div>

                                    <div className="mt-5 pt-4 border-t border-gray-100">

                                        <p className="text-sm text-gray-500">
                                            Ride hosted by
                                        </p>

                                        <p className="font-semibold text-gray-800 mt-1">
                                            {ride.publisher?.fullName || "EcoPool Member"}
                                        </p>

                                    </div>

                                    <Link
                                        to={`/ride/${ride._id}`}
                                        className="block text-center mt-5 bg-green-600 text-white py-3 rounded-lg font-semibold hover:bg-green-700 transition"
                                    >
                                        View Details
                                    </Link>

                                </div>

                            ))}

                        </div>
                    )}

                    {/* NO RESULTS */}
{!loading && !error && rides.length === 0 && (

    <div className="bg-white rounded-2xl p-10 text-center shadow-sm">

        <div className="flex justify-center">
            <Search
                className="icon-xl text-green-700"
                aria-hidden="true"
            />
        </div>

        <h3 className="text-xl font-bold text-gray-800 mt-4">
            {hasSearched
                ? "No rides found matching your search."
                : "No available rides in your community."}
        </h3>

        <p className="text-gray-500 mt-2">
            {hasSearched
                ? "Try changing your search filters to find available rides."
                : "Please check again later for newly published rides."}
        </p>

        <button
            onClick={hasSearched ? clearFilters : handleRetry}
            className="mt-5 text-green-700 font-semibold hover:underline"
        >
            {hasSearched
                ? "Clear Filters"
                : "Refresh Rides"}
        </button>

    </div>
)}

                </section>

            </main>

            {/* FOOTER */}
            <footer className="text-center py-6 text-sm text-gray-500">
                © 2026 EcoPool. Travel Together, Travel Better.
            </footer>

        </div>
    );
};

export default FindRides;

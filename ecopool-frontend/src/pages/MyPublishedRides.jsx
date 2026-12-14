
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../context/AuthContext";

const API_URL = "http://localhost:8000";

function MyPublishedRides() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  // Redirect to the correct dashboard based on account type
  const dashboardPath =
    user?.accountType === "Faculty"
      ? "/faculty-dashboard"
      : "/student-dashboard";

  const [rides, setRides] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cancellingRideId, setCancellingRideId] = useState(null);

  const getToken = () => {
    return (
      localStorage.getItem("token") ||
      sessionStorage.getItem("token")
    );
  };

  // FETCH PUBLISHED RIDES
  const fetchRides = async () => {
    try {
      setLoading(true);
      setError("");

      const token = getToken();

      if (!token) {
        navigate("/login");
        return;
      }

      const response = await axios.get(
        `${API_URL}/api/rides/my-published`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setRides(response.data.rides || []);

    } catch (err) {
      console.error("Error fetching published rides:", err);

      if (err.response?.status === 401) {
        logout();
        navigate("/login");
        return;
      }

      setError(
        err.response?.data?.message ||
        "Unable to load your published rides."
      );

    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRides();
  }, []);

  // CANCEL RIDE
  const handleCancel = async (id) => {
    const confirmed = window.confirm(
      "Are you sure you want to cancel this ride? Accepted and pending requests will also be cancelled."
    );

    if (!confirmed) return;

    try {
      const token = getToken();

      setCancellingRideId(id);

      const response = await axios.patch(
        `${API_URL}/api/rides/${id}/cancel`,
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      alert(
        response.data.message || "Ride cancelled successfully!"
      );

      await fetchRides();

    } catch (err) {
      console.error("Error cancelling ride:", err);

      if (err.response?.status === 401) {
        logout();
        navigate("/login");
        return;
      }

      alert(
        err.response?.data?.message ||
        "Unable to cancel this ride."
      );

    } finally {
      setCancellingRideId(null);
    }
  };

  // EDIT RIDE
  const handleEdit = (ride) => {
    navigate("/create-ride", {
      state: {
        ride,
        isEditing: true,
      },
    });
  };

  // FILTER ACTIVE RIDES
  const activeRides = rides.filter(
    (ride) => ride.status === "ACTIVE"
  );

  // TOTAL REQUEST COUNTS
  const totalRequests = rides.reduce(
    (total, ride) => total + (ride.requestCount || 0),
    0
  );

  const totalPendingRequests = rides.reduce(
    (total, ride) => total + (ride.pendingRequestCount || 0),
    0
  );

  // FORMAT DATE
  const formatDate = (date) => {
    if (!date) return "N/A";

    return new Date(date).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  // FORMAT TIME
  const formatTime = (time) => {
    if (!time) return "N/A";

    return time;
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f5faf7]">
        <p className="text-lg font-semibold text-gray-600">
          Loading your published rides...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5faf7] text-[#172033] font-sans">

      {/* Navbar */}
      <nav className="bg-white px-[5%] py-5 flex flex-wrap justify-between items-center gap-4 shadow-sm">

        <h2 className="text-[27px] font-bold">
          Eco<span className="text-[#00a651]">Pool</span>
        </h2>

        <div className="flex flex-wrap items-center gap-6">
          <Link
            to={dashboardPath}
            className="font-semibold text-gray-800 hover:text-green-600 transition"
          >
            Dashboard
          </Link>

          <Link
            to="/find-rides"
            className="font-semibold text-gray-800 hover:text-green-600 transition"
          >
            Find Rides
          </Link>

          <Link
            to="/profile"
            className="font-semibold text-gray-800 hover:text-green-600 transition"
          >
            My Profile
          </Link>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto my-10 px-5">

        {/* Header */}
        <div className="flex flex-wrap justify-between items-center gap-5 mb-8">

          <div>
            <h1 className="text-3xl font-bold mb-2">
              My Published Rides
            </h1>

            <p className="text-gray-500">
              Manage the rides you have published on EcoPool.
            </p>
          </div>

          <Link
            to="/create-ride"
            className="bg-[#00a651] text-white px-5 py-3 rounded-lg font-bold hover:bg-green-700 transition"
          >
            + Create New Ride
          </Link>

        </div>

        {/* Error Message */}
        {error && (
          <div className="bg-red-100 text-red-700 p-4 rounded-lg mb-6">
            {error}

            <button
              onClick={fetchRides}
              className="ml-3 underline font-bold"
            >
              Retry
            </button>
          </div>
        )}

        {/* Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 mb-9">

          <div className="bg-white p-6 rounded-xl shadow-sm">
            <h2 className="text-3xl font-bold text-[#00a651]">
              {rides.length}
            </h2>

            <p className="text-gray-500 mt-2">
              Total Published Rides
            </p>
          </div>

          <div className="bg-white p-6 rounded-xl shadow-sm">
            <h2 className="text-3xl font-bold text-[#00a651]">
              {activeRides.length}
            </h2>

            <p className="text-gray-500 mt-2">
              Active Rides
            </p>
          </div>

          <div className="bg-white p-6 rounded-xl shadow-sm">
            <h2 className="text-3xl font-bold text-[#00a651]">
              {totalRequests}
            </h2>

            <p className="text-gray-500 mt-2">
              Total Received Requests
            </p>

            <p className="text-sm text-yellow-600 mt-1">
              {totalPendingRequests} Pending
            </p>
          </div>

        </div>

        {/* Ride List */}
        <h2 className="text-2xl font-semibold mb-5">
          Your Rides
        </h2>

        {rides.length === 0 ? (
          <div className="bg-white p-12 text-center rounded-xl shadow-sm">

            <h3 className="text-xl font-semibold mb-2">
              No rides published yet
            </h3>

            <p className="text-gray-500 mb-6">
              Start sharing your journey with others!
            </p>

            <Link
              to="/create-ride"
              className="inline-block bg-[#00a651] text-white px-5 py-3 rounded-lg font-bold hover:bg-green-700 transition"
            >
              Create Your First Ride
            </Link>

          </div>
        ) : (

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

            {rides.map((ride) => (
              <div
                key={ride._id}
                className="bg-white rounded-xl p-6 shadow-sm hover:shadow-md transition"
              >

                {/* Ride Header */}
                <div className="flex justify-between items-center mb-5">

                  <span className="font-bold text-[#00a651]">
                    {ride.vehicle}
                  </span>

                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold ${ride.status === "ACTIVE"
                        ? "bg-green-100 text-green-700"
                        : ride.status === "CANCELLED"
                          ? "bg-red-100 text-red-700"
                          : "bg-gray-100 text-gray-700"
                      }`}
                  >
                    {ride.status}
                  </span>

                </div>

                {/* Route */}
                <div className="flex justify-between items-center gap-3 bg-[#f4faf6] p-4 rounded-lg mb-5">

                  <div className="min-w-0">
                    <p className="text-xs text-gray-500 mb-1">
                      FROM
                    </p>

                    <h3 className="font-semibold text-lg break-words">
                      {ride.source}
                    </h3>
                  </div>

                  <span className="text-2xl text-[#00a651]">
                    →
                  </span>

                  <div className="min-w-0">
                    <p className="text-xs text-gray-500 mb-1">
                      TO
                    </p>

                    <h3 className="font-semibold text-lg break-words">
                      {ride.destination}
                    </h3>
                  </div>

                </div>

                {/* Ride Details */}
                <div className="grid grid-cols-2 gap-5 mb-5">

                  <div>
                    <p className="text-xs text-gray-500 mb-1">
                      Travel Date
                    </p>

                    <strong>
                      {formatDate(ride.date)}
                    </strong>
                  </div>

                  <div>
                    <p className="text-xs text-gray-500 mb-1">
                      Departure
                    </p>

                    <strong>
                      {formatTime(ride.time)}
                    </strong>
                  </div>

                  <div>
                    <p className="text-xs text-gray-500 mb-1">
                      Available Seats
                    </p>

                    <strong>
                      {ride.availableSeats}/{ride.totalSeats}
                    </strong>
                  </div>

                  <div>
                    <p className="text-xs text-gray-500 mb-1">
                      Fuel Cost
                    </p>

                    <strong>
                      ₹{ride.fuelCostEstimate ?? 0}
                    </strong>
                  </div>

                </div>

                {/* Request Information */}
                <div className="grid grid-cols-2 gap-3 border-t border-gray-100 pt-4">

                  <div className="bg-[#f4faf6] p-3 rounded-lg">
                    <p className="text-xs text-gray-500 mb-1">
                      Total Requests
                    </p>

                    <p className="text-xl font-bold text-[#00a651]">
                      {ride.requestCount ?? 0}
                    </p>
                  </div>

                  <div className="bg-yellow-50 p-3 rounded-lg">
                    <p className="text-xs text-gray-500 mb-1">
                      Pending Requests
                    </p>

                    <p className="text-xl font-bold text-yellow-600">
                      {ride.pendingRequestCount ?? 0}
                    </p>
                  </div>

                </div>

                {/* View Ride */}
                <div className="flex justify-end mt-4">

                  <button
                    onClick={() =>
                      navigate(`/ride/${ride._id}`)
                    }
                    className="text-[#00a651] font-bold hover:text-green-700 transition"
                  >
                    View Ride →
                  </button>

                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap gap-2 mt-5">

                  <button
                    onClick={() => handleEdit(ride)}
                    disabled={ride.status !== "ACTIVE"}
                    className="flex-1 min-w-[100px] bg-green-100 text-green-700 px-3 py-2.5 rounded-lg font-semibold hover:bg-green-200 transition disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Edit Ride
                  </button>

                  <button
                    onClick={() => handleCancel(ride._id)}
                    disabled={
                      ride.status !== "ACTIVE" ||
                      cancellingRideId === ride._id
                    }
                    className="flex-1 min-w-[100px] bg-red-100 text-red-700 px-3 py-2.5 rounded-lg font-semibold hover:bg-red-200 transition disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {cancellingRideId === ride._id
                      ? "Cancelling..."
                      : "Cancel Ride"}
                  </button>

                  <button
                    onClick={() =>
                      navigate("/ride-requests", {
                        state: {
                          rideId: ride._id,
                        },
                      })
                    }
                    className="flex-1 min-w-[130px] bg-[#00a651] text-white px-3 py-2.5 rounded-lg font-semibold hover:bg-green-700 transition"
                  >
                    Manage Requests
                  </button>

                </div>

              </div>
            ))}

          </div>
        )}

      </main>
    </div>
  );
}

export default MyPublishedRides;

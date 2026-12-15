
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../context/AuthContext";

const API_URL = "http://localhost:8000";

function MyRideRequests() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  // Navigate to the correct dashboard based on account type
  const dashboardPath =
    user?.accountType === "Faculty"
      ? "/faculty-dashboard"
      : "/student-dashboard";

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cancellingId, setCancellingId] = useState(null);

  // Get token from either storage
  const getToken = () => {
    return (
      localStorage.getItem("token") ||
      sessionStorage.getItem("token")
    );
  };

  // ==========================================
  // FETCH MY RIDE REQUESTS
  // ==========================================

  const fetchRequests = async () => {
    try {
      setLoading(true);
      setError("");

      const token = getToken();

      if (!token) {
        navigate("/login");
        return;
      }

      const response = await axios.get(
        `${API_URL}/api/rides/my-requests`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setRequests(response.data.requests || []);

    } catch (err) {
      console.error("Error fetching ride requests:", err);

      if (err.response?.status === 401) {
        logout();
        navigate("/login");
        return;
      }

      setError(
        err.response?.data?.message ||
        "Failed to load your ride requests."
      );

    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  // ==========================================
  // FORMAT DATE
  // ==========================================

  const formatDate = (date) => {
    if (!date) return "Not available";

    const dateString = String(date).split("T")[0];
    const parts = dateString.split("-");

    if (parts.length !== 3) return dateString;

    const [year, month, day] = parts;

    return new Date(
      Number(year),
      Number(month) - 1,
      Number(day)
    ).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
  };

  // ==========================================
  // FORMAT TIME
  // ==========================================

  const formatTime = (time) => {
    if (!time) return "Not available";

    const timeString = String(time);

    if (/AM|PM/i.test(timeString)) {
      return timeString;
    }

    const [hours, minutes] = timeString.split(":");

    if (hours === undefined || minutes === undefined) {
      return timeString;
    }

    const date = new Date();
    date.setHours(Number(hours), Number(minutes), 0, 0);

    return date.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  };

  // ==========================================
  // CANCEL RIDE REQUEST
  // ==========================================

  const handleCancel = async (requestId) => {
    const confirmed = window.confirm(
      "Are you sure you want to cancel this ride request?"
    );

    if (!confirmed) return;

    try {
      setCancellingId(requestId);
      setError("");

      const token = getToken();

      if (!token) {
        navigate("/login");
        return;
      }

      const response = await axios.patch(
        `${API_URL}/api/rides/requests/${requestId}/cancel`,
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      alert(
        response.data.message ||
        "Ride request cancelled successfully."
      );

      await fetchRequests();

    } catch (err) {
      console.error("Error cancelling ride request:", err);

      if (err.response?.status === 401) {
        logout();
        navigate("/login");
        return;
      }

      alert(
        err.response?.data?.message ||
        "Failed to cancel ride request."
      );

    } finally {
      setCancellingId(null);
    }
  };

  // ==========================================
  // SUMMARY COUNTS
  // ==========================================

  const totalRequests = requests.length;

  const pendingRequests = requests.filter(
    (request) => request.status === "PENDING"
  ).length;

  const acceptedRequests = requests.filter(
    (request) => request.status === "ACCEPTED"
  ).length;

  const cancelledRequests = requests.filter(
    (request) => request.status === "CANCELLED"
  ).length;

  // ==========================================
  // STATUS STYLE
  // ==========================================

  const getStatusStyle = (status) => {
    switch (status) {
      case "PENDING":
        return "bg-yellow-100 text-yellow-700";

      case "ACCEPTED":
        return "bg-green-100 text-green-700";

      case "REJECTED":
        return "bg-red-100 text-red-700";

      case "CANCELLED":
        return "bg-gray-100 text-gray-600";

      default:
        return "bg-gray-100 text-gray-600";
    }
  };

  // ==========================================
  // MAIN UI
  // ==========================================

  return (
    <div className="min-h-screen bg-[#f5faf7] text-[#172033] font-sans">

      {/* Navbar */}
      <nav className="bg-white px-[5%] py-5 flex flex-wrap justify-between items-center gap-4 shadow-sm">

        <h2 className="text-[27px] font-bold">
          Eco<span className="text-[#00a651]">Pool</span>
        </h2>

        <div className="flex flex-wrap items-center gap-5">

          <Link
            to={dashboardPath}
            className="font-semibold hover:text-green-600 transition"
          >
            Dashboard
          </Link>

          <Link
            to="/find-rides"
            className="font-semibold hover:text-green-600 transition"
          >
            Find Rides
          </Link>

          <Link
            to="/my-published-rides"
            className="font-semibold hover:text-green-600 transition"
          >
            My Published Rides
          </Link>

          <Link
            to="/notifications"
            className="font-semibold hover:text-green-600 transition"
          >
            Notifications
          </Link>

          <Link
            to="/profile"
            className="font-semibold hover:text-green-600 transition"
          >
            My Profile
          </Link>

        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-5 py-10">

        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2">
            My Ride Requests
          </h1>

          <p className="text-gray-500">
            Track and manage the ride requests you have submitted.
          </p>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-9">

          <div className="bg-white p-6 rounded-xl shadow-sm">
            <p className="text-gray-500 text-sm mb-2">Total Requests</p>
            <h2 className="text-3xl font-bold">{totalRequests}</h2>
          </div>

          <div className="bg-white p-6 rounded-xl shadow-sm">
            <p className="text-gray-500 text-sm mb-2">Pending Requests</p>
            <h2 className="text-3xl font-bold text-yellow-600">
              {pendingRequests}
            </h2>
          </div>

          <div className="bg-white p-6 rounded-xl shadow-sm">
            <p className="text-gray-500 text-sm mb-2">Accepted Requests</p>
            <h2 className="text-3xl font-bold text-green-600">
              {acceptedRequests}
            </h2>
          </div>

          <div className="bg-white p-6 rounded-xl shadow-sm">
            <p className="text-gray-500 text-sm mb-2">Cancelled Requests</p>
            <h2 className="text-3xl font-bold text-gray-600">
              {cancelledRequests}
            </h2>
          </div>

        </div>

        {/* Requests Heading */}
        <div className="flex justify-between items-center mb-5">
          <h2 className="text-2xl font-semibold">
            Your Requests
          </h2>

          <button
            onClick={() => navigate("/find-rides")}
            className="bg-[#00a651] text-white px-5 py-3 rounded-lg font-semibold hover:bg-green-700 transition"
          >
            + Find Rides
          </button>
        </div>

        {/* Loading, Error and Requests */}
        {loading ? (
          <div className="bg-white p-12 rounded-xl shadow-sm text-center">
            <p className="text-gray-500">
              Loading your ride requests...
            </p>
          </div>

        ) : error ? (
          <div className="bg-white p-12 rounded-xl shadow-sm text-center">
            <p className="text-red-600 mb-5">{error}</p>

            <button
              onClick={fetchRequests}
              className="bg-[#00a651] text-white px-6 py-3 rounded-lg font-semibold hover:bg-green-700 transition"
            >
              Try Again
            </button>
          </div>

        ) : requests.length === 0 ? (
          <div className="bg-white p-12 rounded-xl shadow-sm text-center">
            <h3 className="text-xl font-semibold mb-2">
              No ride requests yet
            </h3>

            <p className="text-gray-500 mb-5">
              You haven't requested to join any rides yet.
            </p>

            <button
              onClick={() => navigate("/find-rides")}
              className="bg-[#00a651] text-white px-6 py-3 rounded-lg font-semibold hover:bg-green-700 transition"
            >
              Find Available Rides
            </button>
          </div>

        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

            {requests.map((request) => {
              const ride = request.ride;
              const host = ride?.publisher;

              return (
                <div
                  key={request._id}
                  className="bg-white p-6 rounded-xl shadow-sm hover:shadow-md transition"
                >

                  {/* Host and Status */}
                  <div className="flex justify-between items-start gap-3 mb-5">
                    <div>
                      <p className="text-xs text-gray-500 mb-1">
                        RIDE HOST
                      </p>

                      <h3 className="text-lg font-bold">
                        {host?.fullName || "Host information unavailable"}
                      </h3>
                    </div>

                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold ${getStatusStyle(
                        request.status
                      )}`}
                    >
                      {request.status}
                    </span>
                  </div>

                  {/* Route */}
                  <div className="bg-[#f4faf6] p-4 rounded-lg mb-5">
                    <div className="flex justify-between items-center gap-3">

                      <div className="min-w-0">
                        <p className="text-xs text-gray-500 mb-1">FROM</p>
                        <h4 className="font-semibold break-words">
                          {ride?.source || "Not available"}
                        </h4>
                      </div>

                      <span className="text-xl text-green-600">→</span>

                      <div className="min-w-0">
                        <p className="text-xs text-gray-500 mb-1">TO</p>
                        <h4 className="font-semibold break-words">
                          {ride?.destination || "Not available"}
                        </h4>
                      </div>

                    </div>

                    <div className="grid grid-cols-2 gap-4 mt-4">
                      <div>
                        <p className="text-xs text-gray-500">Travel Date</p>
                        <p className="font-semibold text-sm mt-1">
                          {formatDate(ride?.date)}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-gray-500">Departure Time</p>
                        <p className="font-semibold text-sm mt-1">
                          {formatTime(ride?.time)}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Vehicle & Fuel Cost */}
                  <div className="space-y-2 mb-5 text-sm">
                    <div className="flex justify-between items-center">
                      <span className="text-gray-500">Vehicle Type</span>
                      <span className="font-semibold">
                        {ride?.vehicle || "Not available"}
                      </span>
                    </div>

                    {(ride?.totalFuelCostEstimate ?? ride?.fuelCostEstimate) !== null &&
                      (ride?.totalFuelCostEstimate ?? ride?.fuelCostEstimate) !== undefined && (
                      <div className="flex justify-between items-center">
                        <span className="text-gray-500">Approx. Total Fuel Cost</span>
                        <span className="font-semibold text-gray-800">
                          ₹{Number(ride.totalFuelCostEstimate ?? ride.fuelCostEstimate).toFixed(2)}
                        </span>
                      </div>
                    )}

                    {ride?.fuelCostPerPerson !== null &&
                      ride?.fuelCostPerPerson !== undefined && (
                      <div className="flex justify-between items-center">
                        <span className="text-gray-500">Approx. Cost Per Person</span>
                        <span className="font-semibold text-green-700">
                          ₹{Number(ride.fuelCostPerPerson).toFixed(2)}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap gap-3">
                    <button
                      disabled={!ride?._id}
                      onClick={() => navigate(`/ride/${ride._id}`)}
                      className="flex-1 border border-green-600 text-green-700 px-4 py-3 rounded-lg font-semibold hover:bg-green-50 transition disabled:opacity-50"
                    >
                      View Ride
                    </button>

                    {(request.status === "PENDING" ||
                      (request.status === "ACCEPTED" &&
                        ride?.status === "ACTIVE")) && (
                      <button
                        disabled={cancellingId === request._id}
                        onClick={() => handleCancel(request._id)}
                        className="flex-1 bg-red-50 text-red-600 px-4 py-3 rounded-lg font-semibold hover:bg-red-100 transition disabled:opacity-50"
                      >
                        {cancellingId === request._id
                          ? "Cancelling..."
                          : "Cancel Request"}
                      </button>
                    )}
                  </div>

                </div>
              );
            })}

          </div>
        )}

      </main>
    </div>
  );
}

export default MyRideRequests;


import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../context/AuthContext";

function CreateRide() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();

  const dashboardPath =
    user?.accountType === "Faculty"
      ? "/faculty-dashboard"
      : "/student-dashboard";

  const isEditing = location.state?.isEditing || false;
  const existingRide = location.state?.ride;

  const API_URL = "http://localhost:8000";

  // Convert date into YYYY-MM-DD format
  const formatDate = (date) => {
    if (!date) return "";

    const parsedDate = new Date(date);

    const year = parsedDate.getUTCFullYear();
    const month = String(parsedDate.getUTCMonth() + 1).padStart(2, "0");
    const day = String(parsedDate.getUTCDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  };

  const [formData, setFormData] = useState({
    source: existingRide?.source || "",
    destination: existingRide?.destination || "",
    date: existingRide?.date
      ? formatDate(existingRide.date)
      : "",
    time: existingRide?.time || "",
    totalSeats: String(existingRide?.totalSeats || "4"),
    vehicle: existingRide?.vehicle || "",
    vehicleNumber: existingRide?.vehicleNumber || "",
    fuelCostEstimate: String(
      existingRide?.fuelCostEstimate ??
      existingRide?.fuelCost ??
      ""
    ),
    description: existingRide?.description || "",
  });

  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Get JWT token
  const getToken = () => {
    return (
      localStorage.getItem("token") ||
      sessionStorage.getItem("token")
    );
  };

  // Handle input changes
  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => {
      const updated = {
        ...prev,
        [name]: value,
      };

      // Restrict Bike rides to 1 passenger seat
      if (name === "vehicle" && value === "Bike") {
        updated.totalSeats = "1";
      }

      return updated;
    });

    setError("");
  };

  // Submit ride (Create or Update)
  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");

    // Validate source and destination
    if (
      formData.source.trim().toLowerCase() ===
      formData.destination.trim().toLowerCase()
    ) {
      setError(
        "Starting point and destination cannot be the same."
      );
      return;
    }

    // Validate Bike passenger capacity
    if (
      formData.vehicle === "Bike" &&
      Number(formData.totalSeats) > 1
    ) {
      setError("Bike rides can have at most 1 passenger seat.");
      return;
    }

    // Validate passenger seats
    if (
      Number(formData.totalSeats) < 1 ||
      Number(formData.totalSeats) > 7
    ) {
      setError("Passenger seats must be between 1 and 7.");
      return;
    }

    // Get authentication token
    const token = getToken();

    if (!token) {
      setError("Your session has expired. Please login again.");
      navigate("/login");
      return;
    }

    // Ensure ride ID exists while editing
    if (isEditing && !existingRide?._id) {
      setError("Ride information is missing. Please open Edit Ride again.");
      return;
    }

    // Prepare backend request
    const rideData = {
      source: formData.source.trim(),
      destination: formData.destination.trim(),
      date: formData.date,
      time: formData.time,
      totalSeats: Number(formData.totalSeats),
      vehicle: formData.vehicle,
      vehicleNumber: formData.vehicleNumber.trim(),
      fuelCostEstimate: Number(formData.fuelCostEstimate),
      description: formData.description.trim(),
    };

    try {
      setIsSubmitting(true);

      let response;

      if (isEditing) {
        // Update existing ride
        response = await axios.put(
          `${API_URL}/api/rides/${existingRide._id}`,
          rideData,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );
      } else {
        // Create new ride
        response = await axios.post(
          `${API_URL}/api/rides`,
          rideData,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );
      }

      if (response.data.success) {
        navigate("/my-published-rides", {
          state: {
            [isEditing ? "updatedRide" : "publishedRide"]:
              response.data.ride,
          },
        });
      }

    } catch (err) {
      console.error(
        isEditing ? "Ride updating error:" : "Ride publishing error:",
        err
      );

      const responseData = err.response?.data;

      if (responseData?.errors?.length) {
        setError(
          responseData.errors
            .map((item) => item.msg)
            .join(" ")
        );
      } else {
        setError(
          responseData?.message ||
          `Something went wrong while ${
            isEditing ? "updating" : "publishing"
          } your ride.`
        );
      }

      // Handle authentication errors
      if (err.response?.status === 401) {
        logout();
        setError("Your session has expired. Please login again.");
        navigate("/login");
      }

    } finally {
      setIsSubmitting(false);
    }
  };

  const inputStyle =
    "w-full px-4 py-3 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-green-500 focus:border-green-500 transition";

  const labelStyle =
    "text-sm font-semibold text-gray-700";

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
            className="text-gray-800 font-semibold hover:text-green-600 transition"
          >
            Dashboard
          </Link>

          <Link
            to="/find-rides"
            className="text-gray-800 font-semibold hover:text-green-600 transition"
          >
            Find Rides
          </Link>

          <Link
            to="/profile"
            className="text-gray-800 font-semibold hover:text-green-600 transition"
          >
            My Profile
          </Link>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-3xl mx-auto my-10 px-5">

        <Link
          to={isEditing ? "/my-published-rides" : dashboardPath}
          className="text-green-600 font-semibold hover:text-green-700 transition"
        >
          {isEditing
            ? "← Back to My Published Rides"
            : "← Back to Dashboard"}
        </Link>

        <h1 className="text-3xl font-bold mt-7 mb-2">
          {isEditing ? "Edit Ride" : "Create a Ride"}
        </h1>

        <p className="text-gray-500 mb-7">
          {isEditing
            ? "Update your journey details."
            : "Share your journey and help others travel together."}
        </p>

        {/* Form Card */}
        <form
          onSubmit={handleSubmit}
          className="bg-white p-6 sm:p-8 rounded-2xl shadow-sm"
        >

          {/* Journey Details */}
          <h3 className="text-xl font-semibold mb-6">
            Journey Details
          </h3>

          <div className="flex flex-col gap-2 mb-5">
            <label className={labelStyle}>
              Starting Point
            </label>

            <input
              name="source"
              value={formData.source}
              onChange={handleChange}
              placeholder="Enter starting location"
              required
              className={inputStyle}
            />
          </div>

          <div className="flex flex-col gap-2 mb-5">
            <label className={labelStyle}>
              Destination
            </label>

            <input
              name="destination"
              value={formData.destination}
              onChange={handleChange}
              placeholder="Enter destination"
              required
              className={inputStyle}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">

            <div className="flex flex-col gap-2 mb-5">
              <label className={labelStyle}>
                Travel Date
              </label>

              <input
                type="date"
                name="date"
                min={new Date().toLocaleDateString("en-CA")}
                value={formData.date}
                onChange={handleChange}
                required
                className={inputStyle}
              />
            </div>

            <div className="flex flex-col gap-2 mb-5">
              <label className={labelStyle}>
                Departure Time
              </label>

              <input
                type="time"
                name="time"
                value={formData.time}
                onChange={handleChange}
                required
                className={inputStyle}
              />
            </div>

          </div>

          <hr className="border-gray-200 my-6" />

          {/* Vehicle Details */}
          <h3 className="text-xl font-semibold mb-6">
            Vehicle Details
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">

            <div className="flex flex-col gap-2 mb-5">
              <label className={labelStyle}>
                Total Passenger Seats
              </label>

              <select
                name="totalSeats"
                value={formData.totalSeats}
                onChange={handleChange}
                required
                className={inputStyle}
              >
                {(formData.vehicle === "Bike"
                  ? [1]
                  : [1, 2, 3, 4, 5, 6, 7]
                ).map((seat) => (
                  <option key={seat} value={seat}>
                    {seat} {seat === 1 ? "Seat" : "Seats"}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-2 mb-5">
              <label className={labelStyle}>
                Vehicle Type
              </label>

              <select
                name="vehicle"
                value={formData.vehicle}
                onChange={handleChange}
                required
                className={inputStyle}
              >
                <option value="">Select Vehicle</option>
                <option value="Car">Car</option>
                <option value="Bike">Bike</option>
                <option value="Other">Other</option>
              </select>
            </div>

          </div>

          {/* Vehicle Number */}
          <div className="flex flex-col gap-2 mb-5">
            <label className={labelStyle}>
              Vehicle Registration Number (Optional)
            </label>

            <input
              type="text"
              name="vehicleNumber"
              value={formData.vehicleNumber}
              onChange={handleChange}
              placeholder="Example: KA01AB1234"
              className={inputStyle}
            />
          </div>

          <hr className="border-gray-200 my-6" />

          {/* Cost Details */}
          <h3 className="text-xl font-semibold mb-6">
            Cost Details
          </h3>

          <div className="flex flex-col gap-2 mb-5">
            <label className={labelStyle}>
              Estimated Total Fuel Cost (₹)
            </label>

            <input
              type="number"
              name="fuelCostEstimate"
              value={formData.fuelCostEstimate}
              onChange={handleChange}
              placeholder="Enter estimated fuel cost"
              min="0"
              required
              className={inputStyle}
            />
          </div>

          {/* Description */}
          <div className="flex flex-col gap-2 mb-5">
            <label className={labelStyle}>
              Additional Information (Optional)
            </label>

            <textarea
              name="description"
              value={formData.description}
              onChange={handleChange}
              placeholder="Add information about your journey..."
              maxLength={500}
              rows={4}
              className={inputStyle}
            />

            <p className="text-xs text-gray-400 text-right">
              {formData.description.length}/500 characters
            </p>
          </div>

          {/* Error Message */}
          {error && (
            <p className="text-red-600 text-sm font-medium mt-3">
              {error}
            </p>
          )}

          {/* Buttons */}
          <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 mt-8">

            <button
              type="button"
              onClick={() =>
                navigate(
                  isEditing
                    ? "/my-published-rides"
                    : dashboardPath
                )
              }
              disabled={isSubmitting}
              className="px-6 py-3 bg-white border border-gray-300 rounded-lg font-semibold hover:bg-gray-100 transition disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-3 bg-[#00a651] text-white rounded-lg font-bold hover:bg-green-700 transition shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting
                ? isEditing
                  ? "Updating..."
                  : "Publishing..."
                : isEditing
                  ? "Update Ride"
                  : "Publish Ride"}
            </button>

          </div>

        </form>
      </main>
    </div>
  );
}

export default CreateRide;


import { useEffect, useState } from "react";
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
    vehicleType:
      existingRide?.vehicleType ||
      (existingRide?.vehicle === "Bike"
        ? "Two-wheeler"
        : existingRide?.vehicle
          ? "Four-wheeler"
          : ""),
    fuelType: existingRide?.fuelType || "Petrol",
    vehicleMileage:
      existingRide?.vehicleMileage !== null &&
      existingRide?.vehicleMileage !== undefined
        ? String(existingRide.vehicleMileage)
        : "",
    vehicleNumber: existingRide?.vehicleNumber || "",
    fuelCostEstimate: String(
      existingRide?.totalFuelCostEstimate ??
      existingRide?.fuelCostEstimate ??
      existingRide?.fuelCost ??
      ""
    ),
    description: existingRide?.description || "",
  });

  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [mileageDefaults, setMileageDefaults] = useState({});
  const [mileageLoading, setMileageLoading] = useState(false);

  const hasInitialFuelEstimate =
    isEditing &&
    existingRide?.totalFuelCostEstimate !== null &&
    existingRide?.totalFuelCostEstimate !== undefined;

  const [fuelEstimateInfo, setFuelEstimateInfo] = useState(
    hasInitialFuelEstimate
      ? {
          distanceKm: existingRide.distanceKm,
          vehicleType: existingRide.vehicleType,
          fuelType: existingRide.fuelType,
          vehicleMileage: existingRide.vehicleMileage,
          fuelPricePerLitre: existingRide.fuelPricePerLitre,
          fuelPriceLocation: existingRide.fuelPriceLocation,
          fuelPriceUpdatedAt: existingRide.fuelPriceUpdatedAt,
          totalFuelCostEstimate: existingRide.totalFuelCostEstimate,
          fuelCostPerPerson: existingRide.fuelCostPerPerson,
        }
      : null
  );
  const [fuelEstimateLoading, setFuelEstimateLoading] = useState(false);
  const [fuelEstimateError, setFuelEstimateError] = useState("");

  const hasInitialRoute =
    isEditing &&
    existingRide?.distanceKm !== null &&
    existingRide?.distanceKm !== undefined &&
    existingRide?.estimatedDurationMinutes !== null &&
    existingRide?.estimatedDurationMinutes !== undefined;

  const initialRouteKey =
    hasInitialRoute && existingRide?.source && existingRide?.destination
      ? `${existingRide.source.trim().toLowerCase()}|${existingRide.destination.trim().toLowerCase()}`
      : "";

  const [routeInfo, setRouteInfo] = useState(
    hasInitialRoute
      ? {
          distanceKm: existingRide.distanceKm,
          estimatedDurationMinutes: existingRide.estimatedDurationMinutes,
        }
      : null
  );
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState("");
  const [lastRouteKey, setLastRouteKey] = useState(initialRouteKey);

  // Get JWT token
  const getToken = () => {
    return (
      localStorage.getItem("token") ||
      sessionStorage.getItem("token")
    );
  };

  // Load default mileages from backend MongoDB configuration
  useEffect(() => {
    let cancelled = false;

    const loadDefaults = async () => {
      const token =
        localStorage.getItem("token") ||
        sessionStorage.getItem("token");

      if (!token) return;

      try {
        setMileageLoading(true);
        const response = await axios.get(
          `${API_URL}/api/rides/mileage-defaults`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (!cancelled && response.data.success) {
          const map = {};
          for (const item of response.data.defaults || []) {
            map[item.vehicleType] = item.defaultMileageKmPerLitre;
          }
          setMileageDefaults(map);
        }
      } catch (err) {
        if (!cancelled && err.response?.status === 401) {
          logout();
          navigate("/login");
        }
      } finally {
        if (!cancelled) {
          setMileageLoading(false);
        }
      }
    };

    loadDefaults();

    return () => {
      cancelled = true;
    };
  }, [logout, navigate]);

  // Format duration in minutes to readable text
  const formatDuration = (minutes) => {
    if (minutes === null || minutes === undefined) return "N/A";
    const total = Number(minutes);
    if (total < 60) {
      return `${total} ${total === 1 ? "min" : "mins"}`;
    }
    const hrs = Math.floor(total / 60);
    const mins = total % 60;
    return mins > 0
      ? `${hrs} ${hrs === 1 ? "hr" : "hrs"} ${mins} ${mins === 1 ? "min" : "mins"}`
      : `${hrs} ${hrs === 1 ? "hr" : "hrs"}`;
  };

  // Handle input changes
  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => {
      const updated = {
        ...prev,
        [name]: value,
      };

      // Restrict Bike rides to 1 passenger seat & sync vehicleType
      if (name === "vehicle") {
        if (value === "Bike") {
          updated.totalSeats = "1";
          updated.vehicleType = "Two-wheeler";
          if (mileageDefaults["Two-wheeler"] !== undefined) {
            updated.vehicleMileage = String(mileageDefaults["Two-wheeler"]);
          }
        } else if (value === "Car") {
          updated.vehicleType = "Four-wheeler";
          if (mileageDefaults["Four-wheeler"] !== undefined) {
            updated.vehicleMileage = String(mileageDefaults["Four-wheeler"]);
          }
        }
      }

      if (name === "vehicleType") {
        if (value && mileageDefaults[value] !== undefined) {
          updated.vehicleMileage = String(mileageDefaults[value]);
        }
        if (value === "Two-wheeler" && updated.vehicle === "Bike") {
          updated.totalSeats = "1";
        }
      }

      if (name === "source" || name === "destination") {
        const nextKey = `${updated.source.trim().toLowerCase()}|${updated.destination.trim().toLowerCase()}`;
        setRouteError("");

        if (hasInitialRoute && nextKey === initialRouteKey) {
          setRouteInfo({
            distanceKm: existingRide.distanceKm,
            estimatedDurationMinutes: existingRide.estimatedDurationMinutes,
          });
          setLastRouteKey(initialRouteKey);
        } else if (nextKey !== lastRouteKey) {
          setRouteInfo(null);
        }
      }

      return updated;
    });

    if (
      name === "source" ||
      name === "destination" ||
      name === "vehicleType" ||
      name === "fuelType" ||
      name === "vehicleMileage" ||
      name === "vehicle"
    ) {
      setFuelEstimateError("");
    }

    setError("");
  };

  // Estimate fuel cost via backend (route + mileage + API Mitra)
  const handleEstimateFuelCost = async (overrides = {}, showMissingError = false) => {
    const nextSource = (overrides.source ?? formData.source).trim();
    const nextDestination = (overrides.destination ?? formData.destination).trim();
    const nextVehicleType = overrides.vehicleType ?? formData.vehicleType;
    const nextFuelType = overrides.fuelType ?? formData.fuelType;
    const nextMileage = overrides.vehicleMileage ?? formData.vehicleMileage;

    if (!nextSource || !nextDestination || !nextVehicleType || !nextFuelType) {
      if (showMissingError) {
        setFuelEstimateError(
          "Please enter starting point, destination, vehicle type, and fuel type first."
        );
      }
      return;
    }

    if (nextSource.toLowerCase() === nextDestination.toLowerCase()) {
      if (showMissingError) {
        setFuelEstimateError("Starting point and destination cannot be the same.");
      }
      return;
    }

    if (nextMileage !== "" && (!Number.isFinite(Number(nextMileage)) || Number(nextMileage) <= 0)) {
      setFuelEstimateError("Vehicle mileage must be a positive number.");
      return;
    }

    const token = getToken();
    if (!token) {
      logout();
      navigate("/login");
      return;
    }

    try {
      setFuelEstimateLoading(true);
      setFuelEstimateError("");

      const response = await axios.post(
        `${API_URL}/api/rides/fuel-estimate`,
        {
          source: nextSource,
          destination: nextDestination,
          vehicle: overrides.vehicle ?? formData.vehicle,
          vehicleType: nextVehicleType,
          fuelType: nextFuelType,
          ...(nextMileage !== "" ? { vehicleMileage: Number(nextMileage) } : {}),
          ...(isEditing && existingRide?._id ? { rideId: existingRide._id } : {}),
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (response.data.success) {
        setFuelEstimateInfo(response.data);
        setRouteInfo({
          distanceKm: response.data.distanceKm,
          estimatedDurationMinutes: response.data.estimatedDurationMinutes,
        });
        setLastRouteKey(
          `${nextSource.toLowerCase()}|${nextDestination.toLowerCase()}`
        );
        setFormData((prev) => ({
          ...prev,
          vehicleMileage:
            prev.vehicleMileage === ""
              ? String(response.data.vehicleMileage)
              : prev.vehicleMileage,
          fuelCostEstimate: String(response.data.totalFuelCostEstimate),
        }));
      }
    } catch (err) {
      if (err.response?.status === 401) {
        logout();
        navigate("/login");
        return;
      }

      setFuelEstimateError(
        err.response?.data?.message ||
        "Unable to estimate fuel cost automatically."
      );
    } finally {
      setFuelEstimateLoading(false);
    }
  };

  // Calculate route distance and duration via backend OpenRouteService integration
  const handleCalculateRoute = async (force = false) => {
    const trimmedSource = formData.source.trim();
    const trimmedDestination = formData.destination.trim();

    if (!trimmedSource || !trimmedDestination) {
      if (force) {
        setRouteError("Please enter both starting point and destination.");
      }
      return;
    }

    if (trimmedSource.toLowerCase() === trimmedDestination.toLowerCase()) {
      setRouteError("Starting point and destination cannot be the same.");
      setRouteInfo(null);
      return;
    }

    const currentKey = `${trimmedSource.toLowerCase()}|${trimmedDestination.toLowerCase()}`;

    if (!force && currentKey === lastRouteKey && routeInfo) {
      return;
    }

    const token = getToken();
    if (!token) {
      logout();
      navigate("/login");
      return;
    }

    try {
      setRouteLoading(true);
      setRouteError("");

      const response = await axios.post(
        `${API_URL}/api/rides/route-preview`,
        {
          source: trimmedSource,
          destination: trimmedDestination,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (response.data.success) {
        setRouteInfo({
          distanceKm: response.data.distanceKm,
          estimatedDurationMinutes: response.data.estimatedDurationMinutes,
        });
        setLastRouteKey(currentKey);
      }
    } catch (err) {
      if (err.response?.status === 401) {
        logout();
        navigate("/login");
        return;
      }

      setRouteInfo(null);
      setLastRouteKey("");
      setRouteError(
        err.response?.data?.message ||
        "Unable to calculate driving route. Please verify the locations."
      );
    } finally {
      setRouteLoading(false);
    }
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

    // Validate vehicle type, fuel type, and custom mileage
    if (!formData.vehicleType) {
      setError("Please select a vehicle type (Two-wheeler or Four-wheeler).");
      return;
    }

    if (!formData.fuelType) {
      setError("Please select a fuel type (Petrol or Diesel).");
      return;
    }

    if (
      formData.vehicleMileage !== "" &&
      (!Number.isFinite(Number(formData.vehicleMileage)) ||
        Number(formData.vehicleMileage) <= 0)
    ) {
      setError("Vehicle mileage must be a positive number.");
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
      vehicleType: formData.vehicleType,
      fuelType: formData.fuelType,
      ...(formData.vehicleMileage !== ""
        ? { vehicleMileage: Number(formData.vehicleMileage) }
        : {}),
      vehicleNumber: formData.vehicleNumber.trim(),
      ...(formData.fuelCostEstimate !== ""
        ? { fuelCostEstimate: Number(formData.fuelCostEstimate) }
        : {}),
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
              onBlur={() => handleCalculateRoute(false)}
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
              onBlur={() => handleCalculateRoute(false)}
              placeholder="Enter destination"
              required
              className={inputStyle}
            />
          </div>

          {/* Route Distance & Duration Preview */}
          <div className="bg-[#f4faf6] border border-green-100 rounded-xl p-4 mb-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-green-700 uppercase tracking-wide">
                  Driving Route Summary
                </p>

                {routeLoading ? (
                  <p className="text-sm text-gray-600 mt-1">
                    Calculating distance and estimated travel duration...
                  </p>
                ) : routeInfo ? (
                  <div className="flex flex-wrap gap-6 mt-2 text-sm">
                    <p className="text-gray-700">
                      Distance:{" "}
                      <strong className="text-[#172033]">
                        {routeInfo.distanceKm} km
                      </strong>
                    </p>
                    <p className="text-gray-700">
                      Estimated Duration:{" "}
                      <strong className="text-[#172033]">
                        {formatDuration(routeInfo.estimatedDurationMinutes)}
                      </strong>
                    </p>
                  </div>
                ) : (
                  <p className="text-sm text-gray-500 mt-1">
                    Enter starting point and destination to calculate route distance and duration.
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => handleCalculateRoute(true)}
                disabled={routeLoading || isSubmitting}
                className="px-4 py-2 bg-white border border-green-600 text-green-700 rounded-lg text-sm font-semibold hover:bg-green-50 transition disabled:opacity-50"
              >
                {routeLoading ? "Calculating..." : "Calculate Route"}
              </button>
            </div>

            {routeError && (
              <p className="text-red-600 text-sm font-medium mt-3">
                {routeError}
              </p>
            )}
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
                Vehicle
              </label>

              <select
                name="vehicle"
                value={formData.vehicle}
                onChange={(e) => {
                  handleChange(e);
                  const nextVehicle = e.target.value;
                  const nextVehicleType =
                    nextVehicle === "Bike"
                      ? "Two-wheeler"
                      : nextVehicle === "Car"
                        ? "Four-wheeler"
                        : formData.vehicleType;
                  const nextMileage =
                    nextVehicleType && mileageDefaults[nextVehicleType] !== undefined
                      ? String(mileageDefaults[nextVehicleType])
                      : formData.vehicleMileage;
                  if (formData.source.trim() && formData.destination.trim() && nextVehicleType) {
                    handleEstimateFuelCost({
                      vehicle: nextVehicle,
                      vehicleType: nextVehicleType,
                      vehicleMileage: nextMileage,
                    });
                  }
                }}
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">

            <div className="flex flex-col gap-2 mb-5">
              <label className={labelStyle}>
                Vehicle Type
              </label>

              <select
                name="vehicleType"
                value={formData.vehicleType}
                onChange={(e) => {
                  handleChange(e);
                  const nextVehicleType = e.target.value;
                  const nextMileage =
                    nextVehicleType && mileageDefaults[nextVehicleType] !== undefined
                      ? String(mileageDefaults[nextVehicleType])
                      : "";
                  if (formData.source.trim() && formData.destination.trim() && nextVehicleType) {
                    handleEstimateFuelCost({
                      vehicleType: nextVehicleType,
                      vehicleMileage: nextMileage,
                    });
                  }
                }}
                required
                className={inputStyle}
              >
                <option value="">Select Vehicle Type</option>
                <option value="Two-wheeler">Two-wheeler</option>
                <option value="Four-wheeler">Four-wheeler</option>
              </select>
            </div>

            <div className="flex flex-col gap-2 mb-5">
              <label className={labelStyle}>
                Fuel Type
              </label>

              <select
                name="fuelType"
                value={formData.fuelType}
                onChange={(e) => {
                  handleChange(e);
                  if (formData.source.trim() && formData.destination.trim() && formData.vehicleType) {
                    handleEstimateFuelCost({ fuelType: e.target.value });
                  }
                }}
                required
                className={inputStyle}
              >
                <option value="Petrol">Petrol</option>
                <option value="Diesel">Diesel</option>
              </select>
            </div>

            <div className="flex flex-col gap-2 mb-5">
              <label className={labelStyle}>
                Vehicle Mileage (km/litre)
              </label>

              <input
                type="number"
                step="0.1"
                min="0.1"
                name="vehicleMileage"
                value={formData.vehicleMileage}
                onChange={handleChange}
                onBlur={() => {
                  if (formData.source.trim() && formData.destination.trim() && formData.vehicleType) {
                    handleEstimateFuelCost();
                  }
                }}
                placeholder={
                  mileageLoading
                    ? "Loading default..."
                    : formData.vehicleType && mileageDefaults[formData.vehicleType]
                      ? `Default: ${mileageDefaults[formData.vehicleType]} km/L`
                      : "Enter mileage (km/L)"
                }
                className={inputStyle}
              />

              {formData.vehicleType && mileageDefaults[formData.vehicleType] !== undefined && (
                <p className="text-xs text-gray-500">
                  Default for {formData.vehicleType}:{" "}
                  {mileageDefaults[formData.vehicleType]} km/litre (editable)
                </p>
              )}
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
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <h3 className="text-xl font-semibold">
              Cost Details
            </h3>

            <button
              type="button"
              onClick={() => handleEstimateFuelCost({}, true)}
              disabled={fuelEstimateLoading || isSubmitting}
              className="px-4 py-2 bg-white border border-green-600 text-green-700 rounded-lg text-sm font-semibold hover:bg-green-50 transition disabled:opacity-50"
            >
              {fuelEstimateLoading ? "Estimating..." : "Estimate Fuel Cost"}
            </button>
          </div>

          <div className="bg-[#f4faf6] border border-green-100 rounded-xl p-4 mb-5">
            <p className="text-xs font-semibold text-green-700 uppercase tracking-wide">
              Approximate Fuel Cost Breakdown
            </p>

            {fuelEstimateLoading ? (
              <p className="text-sm text-gray-600 mt-2">
                Calculating route distance and live fuel cost estimate...
              </p>
            ) : fuelEstimateInfo ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3 text-sm text-gray-700">
                <p>
                  Vehicle Type:{" "}
                  <strong className="text-[#172033]">
                    {fuelEstimateInfo.vehicleType || formData.vehicleType}
                  </strong>
                </p>
                <p>
                  Fuel Type:{" "}
                  <strong className="text-[#172033]">
                    {fuelEstimateInfo.fuelType || formData.fuelType}
                  </strong>
                </p>
                <p>
                  Mileage Used:{" "}
                  <strong className="text-[#172033]">
                    {fuelEstimateInfo.vehicleMileage} km/L
                  </strong>
                </p>
                <p>
                  Route Distance:{" "}
                  <strong className="text-[#172033]">
                    {fuelEstimateInfo.distanceKm ?? routeInfo?.distanceKm ?? "N/A"} km
                  </strong>
                </p>
                <p>
                  Fuel Price:{" "}
                  <strong className="text-[#172033]">
                    ₹{Number(fuelEstimateInfo.fuelPricePerLitre).toFixed(2)}/L
                    {fuelEstimateInfo.fuelPriceLocation
                      ? ` (${fuelEstimateInfo.fuelPriceLocation})`
                      : ""}
                  </strong>
                </p>
                <p>
                  Approx. Total Fuel Cost:{" "}
                  <strong className="text-green-700">
                    ₹{Number(fuelEstimateInfo.totalFuelCostEstimate).toFixed(2)}
                  </strong>
                </p>
                <p className="sm:col-span-2 lg:col-span-3">
                  Approx. Cost Per Person (driver included):{" "}
                  <strong className="text-green-700">
                    ₹{Number(fuelEstimateInfo.fuelCostPerPerson).toFixed(2)}
                  </strong>
                </p>
              </div>
            ) : (
              <p className="text-sm text-gray-500 mt-2">
                Select starting point, destination, vehicle type, and fuel type to compute an approximate fuel cost automatically.
              </p>
            )}

            {fuelEstimateError && (
              <p className="text-red-600 text-sm font-medium mt-3">
                {fuelEstimateError}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2 mb-5">
            <label className={labelStyle}>
              Estimated Total Fuel Cost (₹) — Approximate
            </label>

            <input
              type="number"
              step="0.01"
              name="fuelCostEstimate"
              value={formData.fuelCostEstimate}
              onChange={handleChange}
              placeholder="Calculated automatically on publish"
              min="0"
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

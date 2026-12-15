import MileageConfig from "../models/MileageConfig.js";

const FUEL_API_BASE_URL = "https://api.apimitra.in";
const FUEL_ENDPOINT = "/fuel";
const REQUEST_TIMEOUT_MS = 10000;
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

const INITIAL_DEFAULT_MILEAGES = [
    {
        vehicleType: "Two-wheeler",
        defaultMileageKmPerLitre: 45,
        description: "Initial default mileage assumption for two-wheelers"
    },
    {
        vehicleType: "Four-wheeler",
        defaultMileageKmPerLitre: 18,
        description: "Initial default mileage assumption for four-wheelers"
    }
];

export const VALID_VEHICLE_TYPES = ["Two-wheeler", "Four-wheeler"];
export const VALID_FUEL_TYPES = ["Petrol", "Diesel"];

// In-memory cache keyed by "city:<lower>" or "state:<lower>"
const fuelPriceCache = new Map();

const createServiceError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

/**
 * Ensure default mileage configuration records exist in MongoDB without duplicates.
 */
export const ensureDefaultMileages = async () => {
    await Promise.all(
        INITIAL_DEFAULT_MILEAGES.map((item) =>
            MileageConfig.updateOne(
                { vehicleType: item.vehicleType },
                { $setOnInsert: item },
                { upsert: true }
            )
        )
    );
};

/**
 * Retrieve all default mileage configurations from MongoDB.
 * @returns {Promise<Array<{ vehicleType: string, defaultMileageKmPerLitre: number }>>}
 */
export const getMileageDefaults = async () => {
    await ensureDefaultMileages();

    const configs = await MileageConfig.find({
        vehicleType: { $in: VALID_VEHICLE_TYPES }
    })
        .select("vehicleType defaultMileageKmPerLitre -_id")
        .lean();

    return configs;
};

/**
 * Resolve and validate the mileage to use for a ride.
 * @param {string} vehicleType
 * @param {number|string|null|undefined} customMileage
 * @returns {Promise<number>}
 */
export const resolveVehicleMileage = async (vehicleType, customMileage) => {
    if (!VALID_VEHICLE_TYPES.includes(vehicleType)) {
        throw createServiceError(
            "Vehicle type must be Two-wheeler or Four-wheeler.",
            400
        );
    }

    if (
        customMileage !== undefined &&
        customMileage !== null &&
        customMileage !== ""
    ) {
        const parsed = Number(customMileage);

        if (!Number.isFinite(parsed) || parsed <= 0) {
            throw createServiceError(
                "Vehicle mileage must be a positive number.",
                400
            );
        }

        return Number(parsed.toFixed(2));
    }

    await ensureDefaultMileages();

    const config = await MileageConfig.findOne({ vehicleType }).lean();

    if (!config || !Number.isFinite(config.defaultMileageKmPerLitre) || config.defaultMileageKmPerLitre <= 0) {
        const fallback = INITIAL_DEFAULT_MILEAGES.find(
            (item) => item.vehicleType === vehicleType
        );
        return fallback.defaultMileageKmPerLitre;
    }

    return config.defaultMileageKmPerLitre;
};

/**
 * Clear in-memory fuel price cache (useful for tests).
 */
export const clearFuelPriceCache = () => {
    fuelPriceCache.clear();
};

/**
 * Fetch fuel price payload from API Mitra for a city or state query, using cache.
 * Returns null if API Mitra responds 404 (location unsupported).
 */
const queryApiMitra = async (paramName, paramValue, apiKey) => {
    const trimmedValue = paramValue?.trim();
    if (!trimmedValue) return null;

    const cacheKey = `${paramName}:${trimmedValue.toLowerCase()}`;
    const cached = fuelPriceCache.get(cacheKey);

    if (cached && Date.now() < cached.expiresAt) {
        return cached.payload;
    }

    const url = new URL(`${FUEL_API_BASE_URL}${FUEL_ENDPOINT}`);
    url.searchParams.set(paramName, trimmedValue);

    let response;
    try {
        response = await fetch(url, {
            method: "GET",
            headers: {
                "x-api-key": apiKey
            },
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
        });
    } catch {
        throw createServiceError(
            "Unable to reach fuel price service. Please try again.",
            503
        );
    }

    if (response.status === 404) {
        return null;
    }

    if (response.status === 429) {
        throw createServiceError(
            "Fuel price service rate limit reached. Please try again shortly.",
            429
        );
    }

    if (response.status === 401 || response.status === 403) {
        throw createServiceError(
            "Fuel price service authentication failed.",
            502
        );
    }

    if (!response.ok) {
        throw createServiceError(
            "Fuel price service returned an unexpected error.",
            502
        );
    }

    let data;
    try {
        data = await response.json();
    } catch {
        throw createServiceError(
            "Received an invalid response from fuel price service.",
            502
        );
    }

    const priceBlock = data?.price;
    if (!priceBlock || data?.status !== "ok") {
        throw createServiceError(
            "Fuel price data was unavailable in the service response.",
            502
        );
    }

    fuelPriceCache.set(cacheKey, {
        payload: priceBlock,
        expiresAt: Date.now() + CACHE_TTL_MS
    });

    return priceBlock;
};

/**
 * Fetch fuel price (₹/litre) for the given fuelType and location (city with state fallback).
 * @param {{ fuelType: string, city?: string, state?: string }} params
 * @returns {Promise<{ fuelPricePerLitre: number, fuelPriceLocation: string, fuelPriceUpdatedAt: Date }>}
 */
export const getFuelPrice = async ({ fuelType, city, state }) => {
    if (!VALID_FUEL_TYPES.includes(fuelType)) {
        throw createServiceError(
            "Fuel type must be Petrol or Diesel.",
            400
        );
    }

    const apiKey = process.env.APIMITRA_API_KEY?.trim();

    if (!apiKey) {
        throw createServiceError(
            "Fuel price service is not configured.",
            503
        );
    }

    const fuelKey = fuelType.toLowerCase();

    let priceBlock = null;

    if (city && city.trim()) {
        priceBlock = await queryApiMitra("city", city, apiKey);
    }

    if (!priceBlock && state && state.trim()) {
        priceBlock = await queryApiMitra("state", state, apiKey);
    }

    if (!priceBlock) {
        throw createServiceError(
            "Fuel prices are unavailable for the specified location.",
            400
        );
    }

    const fuelEntry = priceBlock[fuelKey];

    if (!fuelEntry || !Number.isFinite(Number(fuelEntry.price))) {
        throw createServiceError(
            `${fuelType} price is currently unavailable for ${priceBlock.location || "this location"}.`,
            502
        );
    }

    return {
        fuelPricePerLitre: Number(Number(fuelEntry.price).toFixed(2)),
        fuelPriceLocation: priceBlock.location || city?.trim() || state?.trim(),
        fuelPriceUpdatedAt: priceBlock.updated_at
            ? new Date(priceBlock.updated_at)
            : new Date()
    };
};

/**
 * Compute approximate total fuel cost and per-person share rounded to 2 decimal places.
 * @param {{ distanceKm: number, vehicleMileage: number, fuelPricePerLitre: number, acceptedPassengerCount?: number }} params
 * @returns {{ totalFuelCostEstimate: number, fuelCostPerPerson: number }}
 */
export const calculateFuelCosts = ({
    distanceKm,
    vehicleMileage,
    fuelPricePerLitre,
    acceptedPassengerCount = 0
}) => {
    const distance = Number(distanceKm);
    const mileage = Number(vehicleMileage);
    const price = Number(fuelPricePerLitre);

    if (!Number.isFinite(distance) || distance <= 0) {
        throw createServiceError(
            "A valid positive route distance is required to calculate fuel cost.",
            400
        );
    }

    if (!Number.isFinite(mileage) || mileage <= 0) {
        throw createServiceError(
            "Vehicle mileage must be a positive number.",
            400
        );
    }

    if (!Number.isFinite(price) || price < 0) {
        throw createServiceError(
            "A valid fuel price is required to calculate fuel cost.",
            400
        );
    }

    const safePassengers = Math.max(0, Math.floor(Number(acceptedPassengerCount) || 0));
    const totalFuelCostEstimate = Number(((distance / mileage) * price).toFixed(2));
    const fuelCostPerPerson = Number(
        (totalFuelCostEstimate / (1 + safePassengers)).toFixed(2)
    );

    return {
        totalFuelCostEstimate,
        fuelCostPerPerson
    };
};

/**
 * Recalculate per-person fuel cost from stored totalFuelCostEstimate and accepted passenger count.
 * @param {number|null|undefined} totalFuelCostEstimate
 * @param {number} acceptedPassengerCount
 * @returns {number|null}
 */
export const calculatePerPersonShare = (
    totalFuelCostEstimate,
    acceptedPassengerCount = 0
) => {
    if (
        totalFuelCostEstimate === null ||
        totalFuelCostEstimate === undefined ||
        !Number.isFinite(Number(totalFuelCostEstimate))
    ) {
        return null;
    }

    const safePassengers = Math.max(0, Math.floor(Number(acceptedPassengerCount) || 0));
    return Number((Number(totalFuelCostEstimate) / (1 + safePassengers)).toFixed(2));
};

/**
 * Return a plain ride object with dynamically calculated fuelCostPerPerson
 * based on totalFuelCostEstimate (falling back to fuelCostEstimate) and
 * the distinct accepted passenger count (driver is always included).
 * @param {object} ride
 * @param {number} acceptedPassengerCount
 * @returns {object}
 */
export const enrichRideWithFuelShare = (ride, acceptedPassengerCount = 0) => {
    const rideObj = typeof ride?.toObject === "function" ? ride.toObject() : { ...ride };
    const totalCost = rideObj.totalFuelCostEstimate ?? rideObj.fuelCostEstimate ?? null;
    const safePassengers = Math.max(0, Math.floor(Number(acceptedPassengerCount) || 0));
    const fuelCostPerPerson = calculatePerPersonShare(totalCost, safePassengers);

    return {
        ...rideObj,
        ...(totalCost !== null && totalCost !== undefined ? { totalFuelCostEstimate: Number(Number(totalCost).toFixed(2)) } : {}),
        fuelCostPerPerson,
        acceptedPassengerCount: safePassengers
    };
};

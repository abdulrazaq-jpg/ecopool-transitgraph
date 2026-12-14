const GEOCODE_URL = "https://api.heigit.org/pelias/v1/search";
const DIRECTIONS_URL = "https://api.heigit.org/openrouteservice/v2/directions/driving-car";
const REQUEST_TIMEOUT_MS = 10000;
const ROUTE_CACHE_TTL_MS = 5 * 60 * 1000;

const routeCache = new Map();

const createServiceError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

/**
 * Geocode a place name using HeiGIT Pelias Geocoding API.
 * @param {string} placeName
 * @param {string} fieldLabel
 * @param {string} apiKey
 * @returns {Promise<[number, number]>} [longitude, latitude]
 */
const geocodeLocation = async (placeName, fieldLabel, apiKey) => {
    const url = new URL(GEOCODE_URL);
    url.searchParams.set("text", placeName.trim());
    url.searchParams.set("size", "1");

    let response;
    try {
        response = await fetch(url, {
            method: "GET",
            headers: {
                Authorization: apiKey
            },
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
        });
    } catch {
        throw createServiceError(
            "Unable to reach route geocoding service. Please try again.",
            503
        );
    }

    if (response.status === 429) {
        throw createServiceError(
            "Route calculation rate limit reached. Please try again shortly.",
            429
        );
    }

    if (response.status === 401 || response.status === 403) {
        throw createServiceError(
            "Routing service authentication failed.",
            502
        );
    }

    if (!response.ok) {
        throw createServiceError(
            `Unable to resolve ${fieldLabel} location right now.`,
            502
        );
    }

    let data;
    try {
        data = await response.json();
    } catch {
        throw createServiceError(
            "Received an invalid response from route geocoding service.",
            502
        );
    }

    const feature = data?.features?.[0];
    const coordinates = feature?.geometry?.coordinates;
    const properties = feature?.properties || {};

    if (
        !Array.isArray(coordinates) ||
        coordinates.length < 2 ||
        !Number.isFinite(coordinates[0]) ||
        !Number.isFinite(coordinates[1])
    ) {
        throw createServiceError(
            `Could not find a valid location for ${fieldLabel} ("${placeName.trim()}"). Please enter a clearer location.`,
            400
        );
    }

    return {
        coordinates: [coordinates[0], coordinates[1]],
        city: properties.locality || properties.name || placeName.trim(),
        state: properties.region || "",
        country: properties.country || ""
    };
};

/**
 * Calculate driving distance (km), duration (minutes), and resolved location metadata
 * using HeiGIT OpenRouteService API.
 * @param {string} source
 * @param {string} destination
 * @returns {Promise<{ distanceKm: number, estimatedDurationMinutes: number, sourceLocation: { city: string, state: string, country: string }, destinationLocation: { city: string, state: string, country: string } }>}
 */
export const calculateDrivingRoute = async (source, destination) => {
    const apiKey = process.env.OPENROUTESERVICE_API_KEY?.trim();

    if (!apiKey) {
        throw createServiceError(
            "Route calculation service is not configured.",
            503
        );
    }

    if (
        typeof source !== "string" ||
        !source.trim() ||
        typeof destination !== "string" ||
        !destination.trim()
    ) {
        throw createServiceError(
            "Starting point and destination are required to calculate the route.",
            400
        );
    }

    if (source.trim().toLowerCase() === destination.trim().toLowerCase()) {
        throw createServiceError(
            "Starting point and destination cannot be the same.",
            400
        );
    }

    const cacheKey = `${source.trim().toLowerCase()}|${destination.trim().toLowerCase()}`;
    const cached = routeCache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
        return cached.result;
    }

    const [sourceGeo, destinationGeo] = await Promise.all([
        geocodeLocation(source, "starting point", apiKey),
        geocodeLocation(destination, "destination", apiKey)
    ]);

    const sourceCoords = sourceGeo.coordinates;
    const destinationCoords = destinationGeo.coordinates;

    if (
        sourceCoords[0] === destinationCoords[0] &&
        sourceCoords[1] === destinationCoords[1]
    ) {
        throw createServiceError(
            "Starting point and destination resolved to the same location. Please provide distinct locations.",
            400
        );
    }

    let response;
    try {
        response = await fetch(DIRECTIONS_URL, {
            method: "POST",
            headers: {
                Authorization: apiKey,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                coordinates: [sourceCoords, destinationCoords]
            }),
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
        });
    } catch {
        throw createServiceError(
            "Unable to reach driving route calculation service. Please try again.",
            503
        );
    }

    if (response.status === 429) {
        throw createServiceError(
            "Route calculation rate limit reached. Please try again shortly.",
            429
        );
    }

    if (response.status === 401 || response.status === 403) {
        throw createServiceError(
            "Routing service authentication failed.",
            502
        );
    }

    if (response.status === 400 || response.status === 404) {
        throw createServiceError(
            "Could not calculate a driving route between the specified locations.",
            400
        );
    }

    if (!response.ok) {
        throw createServiceError(
            "Driving route calculation failed. Please try again.",
            502
        );
    }

    let data;
    try {
        data = await response.json();
    } catch {
        throw createServiceError(
            "Received an invalid response from driving route service.",
            502
        );
    }

    const summary = data?.routes?.[0]?.summary;

    if (
        !summary ||
        !Number.isFinite(summary.distance) ||
        !Number.isFinite(summary.duration)
    ) {
        throw createServiceError(
            "Could not retrieve route distance and duration for these locations.",
            400
        );
    }

    const distanceKm = Number((summary.distance / 1000).toFixed(2));
    const estimatedDurationMinutes =
        summary.duration > 0 ? Math.max(1, Math.round(summary.duration / 60)) : 0;

    const result = {
        distanceKm,
        estimatedDurationMinutes,
        sourceLocation: {
            city: sourceGeo.city,
            state: sourceGeo.state,
            country: sourceGeo.country
        },
        destinationLocation: {
            city: destinationGeo.city,
            state: destinationGeo.state,
            country: destinationGeo.country
        }
    };

    routeCache.set(cacheKey, {
        result,
        expiresAt: Date.now() + ROUTE_CACHE_TTL_MS
    });

    return result;
};

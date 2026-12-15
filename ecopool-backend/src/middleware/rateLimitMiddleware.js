const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_REQUESTS_PER_WINDOW = 5;

const ipBuckets = new Map();
const emailBuckets = new Map();

const isRateLimited = (store, key) => {
    if (!key) return false;

    const now = Date.now();
    const existing = store.get(key);

    if (!existing || now >= existing.resetAt) {
        store.set(key, { count: 1, resetAt: now + WINDOW_MS });
        return false;
    }

    if (existing.count >= MAX_REQUESTS_PER_WINDOW) {
        return true;
    }

    existing.count += 1;
    return false;
};

const pruneExpiredEntries = () => {
    const now = Date.now();
    for (const [key, entry] of ipBuckets.entries()) {
        if (now >= entry.resetAt) ipBuckets.delete(key);
    }
    for (const [key, entry] of emailBuckets.entries()) {
        if (now >= entry.resetAt) emailBuckets.delete(key);
    }
};

export const forgotPasswordRateLimiter = (req, res, next) => {
    if (ipBuckets.size > 500 || emailBuckets.size > 500) {
        pruneExpiredEntries();
    }

    const clientIp = req.ip || req.socket?.remoteAddress || "unknown";
    const normalizedEmail =
        typeof req.body?.email === "string"
            ? req.body.email.trim().toLowerCase()
            : "";

    if (
        isRateLimited(ipBuckets, clientIp) ||
        (normalizedEmail && isRateLimited(emailBuckets, normalizedEmail))
    ) {
        return res.status(429).json({
            success: false,
            message: "Too many password reset requests. Please try again after 15 minutes."
        });
    }

    next();
};

import jwt from "jsonwebtoken";
import User from "../models/User.js";

const authMiddleware = async (req, res, next) => {
    try {
        // 1. Get the Authorization header
        const authHeader = req.headers.authorization;

        // 2. Check whether the token exists
        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({
                success: false,
                message: "Authentication required. Please log in."
            });
        }

        // 3. Extract the token
        const token = authHeader.split(" ")[1];

        // 4. Verify the token
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        // 5. Verify user still exists and session has not been invalidated (e.g. after password reset)
        const user = await User.findById(decoded.userId).select("+tokenVersion");
        if (!user) {
            return res.status(401).json({
                success: false,
                message: "User no longer exists. Please log in again."
            });
        }

        const currentTokenVersion = user.tokenVersion ?? 0;
        const isTokenInvalidated =
            decoded.tokenVersion !== undefined
                ? decoded.tokenVersion !== currentTokenVersion
                : currentTokenVersion > 0;

        if (isTokenInvalidated) {
            return res.status(401).json({
                success: false,
                message: "Your session has expired. Please log in again."
            });
        }

      // 6. Validate the authenticated user's community
if (!["Student", "Faculty"].includes(user.accountType)) {
    return res.status(403).json({
        success: false,
        message: "Invalid user account type."
    });
}

// Attach authenticated user information to the request
req.user = {
    ...decoded,
    userId: user._id.toString(),
    accountType: user.accountType
};

        // 7. Move to the next middleware or controller
        next();

    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired token."
        });
    }
};

export default authMiddleware;
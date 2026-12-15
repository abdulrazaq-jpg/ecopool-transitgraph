import User from "../models/User.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { Readable } from "stream";
import { fileTypeFromBuffer } from "file-type";
import cloudinary from "../config/cloudinary.js";
import {
    sendPasswordResetEmail,
    getFrontendBaseUrl
} from "../services/emailService.js";

import students from "../data/students.js";
import faculty from "../data/faculty.js";

const formatUserResponse = (user) => ({
    id: user._id,
    fullName: user.fullName,
    email: user.email,
    institutionalId: user.institutionalId,
    accountType: user.accountType,
    department: user.department,
    semester: user.semester,
    division: user.division,
    section: user.section,
    contactNumber: user.contactNumber,
    profilePhoto: user.profilePhoto || null
});


// ==========================================
// REGISTER USER
// ==========================================

export const registerUser = async (req, res, next) => {
    try {
        const {
            institutionalId,
            contactNumber,
            password,
            accountType
        } = req.body;

        // 1. Validate account type
        if (!["Student", "Faculty"].includes(accountType)) {
            return res.status(400).json({
                success: false,
                message: "Invalid account type."
            });
        }

        // 2. Validate institutional ID
        if (
            typeof institutionalId !== "string" ||
            !institutionalId.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Institutional ID is required."
            });
        }

        const normalizedId = institutionalId.trim().toUpperCase();

        // 3. Validate contact number
        if (
            typeof contactNumber !== "string" ||
            !/^[6-9]\d{9}$/.test(contactNumber.trim())
        ) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid 10-digit Indian mobile number."
            });
        }

        const normalizedContactNumber = contactNumber.trim();

        // 4. Find institutional record
        let institutionalRecord;

        if (accountType === "Student") {
            institutionalRecord = students.find(
                (record) =>
                    record.institutionalId.toUpperCase() === normalizedId
            );
        } else {
            institutionalRecord = faculty.find(
                (record) =>
                    record.institutionalId.toUpperCase() === normalizedId
            );
        }

        // 5. Reject unverified institutional IDs
        if (!institutionalRecord) {
            return res.status(400).json({
                success: false,
                message: `Invalid ${accountType.toLowerCase()} institutional ID.`
            });
        }

        // 6. Get official details from institutional dataset
        const userData = {
            fullName: institutionalRecord.fullName,
            email: institutionalRecord.email.toLowerCase(),
            institutionalId: normalizedId,
            accountType,
            contactNumber: normalizedContactNumber,
            department: institutionalRecord.department || null,
            semester: institutionalRecord.semester ?? null,
            division: institutionalRecord.division || null,
            section: institutionalRecord.section || null
        };

        // 7. Check for existing email or institutional ID
        const existingUser = await User.findOne({
            $or: [
                { email: userData.email },
                { institutionalId: normalizedId }
            ]
        });

        if (existingUser) {
            if (existingUser.email === userData.email) {
                return res.status(409).json({
                    success: false,
                    message: "Email is already registered."
                });
            }

            if (existingUser.institutionalId === normalizedId) {
                return res.status(409).json({
                    success: false,
                    message: "Institutional ID is already registered."
                });
            }
        }

        // 8. Hash password
        const hashedPassword = await bcrypt.hash(password, 12);

        // 9. Create EcoPool account
        const newUser = await User.create({
            ...userData,
            password: hashedPassword
        });

        // 10. Return registration response
        return res.status(201).json({
            success: true,
            message: "Registration successful!",
            user: formatUserResponse(newUser)
        });

    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "Email or institutional ID is already registered."
            });
        }

        next(error);
    }
};


// ==========================================
// LOGIN USER
// ==========================================

export const loginUser = async (req, res, next) => {
    try {
        const { institutionalId, password } = req.body;

        const normalizedId = institutionalId.trim().toUpperCase();

        // 1. Find user by institutional ID and retrieve password
        const user = await User.findOne({
            institutionalId: normalizedId
        }).select("+password +tokenVersion");

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Invalid institutional ID or password."
            });
        }

        // 2. Verify password
        const isPasswordCorrect = await bcrypt.compare(
            password,
            user.password
        );

        if (!isPasswordCorrect) {
            return res.status(401).json({
                success: false,
                message: "Invalid institutional ID or password."
            });
        }

        // 3. Generate JWT
        const token = jwt.sign(
            {
                userId: user._id,
                tokenVersion: user.tokenVersion ?? 0
            },
            process.env.JWT_SECRET,
            { expiresIn: "1d" }
        );

        return res.status(200).json({
            success: true,
            message: "Login successful!",
            token,
            user: formatUserResponse(user)
        });

    } catch (error) {
        next(error);
    }
};


// ==========================================
// GET CURRENT AUTHENTICATED USER
// ==========================================

export const getCurrentUser = async (req, res, next) => {
    try {
        const user = await User.findById(req.user.userId);

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "User no longer exists."
            });
        }

        return res.status(200).json({
            success: true,
            user: formatUserResponse(user)
        });

    } catch (error) {
        next(error);
    }
};


// ==========================================
// UPDATE AUTHENTICATED USER PROFILE
// ==========================================

export const updateProfile = async (req, res, next) => {
    let uploadedPublicId = null;

    try {
        const user = await User.findById(req.user.userId)
            .select("+profilePhotoPublicId");

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "User no longer exists."
            });
        }

        const {
            fullName,
            contactNumber,
            department
        } = req.body;

        const previousPublicId = user.profilePhotoPublicId;

        // Upload new profile photo if provided
        if (req.file) {
            const fileType = await fileTypeFromBuffer(req.file.buffer);
            const allowedTypes = ["image/jpeg", "image/png"];

            if (!fileType || !allowedTypes.includes(fileType.mime)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid profile photo. Only JPG, JPEG and PNG images are allowed."
                });
            }

            const uploadResult = await new Promise((resolve, reject) => {
                const uploadStream = cloudinary.uploader.upload_stream(
                    {
                        folder: "ecopool/profiles",
                        resource_type: "image",
                        format: fileType.ext
                    },
                    (error, result) => {
                        if (error) {
                            reject(error);
                        } else {
                            resolve(result);
                        }
                    }
                );

                Readable.from(req.file.buffer).pipe(uploadStream);
            });

            uploadedPublicId = uploadResult.public_id;
            user.profilePhoto = uploadResult.secure_url;
            user.profilePhotoPublicId = uploadResult.public_id;
        }

        user.fullName = fullName.trim();
        user.contactNumber = contactNumber.trim();
        user.department =
            typeof department === "string" && department.trim()
                ? department.trim()
                : null;

        await user.save();

        // Remove previous Cloudinary profile photo if replaced
        if (
            uploadedPublicId &&
            previousPublicId &&
            previousPublicId !== uploadedPublicId
        ) {
            try {
                await cloudinary.uploader.destroy(previousPublicId, {
                    resource_type: "image"
                });
            } catch (cleanupError) {
                console.error(
                    "Previous profile photo cleanup failed:",
                    cleanupError.message
                );
            }
        }

        return res.status(200).json({
            success: true,
            message: "Profile updated successfully!",
            user: formatUserResponse(user)
        });

    } catch (error) {
        if (uploadedPublicId) {
            try {
                await cloudinary.uploader.destroy(uploadedPublicId, {
                    resource_type: "image"
                });
            } catch (cleanupError) {
                console.error(
                    "New profile photo cleanup failed:",
                    cleanupError.message
                );
            }
        }

        next(error);
    }
};


// ==========================================
// CHANGE PASSWORD (AUTHENTICATED)
// ==========================================

export const changePassword = async (req, res, next) => {
    try {
        const { currentPassword, newPassword } = req.body;

        const user = await User.findById(req.user.userId).select("+password");

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "User no longer exists."
            });
        }

        const isCurrentPasswordValid = await bcrypt.compare(
            currentPassword,
            user.password
        );

        if (!isCurrentPasswordValid) {
            return res.status(400).json({
                success: false,
                message: "Current password is incorrect."
            });
        }

        if (currentPassword === newPassword) {
            return res.status(400).json({
                success: false,
                message: "New password must be different from your current password."
            });
        }

        user.password = await bcrypt.hash(newPassword, 12);
        await user.save();

        return res.status(200).json({
            success: true,
            message: "Password changed successfully!"
        });

    } catch (error) {
        next(error);
    }
};


// ==========================================
// FORGOT PASSWORD
// ==========================================

export const forgotPassword = async (req, res, next) => {
    try {
        const { email } = req.body;

        const normalizedEmail = email.trim().toLowerCase();
        const user = await User.findOne({ email: normalizedEmail });

        if (user) {
            let frontendBaseUrl;
            try {
                frontendBaseUrl = getFrontendBaseUrl();
            } catch (configError) {
                return res.status(configError.statusCode || 503).json({
                    success: false,
                    message:
                        configError.message ||
                        "Unable to send password reset email right now. Please try again later."
                });
            }

            const rawToken = crypto.randomBytes(32).toString("hex");
            const hashedToken = crypto
                .createHash("sha256")
                .update(rawToken)
                .digest("hex");

            user.resetPasswordToken = hashedToken;
            user.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000);
            await user.save();

            const resetUrl = `${frontendBaseUrl}/reset-password?token=${rawToken}`;

            try {
                await sendPasswordResetEmail({
                    to: user.email,
                    fullName: user.fullName,
                    resetUrl
                });
            } catch (emailError) {
                user.resetPasswordToken = null;
                user.resetPasswordExpires = null;
                await user.save();

                return res.status(emailError.statusCode || 503).json({
                    success: false,
                    message:
                        emailError.message ||
                        "Unable to send password reset email right now. Please try again later."
                });
            }
        }

        return res.status(200).json({
            success: true,
            message: "If an account exists with this email, password reset instructions have been sent."
        });

    } catch (error) {
        next(error);
    }
};


// ==========================================
// RESET PASSWORD
// ==========================================

export const resetPassword = async (req, res, next) => {
    try {
        const { token, password } = req.body;

        const hashedToken = crypto
            .createHash("sha256")
            .update(token.trim())
            .digest("hex");

        const user = await User.findOne({
            resetPasswordToken: hashedToken
        }).select("+password +resetPasswordToken +resetPasswordExpires +tokenVersion");

        if (!user) {
            return res.status(400).json({
                success: false,
                message: "Invalid or already-used password reset link."
            });
        }

        if (!user.resetPasswordExpires || user.resetPasswordExpires <= new Date()) {
            user.resetPasswordToken = null;
            user.resetPasswordExpires = null;
            await user.save();

            return res.status(400).json({
                success: false,
                message: "This password reset link has expired. Please request a new one."
            });
        }

        user.password = await bcrypt.hash(password, 12);
        user.resetPasswordToken = null;
        user.resetPasswordExpires = null;
        user.tokenVersion = (user.tokenVersion ?? 0) + 1;
        await user.save();

        return res.status(200).json({
            success: true,
            message: "Password reset successful! You can now log in with your new password."
        });

    } catch (error) {
        next(error);
    }
};
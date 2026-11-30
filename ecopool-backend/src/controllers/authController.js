import User from "../models/User.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

import students from "../data/students.js";
import faculty from "../data/faculty.js";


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
            user: {
                id: newUser._id,
                fullName: newUser.fullName,
                email: newUser.email,
                institutionalId: newUser.institutionalId,
                accountType: newUser.accountType,
                contactNumber: newUser.contactNumber,
                department: newUser.department,
                semester: newUser.semester,
                division: newUser.division,
                section: newUser.section
            }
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
        }).select("+password");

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
            { userId: user._id },
            process.env.JWT_SECRET,
            { expiresIn: "1d" }
        );

        return res.status(200).json({
            success: true,
            message: "Login successful!",
            token,
            user: {
                id: user._id,
                fullName: user.fullName,
                email: user.email,
                institutionalId: user.institutionalId,
                accountType: user.accountType,
                contactNumber: user.contactNumber,
                department: user.department,
                semester: user.semester,
                division: user.division,
                section: user.section
            }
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
            user: {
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
                profilePhoto: user.profilePhoto
            }
        });

    } catch (error) {
        next(error);
    }
};
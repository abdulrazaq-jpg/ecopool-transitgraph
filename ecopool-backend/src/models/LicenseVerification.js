import mongoose from "mongoose";

const licenseVerificationSchema = new mongoose.Schema(
    {
        // User who owns the driving license
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            unique: true
        },

        // Cloudinary asset reference
        imagePublicId: {
            type: String,
            required: true
        },

        // Cloudinary resource metadata
        imageFormat: {
            type: String,
            required: true
        },

        imageVersion: {
            type: Number,
            required: true
        },

        // Submission status
        status: {
            type: String,
            enum: ["SUBMITTED"],
            default: "SUBMITTED"
        },

        submittedAt: {
            type: Date,
            default: Date.now
        }
    },
    {
        timestamps: true
    }
);

// Export LicenseVerification model
const LicenseVerification = mongoose.model(
    "LicenseVerification",
    licenseVerificationSchema
);

export default LicenseVerification;
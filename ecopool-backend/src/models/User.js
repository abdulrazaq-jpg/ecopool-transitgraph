import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
    {
        fullName: {
            type: String,
            required: true,
            trim: true
        },

        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },

        institutionalId: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            uppercase: true
        },

        password: {
            type: String,
            required: true,
            select: false
        },

        accountType: {
            type: String,
            required: true,
            enum: ["Student", "Faculty"]
        },

        department: {
            type: String,
            default: null
        },

        semester: {
            type: Number,
            default: null
        },

        division: {
            type: String,
            default: null
        },

        section: {
            type: String,
            default: null
        },

        contactNumber: {
            type: String,
            default: null
        },

        profilePhoto: {
            type: String,
            default: null
        },

        profilePhotoPublicId: {
            type: String,
            default: null,
            select: false
        },

        resetPasswordToken: {
            type: String,
            default: null,
            index: true,
            sparse: true,
            select: false
        },

        resetPasswordExpires: {
            type: Date,
            default: null,
            select: false
        },

        tokenVersion: {
            type: Number,
            default: 0,
            select: false
        }
    },
    {
        timestamps: true
    }
);

const User = mongoose.model("User", userSchema);

export default User;
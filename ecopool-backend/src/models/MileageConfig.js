import mongoose from "mongoose";

const mileageConfigSchema = new mongoose.Schema(
    {
        vehicleType: {
            type: String,
            required: true,
            unique: true,
            enum: ["Two-wheeler", "Four-wheeler"]
        },

        defaultMileageKmPerLitre: {
            type: Number,
            required: true,
            min: 0.1
        },

        description: {
            type: String,
            trim: true,
            default: ""
        }
    },
    {
        timestamps: true
    }
);

const MileageConfig = mongoose.model("MileageConfig", mileageConfigSchema);

export default MileageConfig;

import LicenseVerification from "../models/LicenseVerification.js";
import cloudinary from "../config/cloudinary.js";
import { fileTypeFromBuffer } from "file-type";
import { Readable } from "stream";


// ==========================================
// UPLOAD / REPLACE DRIVING LICENSE
// ==========================================

export const uploadLicense = async (req, res, next) => {
    let uploadedPublicId = null;

    try {
        // 1. Check whether an image was uploaded
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "Driving license image is required."
            });
        }

        // 2. Validate actual file content
        const fileType = await fileTypeFromBuffer(req.file.buffer);

        const allowedTypes = ["image/jpeg", "image/png"];

        if (!fileType || !allowedTypes.includes(fileType.mime)) {
            return res.status(400).json({
                success: false,
                message: "Invalid image. Only JPG, JPEG and PNG are allowed."
            });
        }

        // 3. Check authenticated user
        const userId = req.user.userId;

        // 4. Find existing license record
        const existingLicense = await LicenseVerification.findOne({
            user: userId
        });

        // Preserve previous image reference before replacement
        const previousPublicId = existingLicense
            ? existingLicense.imagePublicId
            : null;

        // 5. Upload image to Cloudinary
        const uploadResult = await new Promise((resolve, reject) => {

            const uploadStream = cloudinary.uploader.upload_stream(
                {
                    folder: "ecopool/licenses",
                    resource_type: "image",
                    type: "authenticated",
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

        // 6. Prepare license information
        const licenseData = {
            imagePublicId: uploadResult.public_id,
            imageFormat: uploadResult.format,
            imageVersion: uploadResult.version,
            status: "SUBMITTED",
            submittedAt: new Date()
        };

        // 7. Create or replace license record
        let license;

        if (existingLicense) {
            existingLicense.set(licenseData);
            license = await existingLicense.save();
        } else {
            license = await LicenseVerification.create({
                user: userId,
                ...licenseData
            });
        }

        // 8. Delete previous image after successful replacement
        if (
            previousPublicId &&
            previousPublicId !== uploadResult.public_id
        ) {
            try {
                await cloudinary.uploader.destroy(
                    previousPublicId,
                    {
                        resource_type: "image",
                        type: "authenticated"
                    }
                );
            } catch (cleanupError) {
                console.error(
                    "Previous license image cleanup failed:",
                    cleanupError.message
                );
            }
        }

        // 9. Return response
        return res.status(existingLicense ? 200 : 201).json({
            success: true,
            message: existingLicense
                ? "Driving license replaced successfully."
                : "Driving license uploaded successfully.",
            license: {
                status: license.status,
                imageFormat: license.imageFormat,
                submittedAt: license.submittedAt
            }
        });

    } catch (error) {

        // Remove newly uploaded image if database operation fails
        if (uploadedPublicId) {
            try {
                await cloudinary.uploader.destroy(
                    uploadedPublicId,
                    {
                        resource_type: "image",
                        type: "authenticated"
                    }
                );
            } catch (cleanupError) {
                console.error(
                    "New license image cleanup failed:",
                    cleanupError.message
                );
            }
        }

        next(error);
    }
};


// ==========================================
// GET CURRENT USER'S LICENSE
// ==========================================

export const getMyLicense = async (req, res, next) => {

    try {

        // 1. Find authenticated user's license
        const license = await LicenseVerification.findOne({
            user: req.user.userId
        }).select("-imagePublicId");

        // 2. Check whether license exists
        if (!license) {
            return res.status(404).json({
                success: false,
                message: "No driving license has been submitted."
            });
        }

        // 3. Return license information
        return res.status(200).json({
            success: true,
            license: {
                status: license.status,
                imageFormat: license.imageFormat,
                submittedAt: license.submittedAt
            }
        });

    } catch (error) {
        next(error);
    }

};
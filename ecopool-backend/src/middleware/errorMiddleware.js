import multer from "multer";

const errorHandler = (err, req, res, next) => {

    console.error(err.stack);

    let statusCode = err.statusCode || 500;
    let message = err.message || "Internal Server Error";

    // Handle Mongoose validation & cast errors cleanly
    if (err.name === "CastError") {
        statusCode = 400;
        message = "Invalid identifier provided.";
    } else if (err.name === "ValidationError") {
        statusCode = 400;
        message = Object.values(err.errors)
            .map((item) => item.message)
            .join(" ");
    }

    // Handle Multer errors
    if (err instanceof multer.MulterError) {

        if (err.code === "LIMIT_FILE_SIZE") {
            statusCode = 413;
            message = "File size exceeds the maximum limit of 4 MB.";
        } else {
            statusCode = 400;
            message = "Invalid file upload.";
        }
    }

    // Handle unexpected server errors safely
    if (statusCode >= 500 && process.env.NODE_ENV === "production") {
        message = "Internal Server Error";
    }

    res.status(statusCode).json({
        success: false,
        message
    });

};

export default errorHandler;
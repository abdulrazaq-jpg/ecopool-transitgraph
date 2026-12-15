import "dotenv/config";

import app from "./app.js";
import connectDB from "./config/db.js";
import { verifySmtpConnection } from "./services/emailService.js";

const PORT = process.env.PORT || 5000;

// Start the server only after connecting to MongoDB
const startServer = async () => {
    try {
        await connectDB();

        const smtpStatus = await verifySmtpConnection();
        if (smtpStatus.verified) {
            console.log(smtpStatus.message);
        } else {
            console.warn(smtpStatus.message);
        }

        app.listen(PORT, () => {
            console.log(`EcoPool backend is running on port ${PORT}`);
        });

    } catch (error) {
        console.error("Failed to start server:", error.message);
        process.exit(1);
    }
};

startServer();
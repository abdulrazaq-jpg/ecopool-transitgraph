import mongoose from "mongoose";

const cached = globalThis.__ecopoolMongoose || {
    conn: null,
    promise: null
};
globalThis.__ecopoolMongoose = cached;

const connectDB = async () => {
    if (cached.conn && mongoose.connection.readyState === 1) {
        return cached.conn;
    }

    if (!process.env.MONGODB_URI) {
        throw new Error("MONGODB_URI environment variable is not configured.");
    }

    if (!cached.promise) {
        cached.promise = mongoose
            .connect(process.env.MONGODB_URI)
            .then((connection) => {
                console.log(`MongoDB Connected: ${connection.connection.host}`);
                return connection;
            })
            .catch((error) => {
                cached.promise = null;
                throw error;
            });
    }

    cached.conn = await cached.promise;
    return cached.conn;
};

export default connectDB;
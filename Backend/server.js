require("dotenv").config({ quiet: true });
const mongoose = require("mongoose");

const PORT = process.env.PORT || 3000;

/**
 * Batch 0 (L5): start-up order is validate configuration → connect to the
 * database → listen. If any step fails the process exits with code 1 and never
 * accepts requests. Messages never include connection strings or secrets.
 */
async function start() {
    // Loading the app validates TRUST_PROXY and ALLOWED_ORIGINS (ConfigError on bad values).
    const app = require("./src/app");
    const connectDB = require("./db/db");

    await connectDB();

    // After start-up the driver reconnects by itself; these make outages visible.
    mongoose.connection.on("disconnected", () => console.error("MongoDB disconnected"));
    mongoose.connection.on("reconnected", () => console.log("MongoDB reconnected"));
    mongoose.connection.on("error", (err) => console.error(`MongoDB connection error (${err && err.name ? err.name : "Error"})`));

    const server = app.listen(PORT, () =>
        console.log(`Server running on port ${server.address().port}`)
    );

    const shutdown = (signal) => {
        console.log(`${signal} received: shutting down`);
        server.close(() => {
            mongoose.disconnect().finally(() => process.exit(0));
        });
        // Do not hang forever on open connections.
        setTimeout(() => process.exit(0), 10000).unref();
    };
    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));
}

start().catch((error) => {
    console.error(`Startup failed: ${error && error.message ? error.message : "unknown error"}`);
    // Exit non-zero once sockets have closed (an immediate process.exit() while
    // driver sockets are closing can crash on Windows); the timer is a fallback.
    process.exitCode = 1;
    mongoose.disconnect().catch(() => {}).finally(() => setTimeout(() => process.exit(1), 3000).unref());
});

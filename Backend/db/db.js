require("dotenv").config({ quiet: true });
const mongoose = require("mongoose")

const DEFAULT_SERVER_SELECTION_TIMEOUT_MS = 10000;

/** How long to wait for the database before giving up (1–60 s, default 10 s). */
function serverSelectionTimeoutMs(env = process.env) {
    const raw = env.MONGO_SERVER_SELECTION_TIMEOUT_MS;
    if (raw === undefined || String(raw).trim() === "") return DEFAULT_SERVER_SELECTION_TIMEOUT_MS;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1000 || n > 60000) {
        throw new Error("MONGO_SERVER_SELECTION_TIMEOUT_MS must be a whole number between 1000 and 60000.");
    }
    return n;
}

/**
 * Connects to the application database.
 *
 * Batch 0 (L5): a failed connection is no longer swallowed. The promise rejects
 * so the caller (server.js, operator scripts) stops instead of serving requests
 * that would only hang. The rejection never contains the connection string.
 */
async function connectDB(){
    const uri = process.env.MONGO_URI;
    if (typeof uri !== "string" || uri.trim() === "") {
        throw new Error("MONGO_URI is not set.");
    }
    // Configuration errors are reported as such, not as connection failures.
    const timeoutMs = serverSelectionTimeoutMs();
    try{
        // R2 index policy: automatic index creation is disabled on the application
        // connection. Indexes are never created, synchronized, or dropped at startup;
        // any index change must go through an explicit, reviewed procedure.
        // The connection target (MONGO_URI) and database name are unchanged.
        await mongoose.connect(uri, { autoIndex: false, serverSelectionTimeoutMS: timeoutMs })
        console.log("MongoDB connected")
    }
    catch(error){
        // Driver errors can echo host names; report only the error type.
        throw new Error(`MongoDB connection failed (${error && error.name ? error.name : "Error"}).`);
    }
}

module.exports = connectDB;

const express = require("express");
const cookieParser = require("cookie-parser");
const authRoutes = require("./routes/auth.routes");
const schoolRoutes = require("./routes/school.routes");
const studentRoutes = require("./routes/student.routes");
const userRoutes = require("./routes/user.routes");
const academicSessionRoutes = require("./routes/academicSession.routes");
const studentAcademicRecordRoutes = require("./routes/studentAcademicRecord.routes");
const cardRequirementRoutes = require("./routes/cardRequirement.routes");
const customFieldRoutes = require("./routes/customField.routes");
const { notFoundHandler, errorHandler } = require("./middlewares/error.middleware");
const { securityHeaders, requireAllowedOrigin } = require("./middlewares/security.middleware");
const { loadSecurityConfig } = require("./config/security");

// Batch 0: validated once; an invalid TRUST_PROXY / ALLOWED_ORIGINS throws here,
// so the server never starts with an unsafe setting.
const securityConfig = loadSecurityConfig(process.env);

const app = express();

// L1: do not advertise the framework in response headers.
app.disable("x-powered-by");

// Batch 0 (M4): which proxies may supply the client IP / HTTPS information.
app.set("trust proxy", securityConfig.trustProxy);

// Batch 0 (M4): security headers on every response, including errors.
app.use(securityHeaders(securityConfig));

// Batch 0: refuse cross-site state-changing requests before reading their body.
app.use(requireAllowedOrigin(securityConfig));

// Explicit JSON body cap (L3). Larger bodies get 413 from the error handler.
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

app.use("/api/auth", authRoutes);
app.use("/api/schools", schoolRoutes);
app.use("/api/students", studentRoutes);
app.use("/api/users", userRoutes);
app.use("/api/academic-sessions", academicSessionRoutes);
app.use("/api/student-academic-records", studentAcademicRecordRoutes);
app.use("/api/card-requirements", cardRequirementRoutes);
app.use("/api/custom-fields", customFieldRoutes);

// L1: JSON 404 and centralized error handling (must be registered last).
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;

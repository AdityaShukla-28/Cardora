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

const app = express();

app.use(express.json());
app.use(cookieParser());

app.use("/api/auth", authRoutes);
app.use("/api/schools", schoolRoutes);
app.use("/api/students", studentRoutes);
app.use("/api/users", userRoutes);
app.use("/api/academic-sessions", academicSessionRoutes);
app.use("/api/student-academic-records", studentAcademicRecordRoutes);
app.use("/api/card-requirements", cardRequirementRoutes);
app.use("/api/custom-fields", customFieldRoutes);

module.exports = app;
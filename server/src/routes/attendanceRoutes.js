const express = require("express");
const router = express.Router();
const attendanceController = require("../controllers/attendanceController");
const { protect, authorize } = require("../middleware/authMiddleware");

// Protected routes
router.use(protect);

router.get("/", authorize("admin", "teacher", "viewer"), attendanceController.getAttendanceByDate);
router.post("/batch", authorize("admin", "teacher", "viewer"), attendanceController.saveBatchAttendance);
router.get("/class", authorize("admin", "teacher", "viewer"), attendanceController.getClassAttendance);
router.get("/student/:studentId", authorize("admin", "teacher", "student", "parent", "viewer"), attendanceController.getStudentAttendanceSummary);
router.get("/teacher/:teacherId", authorize("admin", "teacher", "viewer"), attendanceController.getTeacherAttendanceSummary);

module.exports = router;

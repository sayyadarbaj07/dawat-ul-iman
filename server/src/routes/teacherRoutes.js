const express = require("express");
const router = express.Router();
const teacherController = require("../controllers/teacherController");
const { protect, authorize } = require("../middleware/authMiddleware");
const upload = require("../middleware/uploadMiddleware");

// All routes are protected
router.use(protect);

router.route("/")
  .get(authorize("admin", "teacher", "viewer"), teacherController.getAllTeachers)
  .post(authorize("admin"), upload.single("photo"), teacherController.createTeacher);

router.route("/me")
  .get(teacherController.getCurrentTeacher);

router.route("/:id")
  .get(authorize("admin", "teacher", "viewer"), teacherController.getTeacherById)
  .put(authorize("admin"), upload.single("photo"), teacherController.updateTeacher)
  .delete(authorize("admin"), teacherController.deleteTeacher);

module.exports = router;

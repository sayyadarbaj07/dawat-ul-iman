const { body, validationResult } = require("express-validator");

const studentValidationRules = [
  body("name").trim().notEmpty().withMessage("Name is required"),
  body("fatherName").trim().notEmpty().withMessage("Father name is required"),
  body("className")
    .if((value, { req }) => !req.body.classId || String(req.body.classId).trim() === "")
    .trim()
    .notEmpty()
    .withMessage("Class is required")
    .isIn(["diniyat", "hifz", "alimiyat", "qirat", "contemporary", "arabic", "school"])
    .withMessage("Invalid class value"),
  body("dateOfBirth")
    .optional({ nullable: true, checkFalsy: true })
    .isISO8601()
    .withMessage("Date of birth must be a valid date"),
  body("admissionDate")
    .optional({ nullable: true, checkFalsy: true })
    .isISO8601()
    .withMessage("Admission date must be a valid date"),
  body("gender")
    .optional({ nullable: true, checkFalsy: true })
    .isIn(["male", "female", "other"])
    .withMessage("Invalid gender value"),
  body("status")
    .optional({ nullable: true, checkFalsy: true })
    .isIn(["active", "inactive", "on_leave", "transferred", "completed"])
    .withMessage("Invalid status"),
  body("residential")
    .optional({ nullable: true, checkFalsy: true })
    .isBoolean()
    .withMessage("Residential must be true or false"),
  body("contactNumber").optional({ nullable: true, checkFalsy: true }).isString(),
  body("email")
    .optional({ nullable: true, checkFalsy: true })
    .isEmail()
    .withMessage("Invalid email address"),
];

const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: errors
        .array()
        .map((err) => ({ field: err.path, message: err.msg })),
    });
  }
  next();
};

module.exports = { studentValidationRules, handleValidationErrors };

const mongoose = require("mongoose");

const studentSchema = new mongoose.Schema(
  {
    studentId: {
      type: String,
      unique: true,
      trim: true,
      default: function () {
        return `STU-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      },
    },
    name: { type: String, required: true, trim: true },
    nameUrdu: { type: String, trim: true, default: "" },
    fatherName: { type: String, required: true, trim: true },
    fatherNameUrdu: { type: String, trim: true, default: "" },
    motherName: { type: String, trim: true, default: "" },
    className: {
      type: String,
      required: true,
      enum: ["diniyat", "hifz", "alimiyat", "qirat", "contemporary", "arabic"],
      default: "diniyat",
    },
    classId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Class',
      default: null
    },
    schoolClassId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Class',
      default: null
    },
    schoolClass: { type: String, trim: true, default: "" },
    studentClass: { type: String, trim: true, default: "" },
    section: { type: String, trim: true, default: "" },
    schoolSection: { type: String, trim: true, default: "" },
    rollNumber: { type: String, trim: true, default: "" },
    admissionNumber: { type: String, trim: true, default: "" },
    dateOfBirth: { type: Date, default: null },
    gender: {
      type: String,
      enum: ["male", "female", "other", ""],
      default: "",
    },
    address: { type: String, trim: true, default: "" },
    contactNumber: { type: String, trim: true, default: "" },
    email: { type: String, trim: true, lowercase: true, default: "" },
    whatsapp: { type: String, trim: true, default: "" },
    city: { type: String, trim: true, default: "" },
    district: { type: String, trim: true, default: "" },
    state: { type: String, trim: true, default: "" },
    pinCode: { type: String, trim: true, default: "" },
    guardianName: { type: String, trim: true, default: "" },
    guardianContact: { type: String, trim: true, default: "" },
    guardianRelation: { type: String, trim: true, default: "" },
    guardians: [
      {
        name: { type: String, trim: true, default: "" },
        relation: { type: String, trim: true, default: "" },
        mobile: { type: String, trim: true, default: "" },
        whatsapp: { type: String, trim: true, default: "" },
        occupation: { type: String, trim: true, default: "" },
        address: { type: String, trim: true, default: "" },
        emergencyContact: { type: Boolean, default: false }
      }
    ],
    photo: { type: String, default: "" },
    residential: { type: Boolean, default: true },
    status: {
      type: String,
      enum: ["active", "inactive", "on_leave", "transferred", "completed"],
      default: "active",
    },
    admissionDate: { type: Date, default: Date.now },
    admissionYear: { type: String, trim: true, default: "" },
    previousInstitution: { type: String, trim: true, default: "" },
    previousClass: { type: String, trim: true, default: "" },
    admissionReference: { type: String, trim: true, default: "" },
    joiningDate: { type: Date, default: null },
    attendancePercent: { type: Number, default: 0, min: 0, max: 100 },
    notes: { type: String, trim: true, default: "" },
    promotionHistory: [
      {
        fromAcademicYear: { type: String },
        toAcademicYear: { type: String },
        fromClass: { type: String },
        fromRollNumber: { type: String, default: "" },
        toClass: { type: String },
        toRollNumber: { type: String, default: "" },
        status: { type: String, enum: ["Promoted", "Failed", "Detained", "Not Promoted", ""] },
        date: { type: Date, default: Date.now },
        updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        notes: { type: String, trim: true, default: "" }
      }
    ],
    feeHistory: [
      {
        academicYear: { type: String, required: true },
        classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: false },
        className: { type: String, required: true },
        totalFee: { type: Number, required: true, default: 0 },
        date: { type: Date, default: Date.now },
        updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
      }
    ]
  },
  {
    timestamps: true,
    autoIndex: false, // Prevents automatic index build errors against pre-migration duplicates; unique index is created post-migration
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
  },
);

studentSchema.virtual("age").get(function () {
  if (!this.dateOfBirth) return undefined;
  const today = new Date();
  const birthDate = new Date(this.dateOfBirth);
  let age = today.getFullYear() - birthDate.getFullYear();
  const m = today.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  return age;
});

studentSchema.index({
  name: "text",
  nameUrdu: "text",
  fatherName: "text",
  admissionNumber: "text",
  rollNumber: "text",
});

// Non-unique index for fast rollNumber lookups and class-wise roll sorting
studentSchema.index({ rollNumber: 1 });
studentSchema.index({ classId: 1, rollNumber: 1 });

// Optimized index for heavy class-wise lookups (Exam generation, Directory, PDF reports)
studentSchema.index({ className: 1, status: 1 });

// Optimized index for classId lookup (Attendance page)
studentSchema.index({ classId: 1, status: 1 });

studentSchema.index({ schoolClassId: 1, status: 1 });

const Student = mongoose.model("Student", studentSchema);
Student.on('index', (err) => {
  if (err) console.warn("Notice: Student background index status:", err.message);
});

module.exports = Student;

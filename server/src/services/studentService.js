const Student = require("../models/studentModel");
const Class = require("../models/classModel");
const RollCounter = require("../models/rollCounterModel");
const AdmissionCounter = require("../models/admissionCounterModel");
const { transliterateUrduToEnglish, ARABIC_RE } = require("../utils/transliteration");

class StudentService {
  async _getNextAdmissionNumber() {
    let counter = await AdmissionCounter.findOneAndUpdate(
      { _id: 'global' },
      { $inc: { lastAdmissionNumber: 1 } },
      { returnDocument: 'after', upsert: false }
    );
    if (counter) return counter.lastAdmissionNumber.toString();
    
    // Find max legacy admission number safely
    const students = await Student.find({}).select("admissionNumber").lean();
    let maxAdm = 0;
    for (const student of students) {
      if (student.admissionNumber) {
        const str = student.admissionNumber.trim();
        if (/^\d+$/.test(str)) {
          const parsed = parseInt(str, 10);
          if (parsed > maxAdm) maxAdm = parsed;
        }
      }
    }
    const nextAdm = maxAdm + 1;
    
    try {
      counter = await AdmissionCounter.create({ _id: 'global', lastAdmissionNumber: nextAdm });
      return counter.lastAdmissionNumber.toString();
    } catch (e) {
      if (e.code === 11000) {
        counter = await AdmissionCounter.findOneAndUpdate(
          { _id: 'global' },
          { $inc: { lastAdmissionNumber: 1 } },
          { returnDocument: 'after' }
        );
        if (counter) return counter.lastAdmissionNumber.toString();
      }
      throw e;
    }
  }

  async _syncRollCounterMax(rollNum) {
    if (!Number.isFinite(rollNum) || rollNum <= 0) return;
    const updated = await RollCounter.findOneAndUpdate(
      { _id: "global" },
      { $max: { lastRollNumber: rollNum } },
      { returnDocument: "after", upsert: false }
    );
    if (updated) return;

    const students = await Student.find({}).select("rollNumber").lean();
    let maxRoll = rollNum;
    for (const student of students) {
      if (student.rollNumber) {
        const str = student.rollNumber.toString().trim();
        if (/^\d+$/.test(str)) {
          const parsed = parseInt(str, 10);
          if (parsed > maxRoll) maxRoll = parsed;
        }
      }
    }
    try {
      await RollCounter.create({ _id: "global", lastRollNumber: maxRoll });
    } catch (err) {
      if (err.code === 11000) {
        await RollCounter.findOneAndUpdate(
          { _id: "global" },
          { $max: { lastRollNumber: maxRoll } },
          { returnDocument: "after" }
        );
      } else {
        throw err;
      }
    }
  }

  async _getNextRollNumber() {
    // 1. Try atomic increment on global school-wide roll counter, skipping any already-assigned roll numbers
    for (let attempt = 0; attempt < 25; attempt++) {
      let counter = await RollCounter.findOneAndUpdate(
        { _id: "global" },
        { $inc: { lastRollNumber: 1 } },
        { returnDocument: "after", upsert: false }
      );

      if (!counter) {
        // 2. Counter doesn't exist yet. Seed it from max numeric rollNumber across all students
        const students = await Student.find({}).select("rollNumber").lean();
        let maxRoll = 0;
        for (const student of students) {
          if (student.rollNumber) {
            const str = student.rollNumber.toString().trim();
            if (/^\d+$/.test(str)) {
              const parsed = parseInt(str, 10);
              if (parsed > maxRoll) {
                maxRoll = parsed;
              }
            }
          }
        }

        const nextRoll = maxRoll + 1;
        try {
          counter = await RollCounter.create({
            _id: "global",
            lastRollNumber: nextRoll,
          });
        } catch (error) {
          if (error.code === 11000) {
            counter = await RollCounter.findOneAndUpdate(
              { _id: "global" },
              { $inc: { lastRollNumber: 1 } },
              { returnDocument: "after" }
            );
          } else {
            throw error;
          }
        }
      }

      if (counter) {
        const candidate = counter.lastRollNumber.toString();
        const exists = await Student.exists({ rollNumber: candidate });
        if (!exists) {
          return candidate;
        }
      }
    }

    throw new Error("Unable to allocate a unique sequential roll number after multiple attempts.");
  }

  async _checkMaintenanceLock() {
    const mongoose = require("mongoose");
    if (!mongoose.connection || mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
      const error = new Error("Service temporarily unavailable: Unable to verify maintenance lock status.");
      error.statusCode = 503;
      error.name = "ServiceUnavailableError";
      throw error;
    }

    try {
      const settings = await mongoose.connection.db.collection("system_settings").findOne({ _id: "maintenance" });
      if (settings && settings.rollMigrationLock) {
        const error = new Error("Service temporarily unavailable: School-wide roll number migration is actively running. Please retry in a moment.");
        error.statusCode = 503;
        error.name = "ServiceUnavailableError";
        throw error;
      }
    } catch (err) {
      if (err.statusCode === 503) throw err;
      const lockErr = new Error("Service temporarily unavailable: Maintenance lock verification failed.");
      lockErr.statusCode = 503;
      lockErr.name = "ServiceUnavailableError";
      throw lockErr;
    }
  }

  async createStudent(payload) {
    await this._checkMaintenanceLock();
    if (payload.classId) {
      const cls = await Class.findById(payload.classId);
      if (!cls || cls.status !== "active") {
        const error = new Error("Invalid or inactive class assigned.");
        error.name = "ValidationError";
        throw error;
      }
      // Do not dual-write className/studentClass when canonical classId is provided
      payload.className = undefined;
      payload.studentClass = undefined;
    }
    if (payload.schoolClassId) {
      const cls = await Class.findById(payload.schoolClassId);
      if (!cls || cls.status !== "active" || cls.department !== "school") {
        const error = new Error("Invalid or inactive school class assigned.");
        error.name = "ValidationError";
        throw error;
      }
    }
    
    // Do not overwrite valid existing English/Urdu names with empty strings
    if (payload.name !== undefined && String(payload.name).trim() === "") {
      delete payload.name;
    }
    if (payload.fatherName !== undefined && String(payload.fatherName).trim() === "") {
      delete payload.fatherName;
    }
    if (payload.nameUrdu !== undefined && String(payload.nameUrdu).trim() === "" && currentStudent.nameUrdu) {
      delete payload.nameUrdu;
    }
    if (payload.fatherNameUrdu !== undefined && String(payload.fatherNameUrdu).trim() === "" && currentStudent.fatherNameUrdu) {
      delete payload.fatherNameUrdu;
    }

    // Handle Urdu/English name fields independently while keeping transliteration fallback when Urdu is entered in main field
    if (payload.name && ARABIC_RE.test(payload.name)) {
      const urduUnchangedOrEmpty =
        payload.nameUrdu === undefined ||
        String(payload.nameUrdu).trim() === "" ||
        String(payload.nameUrdu).trim() === String(currentStudent.nameUrdu || "").trim();
      if (urduUnchangedOrEmpty) {
        payload.nameUrdu = payload.name;
      }
      payload.name = transliterateUrduToEnglish(payload.name);
    }
    if (payload.fatherName && ARABIC_RE.test(payload.fatherName)) {
      const fatherUrduUnchangedOrEmpty =
        payload.fatherNameUrdu === undefined ||
        String(payload.fatherNameUrdu).trim() === "" ||
        String(payload.fatherNameUrdu).trim() === String(currentStudent.fatherNameUrdu || "").trim();
      if (fatherUrduUnchangedOrEmpty) {
        payload.fatherNameUrdu = payload.fatherName;
      }
      payload.fatherName = transliterateUrduToEnglish(payload.fatherName);
    }
    
    if (payload.dateOfBirth === "") {
      payload.dateOfBirth = null;
    }
    if (payload.admissionDate === "") {
      delete payload.admissionDate;
    }
    if (payload.classId === "") {
      delete payload.classId;
    }

    const manualRoll =
      payload.rollNumber !== undefined && payload.rollNumber !== null
        ? payload.rollNumber.toString().trim()
        : "";

    if (manualRoll !== "") {
      const existingWithRoll = await Student.findOne({ rollNumber: manualRoll }).select("_id name").lean();
      if (existingWithRoll) {
        const error = new Error(`Roll number "${manualRoll}" is already assigned to another student (${existingWithRoll.name}).`);
        error.name = "ConflictError";
        error.statusCode = 409;
        throw error;
      }
      payload.rollNumber = manualRoll;
      if (/^\d+$/.test(manualRoll)) {
        const parsedRoll = Number(manualRoll);
        if (parsedRoll > 0) {
          await this._syncRollCounterMax(parsedRoll);
        }
      }
    } else {
      payload.rollNumber = await this._getNextRollNumber();
    }

    payload.admissionNumber = await this._getNextAdmissionNumber();
    try {
      const student = await Student.create(payload);
      return student;
    } catch (err) {
      throw err;
    }
  }


  async getAllStudents(query = {}) {
    const { search, status, className, classId, residential, page = 1, limit = 50, fields, skipPopulate } = query;

    const filter = {};

    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: "i" } },
        { fatherName: { $regex: search, $options: "i" } },
        { admissionNumber: { $regex: search, $options: "i" } },
        { rollNumber: { $regex: search, $options: "i" } },
      ];
    }

    if (status) filter.status = status;
    if (className) filter.className = className;
    if (classId) {
      if (typeof classId === 'object' && classId.$in) {
        const classes = await Class.find({ _id: { $in: classId.$in } }).lean();
        const schoolClassIds = classes.filter(c => c.department === 'school').map(c => c._id);
        const otherClassIds = classes.filter(c => c.department !== 'school').map(c => c._id);
        
        const classConditions = [];
        if (schoolClassIds.length > 0) classConditions.push({ schoolClassId: { $in: schoolClassIds } });
        if (otherClassIds.length > 0) classConditions.push({ classId: { $in: otherClassIds } });
        
        if (classConditions.length === 1) {
          Object.assign(filter, classConditions[0]);
        } else if (classConditions.length > 1) {
          filter.$and = filter.$and || [];
          filter.$and.push({ $or: classConditions });
        }
      } else {
        const selectedClass = await Class.findById(classId).lean();
        if (selectedClass && selectedClass.department === "school") {
          filter.schoolClassId = classId;
        } else {
          filter.classId = classId;
        }
      }
    }
    if (residential !== undefined)
      filter.residential = residential === "true" || residential === true;

    const parsedPage = Math.max(1, parseInt(page, 10));
    const parsedLimit = Math.min(parseInt(limit, 10), 5000);
    const skip = (parsedPage - 1) * parsedLimit;

    const ALLOWED_PROJECTION_FIELDS = new Set([
      "name", "nameUrdu", "fatherName", "fatherNameUrdu", "className", "classId", "schoolClassId",
      "studentClass", "section", "schoolSection", "rollNumber", "admissionNumber",
      "residential", "status", "admissionDate", "gender", "createdAt",
    ]);
    const shouldSkipPopulate = skipPopulate === "true" || skipPopulate === true;

    let studentQuery = Student.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parsedLimit);

    if (typeof fields === "string" && fields.trim()) {
      const safeFields = fields
        .split(",")
        .map((f) => f.trim())
        .filter((f) => ALLOWED_PROJECTION_FIELDS.has(f));
      if (safeFields.length > 0) {
        studentQuery = studentQuery.select(safeFields.join(" "));
      }
    }

    if (!shouldSkipPopulate) {
      studentQuery = studentQuery
        .populate("classId", "fullName department")
        .populate("schoolClassId", "fullName department");
    }

    const [total, students] = await Promise.all([
      Student.countDocuments(filter),
      studentQuery.lean(),
    ]);

    return {
      data: students,
      meta: {
        total,
        page: parsedPage,
        limit: parsedLimit,
        totalPages: Math.ceil(total / parsedLimit)
      }
    };
  }

  async getStudentById(id) {
    return Student.findById(id).populate("classId", "fullName department").populate("schoolClassId", "fullName department");
  }

  async updateStudent(id, payload) {
    await this._checkMaintenanceLock();
    if (payload.classId) {
      const cls = await Class.findById(payload.classId);
      if (!cls || cls.status !== "active") {
        const error = new Error("Invalid or inactive class assigned.");
        error.name = "ValidationError";
        throw error;
      }
      // Do not dual-write legacy strings when canonical classId is provided
      payload.className = undefined;
      payload.studentClass = undefined;
    }

    if (payload.schoolClassId) {
      const cls = await Class.findById(payload.schoolClassId);
      if (!cls || cls.status !== "active" || cls.department !== "school") {
        const error = new Error("Invalid or inactive school class assigned.");
        error.name = "ValidationError";
        throw error;
      }
    }

    if (payload.classId === "") {
      delete payload.classId;
    }
    if (payload.dateOfBirth === "") {
      payload.dateOfBirth = null;
    }
    if (payload.admissionDate === "") {
      payload.admissionDate = null;
    }

    const currentStudent = await Student.findById(id)
      .select("rollNumber name nameUrdu fatherName fatherNameUrdu")
      .lean();
    if (!currentStudent) {
      const error = new Error("Student not found");
      error.statusCode = 404;
      throw error;
    }

    // Handle manual roll number updates safely with global duplicate prevention
    if (payload.rollNumber !== undefined) {
      const targetRoll = payload.rollNumber === null ? "" : payload.rollNumber.toString().trim();
      const existingRoll =
        currentStudent.rollNumber !== undefined && currentStudent.rollNumber !== null
          ? currentStudent.rollNumber.toString().trim()
          : "";

      if (targetRoll !== existingRoll) {
        if (targetRoll === "") {
          const error = new Error("Roll number cannot be empty.");
          error.name = "ValidationError";
          error.statusCode = 400;
          throw error;
        }
        const duplicateRoll = await Student.findOne({ rollNumber: targetRoll, _id: { $ne: id } })
          .select("_id name")
          .lean();
        if (duplicateRoll) {
          const error = new Error(`Roll number "${targetRoll}" is already assigned to another student (${duplicateRoll.name}).`);
          error.name = "ConflictError";
          error.statusCode = 409;
          throw error;
        }
        payload.rollNumber = targetRoll;
        if (/^\d+$/.test(targetRoll)) {
          const parsedRoll = Number(targetRoll);
          if (parsedRoll > 0) {
            await this._syncRollCounterMax(parsedRoll);
          }
        }
      } else {
        delete payload.rollNumber;
      }
    }

    // Handle admission number updates for authorized admins with duplicate check
    if (payload.admissionNumber !== undefined) {
      const targetAdm = payload.admissionNumber === null ? "" : payload.admissionNumber.toString().trim();
      if (targetAdm === "") {
        delete payload.admissionNumber;
      } else {
        const duplicateAdm = await Student.findOne({ admissionNumber: targetAdm, _id: { $ne: id } })
          .select("_id name")
          .lean();
        if (duplicateAdm) {
          const error = new Error(`Admission number "${targetAdm}" is already assigned to another student (${duplicateAdm.name}).`);
          error.name = "ConflictError";
          error.statusCode = 409;
          throw error;
        }
        payload.admissionNumber = targetAdm;
      }
    }


    // Do not overwrite valid existing English/Urdu names with empty strings
    if (payload.name !== undefined && String(payload.name).trim() === "") {
      delete payload.name;
    }
    if (payload.fatherName !== undefined && String(payload.fatherName).trim() === "") {
      delete payload.fatherName;
    }
    if (payload.nameUrdu !== undefined && String(payload.nameUrdu).trim() === "" && currentStudent.nameUrdu) {
      delete payload.nameUrdu;
    }
    if (payload.fatherNameUrdu !== undefined && String(payload.fatherNameUrdu).trim() === "" && currentStudent.fatherNameUrdu) {
      delete payload.fatherNameUrdu;
    }

    // Handle Urdu/English name fields independently while keeping transliteration fallback when Urdu is entered in main field
    if (payload.name && ARABIC_RE.test(payload.name)) {
      const urduUnchangedOrEmpty =
        payload.nameUrdu === undefined ||
        String(payload.nameUrdu).trim() === "" ||
        String(payload.nameUrdu).trim() === String(currentStudent.nameUrdu || "").trim();
      if (urduUnchangedOrEmpty) {
        payload.nameUrdu = payload.name;
      }
      payload.name = transliterateUrduToEnglish(payload.name);
    }
    if (payload.fatherName && ARABIC_RE.test(payload.fatherName)) {
      const fatherUrduUnchangedOrEmpty =
        payload.fatherNameUrdu === undefined ||
        String(payload.fatherNameUrdu).trim() === "" ||
        String(payload.fatherNameUrdu).trim() === String(currentStudent.fatherNameUrdu || "").trim();
      if (fatherUrduUnchangedOrEmpty) {
        payload.fatherNameUrdu = payload.fatherName;
      }
      payload.fatherName = transliterateUrduToEnglish(payload.fatherName);
    }

    return Student.findByIdAndUpdate(id, payload, {
      returnDocument: 'after',
      runValidators: true,
    });
  }

  async deleteStudent(id) {
      await this._checkMaintenanceLock();
      const mongoose = require("mongoose");
      const session = await mongoose.startSession();
      session.startTransaction();

      try {
        const student = await Student.findById(id).session(session);
        if (!student) {
          await session.abortTransaction();
          session.endSession();
          throw new Error("Student not found");
        }

        const studentObjId = new mongoose.Types.ObjectId(id);

        // 1. Delete student-owned models
        const Achievement = require("../models/achievementModel");
        await Achievement.deleteMany({ studentId: studentObjId }).session(session);

        const ExamResult = require("../models/examResultModel");
        await ExamResult.deleteMany({ studentId: studentObjId }).session(session);

        const HostelAllocation = require("../models/hostelAllocationModel");
        await HostelAllocation.deleteMany({ studentId: studentObjId }).session(session);

        const StudentDocument = require("../models/studentDocumentModel");
        await StudentDocument.deleteMany({ studentId: studentObjId }).session(session);

        const StudentLearningProgress = require("../models/studentLearningProgressModel");
        await StudentLearningProgress.deleteMany({ studentId: studentObjId }).session(session);

        const StudentTimeline = require("../models/studentTimelineModel");
        await StudentTimeline.deleteMany({ studentId: studentObjId }).session(session);

        // 2. Remove student from Attendance arrays
        const Attendance = require("../models/attendanceModel");
        await Attendance.updateMany(
          { "records.studentId": studentObjId },
          { $pull: { records: { studentId: studentObjId } } }
        ).session(session);

        // 3. Safely nullify studentId in Transactions (Institutional records are kept)
        const Transaction = require("../models/transactionModel");
        await Transaction.updateMany(
          { referenceId: studentObjId },
          { $set: { referenceId: null } }
        ).session(session);

        // 4. Delete the student
        await Student.findByIdAndDelete(id).session(session);

        await session.commitTransaction();
        session.endSession();
        return { success: true };
      } catch (error) {
        await session.abortTransaction();
        session.endSession();
        throw error;
      }
    }
  async promoteStudent(id, promotionData, user) {
    await this._checkMaintenanceLock();
    const student = await Student.findById(id);
    if (!student) throw new Error("Student not found");

    if (
      promotionData.fromAcademicYear === promotionData.toAcademicYear &&
      (student.studentClass || student.className) === (promotionData.studentClass || promotionData.className)
    ) {
      throw new Error("Cannot promote to the exact same class and academic year");
    }

    let toClass = "Unknown";
    let cls = null;
    if (promotionData.classId) {
      cls = await Class.findById(promotionData.classId);
      if (cls && cls.status === "active") {
        toClass = cls.fullName;
      }
    } else {
      toClass = promotionData.toClass || promotionData.studentClass || promotionData.className;
    }

    // Preserve existing global roll number on class promotion
    const preservedRoll = student.rollNumber || "";

    const historyEntry = {
      fromAcademicYear: promotionData.fromAcademicYear,
      toAcademicYear: promotionData.toAcademicYear,
      fromClass: student.studentClass || student.className || "Unknown",
      fromRollNumber: preservedRoll,
      toClass,
      toRollNumber: preservedRoll,
      status: promotionData.status || "Promoted",
      date: new Date(),
      updatedBy: user ? user._id : null,
      notes: promotionData.notes || ""
    };

    student.promotionHistory.push(historyEntry);
    
    if (cls) {
      student.classId = cls._id;
    } else {
      if (promotionData.className) student.className = promotionData.className;
      if (promotionData.studentClass) student.studentClass = promotionData.studentClass;
    }
    if (promotionData.schoolClass) student.schoolClass = promotionData.schoolClass;

    return student.save();
  }

  async bulkPromoteStudents(studentIds, promotionData, user) {
    await this._checkMaintenanceLock();
    const mongoose = require("mongoose");
    let session = null;
    let supportsTransactions = true;

    try {
      session = await mongoose.startSession();
      session.startTransaction();
    } catch (e) {
      supportsTransactions = false;
      if (session) {
        try { session.endSession(); } catch (_) {}
        session = null;
      }
    }

    try {
      if (!Array.isArray(studentIds) || studentIds.length === 0) {
        throw new Error("No students provided for promotion");
      }
      if (!promotionData.toAcademicYear || !promotionData.studentClass) {
        throw new Error("Target academic year and class are required");
      }

      const query = Student.find({ _id: { $in: studentIds } });
      if (session && supportsTransactions) query.session(session);
      let students;
      try {
        students = await query;
      } catch (err) {
        if (err.code === 20 || err.codeName === "IllegalOperation") {
          // Fallback if standalone MongoDB does not support transactions
          supportsTransactions = false;
          if (session) {
            try { await session.abortTransaction(); } catch (_) {}
            try { session.endSession(); } catch (_) {}
            session = null;
          }
          students = await Student.find({ _id: { $in: studentIds } });
        } else {
          throw err;
        }
      }

      if (students.length !== studentIds.length) {
        throw new Error("One or more students not found");
      }

      for (const student of students) {
        if (
          promotionData.fromAcademicYear === promotionData.toAcademicYear &&
          (student.studentClass || student.className) === (promotionData.studentClass || promotionData.className)
        ) {
          throw new Error(`Student ${student.name} cannot be promoted to the same class and year`);
        }

        let toClass = "Unknown";
        let cls = null;
        if (promotionData.classId) {
          const clsQuery = Class.findById(promotionData.classId);
          if (session && supportsTransactions) clsQuery.session(session);
          cls = await clsQuery;
          if (cls && cls.status === "active") {
            toClass = cls.fullName;
          }
        } else {
          toClass = promotionData.toClass || promotionData.studentClass || promotionData.className;
        }

        // Preserve existing global roll number on bulk class promotion
        const preservedRoll = student.rollNumber || "";

        const historyEntry = {
          fromAcademicYear: promotionData.fromAcademicYear,
          toAcademicYear: promotionData.toAcademicYear,
          fromClass: student.studentClass || student.className || "Unknown",
          fromRollNumber: preservedRoll,
          toClass,
          toRollNumber: preservedRoll,
          status: promotionData.status || "Promoted",
          date: new Date(),
          updatedBy: user ? user._id : null,
          notes: promotionData.notes || ""
        };

        student.promotionHistory.push(historyEntry);
        
        if (cls) {
          student.classId = cls._id;
        } else {
          if (promotionData.className) student.className = promotionData.className;
          if (promotionData.studentClass) student.studentClass = promotionData.studentClass;
        }
        
        if (promotionData.schoolClass) student.schoolClass = promotionData.schoolClass;

        if (session && supportsTransactions) {
          await student.save({ session });
        } else {
          await student.save();
        }
      }

      if (session && supportsTransactions) {
        await session.commitTransaction();
        session.endSession();
      }
      return true;
    } catch (error) {
      if (session && supportsTransactions) {
        try { await session.abortTransaction(); } catch (_) {}
        try { session.endSession(); } catch (_) {}
      }
      throw error;
    }
  }
}

module.exports = new StudentService();

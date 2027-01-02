import React, { useEffect, useState } from "react";
import { useParams, useLocation } from "wouter";
import { motion } from "framer-motion";
import { PageHeader } from "@/components/layout/PageHeader";
import { BackButton } from "@/components/ui/BackButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/ui/EmptyState";
import { User, MapPin, Phone, Mail, Calendar, Info, FileText, CheckCircle, Clock } from "lucide-react";
import { studentApi, attendanceApi, examApi, pdfApi, teacherApi } from "@/lib/api";
import { useLanguage } from "@/context/LanguageContext";
import { formatLocalizedDate, getLocalizedStudentName, getLocalizedFatherName } from "@/utils/localizationUtils";
import { StudentDocumentManager } from "@/components/students/StudentDocumentManager";
import { StudentHostelManager } from "@/components/students/StudentHostelManager";
import { StudentTimeline } from "@/components/students/StudentTimeline";
import { StudentCurriculumTab } from '@/components/student/StudentCurriculumTab';
import { StudentCombinedResult } from '@/components/students/StudentCombinedResult';
import { useAuth } from "@/context/AuthContext";

export default function StudentProfile() {
  const { studentId } = useParams();
  const [, setLocation] = useLocation();
  const { tr, language } = useLanguage();
  
  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  const { user } = useAuth();
  
  const [diniyatAttendanceSummary, setDiniyatAttendanceSummary] = useState(null);
  const [schoolAttendanceSummary, setSchoolAttendanceSummary] = useState(null);
  const [loadingDiniyat, setLoadingDiniyat] = useState(false);
  const [loadingSchool, setLoadingSchool] = useState(false);
  const [profileContext, setProfileContext] = useState(null);
  const [teacherProfile, setTeacherProfile] = useState(null);
  
  const [academicHistory, setAcademicHistory] = useState([]);
  const [loadingAcademic, setLoadingAcademic] = useState(false);
  
  const [isExportingPDF, setIsExportingPDF] = useState(null);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        setLoading(true);
        const res = await studentApi.get(studentId);
        if (res.data) {
          const student = res.data;
          setStudent(student);

          let tProfile = null;
          if (user?.role === 'teacher') {
             try {
                 const tRes = await teacherApi.getMe();
                 tProfile = tRes.data !== undefined ? tRes.data : tRes;
                 setTeacherProfile(tProfile);
             } catch (e) {
                 console.error("Failed to fetch teacher profile", e);
             }
          }

          let teacherContext = null;
          const diniyatId = student.classId?._id || student.classId;
          const schoolId = student.schoolClassId?._id || student.schoolClassId;

          if (user?.role === 'teacher' && tProfile) {
             const assigned = (tProfile.assignedClassIds || []).map(id => id.toString());
             if (schoolId && assigned.includes(schoolId.toString())) {
                teacherContext = 'school';
             } else if (diniyatId && assigned.includes(diniyatId.toString())) {
                teacherContext = 'diniyat';
             }
             
             if (teacherContext === 'school') {
                loadAttendanceData(studentId, schoolId, 'school');
                loadAcademic(studentId, schoolId);
                setProfileContext('school');
             } else if (teacherContext === 'diniyat') {
                loadAttendanceData(studentId, diniyatId, 'diniyat');
                loadAcademic(studentId, diniyatId);
                setProfileContext('diniyat');
             } else {
                 setProfileContext(null);
                 loadAcademic(studentId, null);
             }
          } else {
             // Admin / Accountant
             console.log("[ADMIN ATTENDANCE]", {
               role: user?.role,
               diniyatClassId: student?.classId,
               schoolClassId: student?.schoolClassId,
               resolvedDiniyatId: diniyatId,
               resolvedSchoolId: schoolId
             });
             
             if (diniyatId) {
                loadAttendanceData(studentId, diniyatId, 'diniyat');
             }
             if (schoolId) {
                loadAttendanceData(studentId, schoolId, 'school');
             }
             
             if (diniyatId) {
                 setProfileContext('diniyat');
                 loadAcademic(studentId, diniyatId);
             } else if (schoolId) {
                 setProfileContext('school');
                 loadAcademic(studentId, schoolId);
             } else {
                 setProfileContext(null);
                 loadAcademic(studentId, null);
             }
          }

        } else {
          setError("Profile not found.");
        }
      } catch (err) {
        console.error(err);
        if (err.response?.status === 401 || err.response?.status === 403) {
          setError("Unauthorized to view this profile.");
        } else if (err.response?.status === 404) {
          setError("Student not found.");
        } else {
          setError("Failed to load profile.");
        }
      } finally {
        setLoading(false);
      }
    };
    if (studentId) fetchProfile();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId]);

  const loadAttendanceData = async (id, classId, type) => {
    try {
      if (type === 'diniyat') setLoadingDiniyat(true);
      if (type === 'school') setLoadingSchool(true);
      const res = await attendanceApi.getStudentSummary(id, classId);
      console.log(`[${type.toUpperCase()} ATTENDANCE RESPONSE]`, res.data);
      let summary = null;
      if (res.data && res.data.summary) {
        const s = res.data.summary;
        const attended = s.present + s.late;
        const percentage = s.total > 0 ? Math.round((attended / s.total) * 100) : 0;
        
        summary = {
          present: s.present,
          absent: s.absent,
          late: s.late,
          leave: s.leave,
          percentage: percentage
        };
      }
      if (type === 'diniyat') setDiniyatAttendanceSummary(summary);
      if (type === 'school') setSchoolAttendanceSummary(summary);
    } catch (err) {
      console.error(`[${type.toUpperCase()} ATTENDANCE ERROR]`, err);
      if (type === 'diniyat') setDiniyatAttendanceSummary(null);
      if (type === 'school') setSchoolAttendanceSummary(null);
    } finally {
      if (type === 'diniyat') setLoadingDiniyat(false);
      if (type === 'school') setLoadingSchool(false);
    }
  };

  const loadAcademic = async (id, classId) => {
    try {
      setLoadingAcademic(true);
      const res = await examApi.getStudentHistoricalResults(id, classId);
      if (res.data) setAcademicHistory(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingAcademic(false);
    }
  };

  const exportIdCard = async () => {
    setIsExportingPDF('id_card');
    try {
      await pdfApi.downloadPdf(pdfApi.getStudentIdCard(studentId, language), `ID_Card_${studentId}_${language}.pdf`);
    } catch(e) {
      alert("Failed to export ID Card");
    } finally {
      setIsExportingPDF(null);
    }
  };

  if (loading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-muted-foreground">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
          <p>{tr("common", "loading")}</p>
        </div>
      </div>
    );
  }

  if (error || !student) {
    return (
      <div className="space-y-6">
        <BackButton fallback="/students" />
        <EmptyState
          icon={User}
          title={error || "Not Found"}
          description="The student profile you are looking for does not exist or you do not have permission to view it."
          action={{
            label: "Back to Directory",
            onClick: () => setLocation("/students")
          }}
        />
      </div>
    );
  }

  // Derive class/dept from canonical classId
  const className = student.classId?.fullName || "Not Assigned";
  const department = student.classId?.department ? (tr("departments", student.classId.department) || student.classId.department) : "Not Assigned";

  const renderValue = (value) => (value ? value : "—");

  return (
    <motion.div
      className="space-y-6"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
    >
      {/* HEADER SECTION */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <BackButton fallback="/students" />
          <div className="h-20 w-20 rounded-full overflow-hidden bg-muted border-2 border-primary/20 flex items-center justify-center shrink-0">
            {student.photo ? (
              <img src={`http://localhost:5000${student.photo}`} alt={student.name} className="h-full w-full object-cover" />
            ) : (
              <User className="h-10 w-10 text-muted-foreground" />
            )}
          </div>
          <div>
            <h1 className="text-2xl font-bold" dir="auto">{getLocalizedStudentName(student, language)}</h1>
            <div className="flex flex-wrap items-center gap-2 mt-1 text-sm text-muted-foreground">
              <span dir="ltr">ID: {student.studentId}</span>
              <span>•</span>
              <span dir="ltr">Roll: {renderValue(student.rollNumber)}</span>
              <span>•</span>
              <Badge variant="outline">{className}</Badge>
              <Badge variant={student.status === "active" ? "success" : "secondary"}>
                {tr("students", student.status) || student.status}
              </Badge>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 w-full md:w-auto">
          {(user?.role === 'admin' || user?.role === 'accountant') && student?.classId && student?.schoolClassId && (
             <div className="flex items-center gap-2 mr-2 bg-muted p-1 rounded-md">
                <Button 
                   size="sm" 
                   variant={profileContext === 'diniyat' ? 'default' : 'ghost'} 
                   onClick={() => {
                       setProfileContext('diniyat');
                      const cId = student.classId?._id || student.classId;
                      loadAcademic(studentId, cId);
                   }}
                >
                   Diniyat
                </Button>
                <Button 
                   size="sm" 
                   variant={profileContext === 'school' ? 'default' : 'ghost'} 
                   onClick={() => {
                      setProfileContext('school');
                      const cId = student.schoolClassId?._id || student.schoolClassId;
                      loadAcademic(studentId, cId);
                   }}
                >
                   School
                </Button>
             </div>
          )}

          <Button variant="outline" onClick={exportIdCard} disabled={isExportingPDF === 'id_card'} className="w-full md:w-auto">
            <FileText className="w-4 h-4 mr-2" />
            Print ID Card
          </Button>
          <Button onClick={() => setLocation('/students')} className="w-full md:w-auto">
            Directory (Edit)
          </Button>
        </div>
      </div>

      {/* TABS SECTION */}
      <Tabs defaultValue="overview" className="w-full" dir={language === 'ur' ? 'rtl' : 'ltr'}>
        <div className="overflow-x-auto pb-2 -mx-4 px-4 sm:mx-0 sm:px-0">
          <TabsList className="w-max sm:w-full justify-start h-auto flex-wrap">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="personal">Personal Info</TabsTrigger>
            <TabsTrigger value="admission">Admission</TabsTrigger>
            <TabsTrigger value="guardian">Guardian</TabsTrigger>
            <TabsTrigger value="academic">Academic</TabsTrigger>
            <TabsTrigger value="curriculum">Curriculum</TabsTrigger>
            <TabsTrigger value="attendance">Attendance</TabsTrigger>
            <TabsTrigger value="hostel">Hostel</TabsTrigger>
            <TabsTrigger value="documents">Documents</TabsTrigger>
            {user?.role !== 'accountant' && (
              <TabsTrigger value="timeline">Timeline</TabsTrigger>
            )}
          </TabsList>
        </div>

        {/* 1. OVERVIEW TAB */}
        <TabsContent value="overview" className="space-y-6 mt-6">
          <Card>
            <CardHeader>
                <CardTitle>Basic Information</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm text-muted-foreground border-b pb-1 mb-2 font-semibold text-primary">{tr("students", "madrasaEducation") || "Madrasa Education"}</p>
                    <div className="space-y-2">
                      <div>
                        <p className="text-xs text-muted-foreground">Department</p>
                        <p className="text-sm font-medium">{department}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Class</p>
                        <p className="text-sm font-medium">{className}</p>
                      </div>
                    </div>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground border-b pb-1 mb-2 font-semibold text-primary">{tr("students", "schoolEducation") || "School Education"}</p>
                    <div className="space-y-2">
                      <div>
                        <p className="text-xs text-muted-foreground">{tr("students", "schoolClass") || "School Class"}</p>
                        <p className="text-sm font-medium">{student.schoolClassId?.fullName || student.schoolClass || tr("students", "notAssigned") || "Not Assigned"}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">{tr("students", "schoolSection") || "School Section"}</p>
                        <p className="text-sm font-medium">{student.schoolSection || "—"}</p>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t">
                  <div>
                    <p className="text-sm text-muted-foreground">Admission Number</p>
                    <p className="font-medium" dir="ltr">{renderValue(student.admissionNumber)}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Residential Status</p>
                    <p className="font-medium">{student.residential ? tr("students", "residential") : tr("students", "dayScholar")}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {diniyatAttendanceSummary !== null || loadingDiniyat ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Diniyat Attendance</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {loadingDiniyat ? (
                      <p className="text-sm text-muted-foreground">Loading...</p>
                    ) : diniyatAttendanceSummary ? (
                      <div className="space-y-4">
                        <div className="flex justify-between items-center">
                          <span className="text-sm font-medium">Overall</span>
                          <span className="text-lg font-bold text-primary">{diniyatAttendanceSummary.percentage}%</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-sm">
                          <div className="bg-green-100 dark:bg-green-900/20 text-green-700 dark:text-green-400 p-2 rounded">
                            Present: {diniyatAttendanceSummary.present || 0}
                          </div>
                          <div className="bg-red-100 dark:bg-red-900/20 text-red-700 dark:text-red-400 p-2 rounded">
                            Absent: {diniyatAttendanceSummary.absent || 0}
                          </div>
                          <div className="bg-yellow-100 dark:bg-yellow-900/20 text-yellow-700 dark:text-yellow-400 p-2 rounded">
                            Leave: {diniyatAttendanceSummary.leave || 0}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">No attendance data available.</p>
                    )}
                  </CardContent>
                </Card>
              ) : null}

              {schoolAttendanceSummary !== null || loadingSchool ? (
                <Card>
                  <CardHeader>
                    <CardTitle>School Attendance</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {loadingSchool ? (
                      <p className="text-sm text-muted-foreground">Loading...</p>
                    ) : schoolAttendanceSummary ? (
                      <div className="space-y-4">
                        <div className="flex justify-between items-center">
                          <span className="text-sm font-medium">Overall</span>
                          <span className="text-lg font-bold text-primary">{schoolAttendanceSummary.percentage}%</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-sm">
                          <div className="bg-green-100 dark:bg-green-900/20 text-green-700 dark:text-green-400 p-2 rounded">
                            Present: {schoolAttendanceSummary.present || 0}
                          </div>
                          <div className="bg-red-100 dark:bg-red-900/20 text-red-700 dark:text-red-400 p-2 rounded">
                            Absent: {schoolAttendanceSummary.absent || 0}
                          </div>
                          <div className="bg-yellow-100 dark:bg-yellow-900/20 text-yellow-700 dark:text-yellow-400 p-2 rounded">
                            Leave: {schoolAttendanceSummary.leave || 0}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">No attendance data available.</p>
                    )}
                  </CardContent>
                </Card>
              ) : null}
              
              {!loadingDiniyat && !loadingSchool && diniyatAttendanceSummary === null && schoolAttendanceSummary === null && (
                <Card>
                  <CardHeader>
                    <CardTitle>Attendance Summary</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground">No attendance data available.</p>
                  </CardContent>
                </Card>
              )}
          </div>
        </TabsContent>

        {/* 2. PERSONAL INFO TAB */}
        <TabsContent value="personal" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Personal Information</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
              <div>
                <p className="text-sm text-muted-foreground">Name (English)</p>
                <p className="font-medium">{renderValue(student.name)}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Name (Urdu)</p>
                <p className="font-medium" dir="rtl">{renderValue(student.nameUrdu)}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Father's Name (English)</p>
                <p className="font-medium">{renderValue(student.fatherName)}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Father's Name (Urdu)</p>
                <p className="font-medium" dir="rtl">{renderValue(student.fatherNameUrdu || getLocalizedFatherName(student, "ur"))}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Mother's Name</p>
                <p className="font-medium">{renderValue(student.motherName)}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Date of Birth</p>
                <p className="font-medium">{student.dateOfBirth ? formatLocalizedDate(student.dateOfBirth, language) : "—"}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Age</p>
                <p className="font-medium">{student.age !== undefined && student.age !== null ? `${student.age} years` : "—"}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Gender</p>
                <p className="font-medium capitalize">{renderValue(student.gender)}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Mobile</p>
                <p className="font-medium" dir="ltr">{renderValue(student.contactNumber)}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">WhatsApp</p>
                <p className="font-medium" dir="ltr">{renderValue(student.whatsapp)}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Email</p>
                <p className="font-medium" dir="ltr">{renderValue(student.email)}</p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-sm text-muted-foreground">Address</p>
                <p className="font-medium">{renderValue(student.address)}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">City</p>
                <p className="font-medium">{renderValue(student.city)}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">District</p>
                <p className="font-medium">{renderValue(student.district)}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">State</p>
                <p className="font-medium">{renderValue(student.state)}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">PIN Code</p>
                <p className="font-medium" dir="ltr">{renderValue(student.pinCode)}</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 3. ADMISSION TAB */}
        <TabsContent value="admission" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Admission Details</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
              <div>
                <p className="text-sm text-muted-foreground">Admission Number</p>
                <p className="font-medium" dir="ltr">{renderValue(student.admissionNumber)}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Admission Date</p>
                <p className="font-medium">{student.admissionDate ? formatLocalizedDate(student.admissionDate, language) : "—"}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Admission Year</p>
                <p className="font-medium" dir="ltr">{renderValue(student.admissionYear)}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Joining Date</p>
                <p className="font-medium">{student.joiningDate ? formatLocalizedDate(student.joiningDate, language) : "—"}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Previous Institution</p>
                <p className="font-medium">{renderValue(student.previousInstitution)}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Previous Class</p>
                <p className="font-medium">{renderValue(student.previousClass)}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Admission Reference</p>
                <p className="font-medium">{renderValue(student.admissionReference)}</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 4. GUARDIAN TAB */}
        <TabsContent value="guardian" className="mt-6">
          {student.guardians && student.guardians.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {student.guardians.map((g, idx) => (
                <Card key={idx} className={g.emergencyContact ? "border-primary/50" : ""}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg flex justify-between items-center">
                      <span>{g.name || "Unnamed Guardian"}</span>
                      {g.emergencyContact && <Badge variant="destructive">Emergency Contact</Badge>}
                    </CardTitle>
                    <CardDescription>{g.relation || "Unknown Relation"}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    <div className="flex gap-2 items-center"><Phone className="h-4 w-4 text-muted-foreground"/> <span dir="ltr">{renderValue(g.mobile)}</span></div>
                    {g.whatsapp && <div className="flex gap-2 items-center"><Phone className="h-4 w-4 text-muted-foreground"/> <span dir="ltr">WA: {g.whatsapp}</span></div>}
                    <div className="flex gap-2 items-center"><MapPin className="h-4 w-4 text-muted-foreground"/> <span>{renderValue(g.address)}</span></div>
                    {g.occupation && <div className="flex gap-2 items-center"><Info className="h-4 w-4 text-muted-foreground"/> <span>{g.occupation}</span></div>}
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Guardian (Legacy Data)</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {student.guardianName || student.guardianContact || student.guardianRelation ? (
                  <>
                    <div>
                      <p className="text-sm text-muted-foreground">Name</p>
                      <p className="font-medium">{renderValue(student.guardianName)}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Relation</p>
                      <p className="font-medium">{renderValue(student.guardianRelation)}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Contact</p>
                      <p className="font-medium" dir="ltr">{renderValue(student.guardianContact)}</p>
                    </div>
                  </>
                ) : (
                   <p className="text-sm text-muted-foreground sm:col-span-2">No guardian information found.</p>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* 5. ACADEMIC TAB */}
        <TabsContent value="academic" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Academic History</CardTitle>
            </CardHeader>
            <CardContent>
              {loadingAcademic ? (
                <p className="text-sm text-muted-foreground">Loading academic history...</p>
              ) : academicHistory && academicHistory.length > 0 ? (
                <div className="space-y-4">
                  {academicHistory.map((record, i) => (
                    <div key={i} className="flex justify-between items-center p-3 border rounded-md bg-muted/20">
                      <div>
                        <p className="font-medium">{record.examName || "Exam"}</p>
                        <p className="text-sm text-muted-foreground" dir="ltr">{record.academicYear}</p>
                      </div>
                      <Badge variant="outline">{record.grade || "No Grade"}</Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={FileText}
                  title="No Academic Records"
                  description="No historical academic or exam records were found for this student."
                />
              )}
            </CardContent>
          </Card>
          
          <StudentCombinedResult studentId={studentId} />
        </TabsContent>

        {/* 5.5 CURRICULUM TAB */}
        <TabsContent value="curriculum" className="mt-6">
          <StudentCurriculumTab student={student} />
        </TabsContent>

        {/* 6. ATTENDANCE TAB */}
        {/* 6. ATTENDANCE TAB */}
        <TabsContent value="attendance" className="mt-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {diniyatAttendanceSummary !== null || loadingDiniyat ? (
              <Card>
                <CardHeader>
                  <CardTitle>Attendance Records — Diniyat</CardTitle>
                </CardHeader>
                <CardContent>
                  {loadingDiniyat ? (
                     <p className="text-sm text-muted-foreground">Loading attendance...</p>
                  ) : diniyatAttendanceSummary ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
                        <div className="bg-green-50 dark:bg-green-900/10 p-4 rounded-lg border border-green-200 dark:border-green-800">
                          <p className="text-2xl font-bold text-green-600 dark:text-green-400">{diniyatAttendanceSummary.present || 0}</p>
                          <p className="text-xs text-muted-foreground">Present</p>
                        </div>
                        <div className="bg-red-50 dark:bg-red-900/10 p-4 rounded-lg border border-red-200 dark:border-red-800">
                          <p className="text-2xl font-bold text-red-600 dark:text-red-400">{diniyatAttendanceSummary.absent || 0}</p>
                          <p className="text-xs text-muted-foreground">Absent</p>
                        </div>
                        <div className="bg-yellow-50 dark:bg-yellow-900/10 p-4 rounded-lg border border-yellow-200 dark:border-yellow-800">
                          <p className="text-2xl font-bold text-yellow-600 dark:text-yellow-400">{diniyatAttendanceSummary.leave || 0}</p>
                          <p className="text-xs text-muted-foreground">Leave</p>
                        </div>
                        <div className="bg-orange-50 dark:bg-orange-900/10 p-4 rounded-lg border border-orange-200 dark:border-orange-800">
                          <p className="text-2xl font-bold text-orange-600 dark:text-orange-400">{diniyatAttendanceSummary.late || 0}</p>
                          <p className="text-xs text-muted-foreground">Late</p>
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground text-center pt-4 border-t">Full date-wise attendance is managed in the Attendance module.</p>
                    </div>
                  ) : (
                    <EmptyState
                      icon={Calendar}
                      title="No Attendance Data"
                      description="No attendance records found for this student."
                    />
                  )}
                </CardContent>
              </Card>
            ) : null}

            {schoolAttendanceSummary !== null || loadingSchool ? (
              <Card>
                <CardHeader>
                  <CardTitle>Attendance Records — School</CardTitle>
                </CardHeader>
                <CardContent>
                  {loadingSchool ? (
                     <p className="text-sm text-muted-foreground">Loading attendance...</p>
                  ) : schoolAttendanceSummary ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
                        <div className="bg-green-50 dark:bg-green-900/10 p-4 rounded-lg border border-green-200 dark:border-green-800">
                          <p className="text-2xl font-bold text-green-600 dark:text-green-400">{schoolAttendanceSummary.present || 0}</p>
                          <p className="text-xs text-muted-foreground">Present</p>
                        </div>
                        <div className="bg-red-50 dark:bg-red-900/10 p-4 rounded-lg border border-red-200 dark:border-red-800">
                          <p className="text-2xl font-bold text-red-600 dark:text-red-400">{schoolAttendanceSummary.absent || 0}</p>
                          <p className="text-xs text-muted-foreground">Absent</p>
                        </div>
                        <div className="bg-yellow-50 dark:bg-yellow-900/10 p-4 rounded-lg border border-yellow-200 dark:border-yellow-800">
                          <p className="text-2xl font-bold text-yellow-600 dark:text-yellow-400">{schoolAttendanceSummary.leave || 0}</p>
                          <p className="text-xs text-muted-foreground">Leave</p>
                        </div>
                        <div className="bg-orange-50 dark:bg-orange-900/10 p-4 rounded-lg border border-orange-200 dark:border-orange-800">
                          <p className="text-2xl font-bold text-orange-600 dark:text-orange-400">{schoolAttendanceSummary.late || 0}</p>
                          <p className="text-xs text-muted-foreground">Late</p>
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground text-center pt-4 border-t">Full date-wise attendance is managed in the Attendance module.</p>
                    </div>
                  ) : (
                    <EmptyState
                      icon={Calendar}
                      title="No Attendance Data"
                      description="No attendance records found for this student."
                    />
                  )}
                </CardContent>
              </Card>
            ) : null}
            
            {!loadingDiniyat && !loadingSchool && diniyatAttendanceSummary === null && schoolAttendanceSummary === null && (
              <div className="col-span-1 md:col-span-2">
                <Card>
                  <CardContent className="pt-6">
                    <EmptyState
                      icon={Calendar}
                      title="No Attendance Data"
                      description="No attendance records found for this student."
                    />
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        </TabsContent>

        {/* 7. HOSTEL TAB */}
        <TabsContent value="hostel" className="mt-6">
          <StudentHostelManager student={student} studentId={studentId} />
        </TabsContent>

        {/* 8. DOCUMENTS TAB */}
        <TabsContent value="documents" className="mt-6">
          <StudentDocumentManager studentId={studentId} />
        </TabsContent>

        {/* 9. TIMELINE TAB */}
        {user?.role !== 'accountant' && (
          <TabsContent value="timeline" className="mt-6">
            <StudentTimeline studentId={studentId} />
          </TabsContent>
        )}

      </Tabs>
    </motion.div>
  );
}

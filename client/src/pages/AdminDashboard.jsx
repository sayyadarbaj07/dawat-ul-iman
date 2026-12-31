import React from "react";
import {
  Users,
  GraduationCap,
  CheckCircle2,
  Wallet,
  AlertTriangle,
} from "lucide-react";
import { motion } from "framer-motion";
import { StatCard } from "@/components/ui/StatCard";
import { Skeleton } from "@/components/ui/skeleton";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/context/LanguageContext";
import { useAuth } from "@/context/AuthContext";
import { formatRs, useDashboardData } from "@/hooks/useDashboardData";
import { formatLocalizedNumber, formatLocalizedPercent } from "@/utils/localizationUtils";
import { DashboardHero } from "@/components/dashboard/DashboardHero";
import { AttendanceOverview } from "@/components/dashboard/AttendanceOverview";
import { UpcomingExams } from "@/components/dashboard/UpcomingExams";
import { StudentMixChart } from "@/components/dashboard/StudentMixChart";
import { FinanceOverview } from "@/components/dashboard/FinanceOverview";
import { QuickActions } from "@/components/dashboard/QuickActions";
import { ResidentialCard } from "@/components/dashboard/ResidentialCard";
import { NextEventCard } from "@/components/dashboard/NextEventCard";
import { ActivityFeed } from "@/components/dashboard/ActivityFeed";
import { SchoolSectionCard } from "@/components/dashboard/SchoolSectionCard";
import { sectionMotion } from "@/components/dashboard/primitives";

function DashboardSkeleton() {
  return (
    <div className="space-y-6 pb-8 sm:space-y-8">
      <Skeleton className="h-52 w-full rounded-[16px] sm:h-56" />
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4 md:gap-6">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-[140px] rounded-[16px]" />
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-3 lg:gap-6">
        <Skeleton className="h-80 rounded-[16px] lg:col-span-2" />
        <Skeleton className="h-80 rounded-[16px] lg:col-span-1" />
      </div>
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3 md:gap-6">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-80 rounded-[16px]" />
        ))}
      </div>
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3 md:gap-6">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-72 rounded-[16px]" />
        ))}
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  const { tr, language } = useLanguage();
  const { user } = useAuth();
  const { loading, data, error, retry } = useDashboardData(user);

  if (loading) {
    return <DashboardSkeleton />;
  }

  if (!data) {
    return (
      <Card className="mx-auto mt-10 max-w-lg p-8 text-center space-y-4">
        <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-foreground">
            {language === "ur" ? "ڈیش بورڈ لوڈ نہیں ہو سکا" : "Unable to load dashboard"}
          </h2>
          <p className="text-sm text-muted-foreground">
            {error ||
              (language === "ur"
                ? "سرور سے جواب ملنے میں زیادہ وقت لگ گیا یا خرابی پیش آئی۔ براہِ کرم دوبارہ کوشش کریں۔"
                : "The server took too long to respond or returned an error. Please try again.")}
          </p>
        </div>
        <Button onClick={retry} variant="outline">
          {language === "ur" ? "دوبارہ کوشش کریں" : "Retry"}
        </Button>
      </Card>
    );
  }

  const canAccess = data.canAccess;
  const attendanceValue = data.attendance.marked
    ? `${formatLocalizedNumber(data.attendance.present, language)}/${formatLocalizedNumber(data.attendance.enrolled || data.attendance.present + data.attendance.absent, language)}`
    : "—";
  const attendanceSubtitle = data.attendance.marked
    ? `${formatLocalizedNumber(data.attendance.present, language)} ${tr("attendance", "present")} · ${formatLocalizedNumber(data.attendance.absent, language)} ${tr("attendance", "absent")}`
    : tr("dashboard", "noAttendanceToday");

  return (
    <motion.div
      className="min-w-0 space-y-6 pb-8 sm:space-y-8"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
    >
      <motion.div variants={sectionMotion}>
        <DashboardHero
          userName={user?.name || tr("common", "guest")}
          canAccess={canAccess}
        />
      </motion.div>

      <motion.div
        variants={sectionMotion}
        className="grid auto-rows-fr gap-5 md:grid-cols-2 xl:grid-cols-4 md:gap-6"
      >
        {data.studentCount != null && (
          <StatCard
            title={tr("dashboard", "totalStudents")}
            value={data.studentCount}
            subtitle={
              data.admittedThisMonth
                ? tr("dashboard", "admittedThisMonth", {
                    count: data.admittedThisMonth,
                  })
                : undefined
            }
            sparkline={data.studentSpark}
            icon={<Users />}
            iconClassName="bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"
            accentClassName="bg-emerald-500"
            className=""
            delay={0}
          />
        )}
        {data.teacherCount != null && (
          <StatCard
            title={tr("dashboard", "activeTeachers")}
            value={data.teacherCount}
            icon={<GraduationCap />}
            iconClassName="bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400"
            accentClassName="bg-blue-500"
            className=""
            delay={0.06}
          />
        )}
        {data.attendanceOk && (
          <StatCard
            title={tr("dashboard", "todaysAttendance")}
            value={attendanceValue}
            subtitle={attendanceSubtitle}
            trend={
              data.attendance.marked && data.attendance.percent != null
                ? {
                    value: formatLocalizedPercent(data.attendance.percent, language),
                    isPositive: data.attendance.percent >= 75,
                  }
                : undefined
            }
            icon={<CheckCircle2 />}
            iconClassName="bg-orange-50 text-orange-600 dark:bg-orange-500/10 dark:text-orange-400"
            accentClassName="bg-orange-500"
            className=""
            delay={0.12}
          />
        )}
        {data.canShowFinance && data.balance != null && (
          <StatCard
            title={tr("dashboard", "accountBalance")}
            value={formatRs(data.balance, language)}
            icon={<Wallet />}
            iconClassName="bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400"
            accentClassName="bg-amber-500"
            className=""
            delay={0.18}
          />
        )}
      </motion.div>

      <motion.div variants={sectionMotion} className="grid min-w-0 items-stretch gap-5 lg:grid-cols-3 lg:gap-6">
        {data.attendanceOk && (
          <div className="min-w-0 lg:col-span-2">
            <AttendanceOverview
              attendance={data.attendance}
              canAccess={canAccess}
            />
          </div>
        )}
        {data.examsOk && (
          <div className={data.attendanceOk ? "min-w-0 lg:col-span-1" : "min-w-0 lg:col-span-3"}>
            <UpcomingExams exams={data.upcomingExams} canAccess={canAccess} />
          </div>
        )}
      </motion.div>

      {data.schoolOverview && (
        <motion.div variants={sectionMotion}>
          <SchoolSectionCard
            schoolOverview={data.schoolOverview}
            canAccess={canAccess}
          />
        </motion.div>
      )}

      <motion.div
        variants={sectionMotion}
        className="grid min-w-0 items-stretch gap-5 md:grid-cols-2 xl:grid-cols-[1fr_1.35fr_1fr] md:gap-6"
      >
        {data.studentListOk && (
          <StudentMixChart mix={data.studentMix} total={data.studentCount} />
        )}
        {data.financeListOk && (
          <FinanceOverview
            chart={data.financeChart}
            transactions={data.recentTransactions}
            canAccess={canAccess}
          />
        )}
        <QuickActions canAccess={canAccess} />
      </motion.div>

      <motion.div
        variants={sectionMotion}
        className="grid min-w-0 items-stretch gap-5 md:grid-cols-2 xl:grid-cols-3 md:gap-6"
      >
        {data.studentListOk && (
          <ResidentialCard
            residential={data.residential}
            dayScholars={data.dayScholars}
            total={data.studentCount || 0}
          />
        )}
        {data.eventsOk && (
          <NextEventCard event={data.nextEvent} canAccess={canAccess} />
        )}
        <ActivityFeed
          logs={data.activityLogs}
          transactions={
            data.logsOk ? [] : data.financeListOk ? data.recentTransactions : []
          }
          events={data.logsOk || data.financeListOk ? [] : data.weekAlerts}
          meetings={
            data.logsOk || data.financeListOk || data.weekAlerts?.length
              ? []
              : data.upcomingMeetings
          }
          canAccess={canAccess}
        />
      </motion.div>
    </motion.div>
  );
}

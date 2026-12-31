import { Link } from "wouter";
import { School, Users, CheckCircle2, XCircle, Clock, Percent } from "lucide-react";
import { CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/context/LanguageContext";
import { formatLocalizedNumber, formatLocalizedPercent } from "@/utils/localizationUtils";
import { DashCard, DashEmpty, DashHeader, SoftProgress } from "./primitives";

export function SchoolSectionCard({ schoolOverview, canAccess }) {
  const { language } = useLanguage();
  const isUr = language === "ur";

  if (!schoolOverview) return null;

  const {
    totalStudents = 0,
    present = 0,
    absent = 0,
    pending = 0,
    percent = null,
    classes = [],
  } = schoolOverview;

  const summaryTiles = [
    {
      label: isUr ? "کل اسکول طلبہ" : "Total School Students",
      value: formatLocalizedNumber(totalStudents, language),
      icon: Users,
      tone: "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300",
    },
    {
      label: isUr ? "آج حاضر" : "Today's Present",
      value: formatLocalizedNumber(present, language),
      icon: CheckCircle2,
      tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300",
    },
    {
      label: isUr ? "آج غیر حاضر" : "Today's Absent",
      value: formatLocalizedNumber(absent, language),
      icon: XCircle,
      tone: "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300",
    },
    {
      label: isUr ? "حاضری باقی" : "Attendance Pending",
      value: formatLocalizedNumber(pending, language),
      icon: Clock,
      tone: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300",
    },
    {
      label: isUr ? "آج کی حاضری فیصد" : "Today's Attendance %",
      value: percent != null ? formatLocalizedPercent(percent, language) : "—",
      icon: Percent,
      tone: "bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300",
    },
  ];

  return (
    <DashCard className="flex flex-col">
      <DashHeader
        title={isUr ? "اسکول سیکشن — طلبہ اور حاضری" : "School Section — Students & Attendance"}
        description={
          isUr
            ? "صرف اسکول کی کلاسز کے طلبہ کی تعداد اور آج کی حاضری (دینیات سے علیحدہ)"
            : "School-only student count and today's attendance (separate from Diniyat/Madrasa)"
        }
        action={
          canAccess?.("/attendance") ? (
            <Button
              asChild
              size="sm"
              variant="outline"
              className="min-h-[34px] rounded-[10px] border-slate-200 dark:border-slate-800 bg-transparent hover:bg-slate-50 dark:hover:bg-slate-900 font-bold text-slate-700 dark:text-slate-300"
            >
              <Link href="/attendance">{isUr ? "حاضری دیکھیں" : "View Attendance"}</Link>
            </Button>
          ) : null
        }
      />
      <CardContent className="flex flex-1 flex-col gap-5 p-5 pt-0 sm:p-6 sm:pt-0">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {summaryTiles.map((tile) => {
            const Icon = tile.icon;
            return (
              <div
                key={tile.label}
                className={`rounded-[12px] px-4 py-3 ${tile.tone}`}
              >
                <div className="flex items-center justify-between gap-2 text-[12px] font-semibold opacity-85">
                  <span className="truncate">{tile.label}</span>
                  <Icon className="h-4 w-4 shrink-0" />
                </div>
                <div className="mt-1.5 text-[22px] font-[750] tabular-nums tracking-[-0.02em]">
                  {tile.value}
                </div>
              </div>
            );
          })}
        </div>

        {classes.length === 0 ? (
          <DashEmpty
            icon={School}
            message={isUr ? "کوئی اسکول کلاس تفویض نہیں" : "No School classes found"}
            description={
              isUr
                ? "اسکول ڈیپارٹمنٹ کی کلاسز شامل یا تفویض ہونے کے بعد یہاں تفصیل نظر آئے گی۔"
                : "Class-wise School counts and attendance will appear once School classes are assigned."
            }
          />
        ) : (
          <div className="space-y-3">
            <div className="text-[13px] font-bold text-slate-700 dark:text-slate-300">
              {isUr ? "کلاس کے لحاظ سے اسکول طلبہ اور آج کی حاضری" : "Class-wise School Students & Today's Attendance"}
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {classes.map((cls) => (
                <div
                  key={cls._id}
                  className="rounded-[12px] border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[13.5px] font-bold text-slate-800 dark:text-slate-200">
                      {cls.name}
                      {cls.section ? ` (${cls.section})` : ""}
                    </span>
                    <span className="shrink-0 rounded-full bg-indigo-100 dark:bg-indigo-500/20 px-2.5 py-0.5 text-[11.5px] font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
                      {formatLocalizedNumber(cls.studentCount, language)}{" "}
                      {isUr ? "طلبہ" : "Students"}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold tabular-nums">
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {isUr ? "حاضر:" : "P:"} {formatLocalizedNumber(cls.present, language)}
                    </span>
                    <span className="text-rose-600 dark:text-rose-400">
                      {isUr ? "غیر حاضر:" : "A:"} {formatLocalizedNumber(cls.absent, language)}
                    </span>
                    <span className="text-amber-600 dark:text-amber-400">
                      {isUr ? "باقی:" : "Pending:"} {formatLocalizedNumber(cls.pending, language)}
                    </span>
                    <span className="ml-auto text-slate-600 dark:text-slate-400">
                      {cls.percent != null ? formatLocalizedPercent(cls.percent, language) : "—"}
                    </span>
                  </div>
                  <SoftProgress value={cls.percent ?? 0} />
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </DashCard>
  );
}

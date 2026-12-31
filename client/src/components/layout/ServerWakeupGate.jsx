import React, { useEffect, useState } from "react";
import { RefreshCw, Server, AlertCircle } from "lucide-react";
import { API_BASE } from "@/lib/api/request";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/context/LanguageContext";

const MAX_WAKEUP_MS = 75000;
const GRACE_THRESHOLD_MS = 700;
const ATTEMPT_TIMEOUT_MS = 25000;
const BACKOFF_DELAYS_MS = [3000, 5000, 8000, 10000];

// Module-level deduplication prevents duplicate wake-up requests under React StrictMode
let activeWakeupPromise = null;
let serverReady = false;

export function resetServerWakeupForTest() {
  activeWakeupPromise = null;
  serverReady = false;
}

export async function wakeUpBackend({
  apiBase = API_BASE,
  fetchFn = fetch,
  maxWaitMs = MAX_WAKEUP_MS,
  attemptTimeoutMs = ATTEMPT_TIMEOUT_MS,
  backoffDelays = BACKOFF_DELAYS_MS,
} = {}) {
  if (serverReady) return true;
  if (activeWakeupPromise) return activeWakeupPromise;

  activeWakeupPromise = (async () => {
    const deadline = Date.now() + maxWaitMs;
    let attempt = 0;

    while (Date.now() < deadline) {
      const remaining = deadline - Date.now();
      const timeoutMs = Math.min(attemptTimeoutMs, remaining);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const res = await fetchFn(`${apiBase}/health`, {
          method: "GET",
          cache: "no-store",
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (res.ok) {
          serverReady = true;
          return true;
        }
      } catch {
        clearTimeout(timer);
      }

      const timeLeft = deadline - Date.now();
      if (timeLeft <= 0) break;

      const delay = Math.min(
        backoffDelays[Math.min(attempt, backoffDelays.length - 1)],
        timeLeft
      );
      attempt += 1;
      await new Promise((r) => setTimeout(r, delay));
    }

    return false;
  })().finally(() => {
    if (!serverReady) {
      activeWakeupPromise = null;
    }
  });

  return activeWakeupPromise;
}

export function ServerWakeupGate({ children }) {
  const { language } = useLanguage();
  const isUr = language === "ur";

  const [ready, setReady] = useState(serverReady);
  const [showOverlay, setShowOverlay] = useState(false);
  const [phaseMessage, setPhaseMessage] = useState("connecting");
  const [timedOut, setTimedOut] = useState(false);
  const [attemptKey, setAttemptKey] = useState(0);

  useEffect(() => {
    if (serverReady) {
      setReady(true);
      return;
    }

    let cancelled = false;
    setTimedOut(false);
    setPhaseMessage("connecting");

    const graceTimer = setTimeout(() => {
      if (!cancelled && !serverReady) {
        setShowOverlay(true);
      }
    }, GRACE_THRESHOLD_MS);

    const phaseTimer = setTimeout(() => {
      if (!cancelled && !serverReady) {
        setPhaseMessage("starting");
      }
    }, 4500);

    wakeUpBackend().then((ok) => {
      if (cancelled) return;
      clearTimeout(graceTimer);
      clearTimeout(phaseTimer);
      if (ok) {
        setReady(true);
        setShowOverlay(false);
      } else {
        setShowOverlay(true);
        setTimedOut(true);
      }
    });

    return () => {
      cancelled = true;
      clearTimeout(graceTimer);
      clearTimeout(phaseTimer);
    };
  }, [attemptKey]);

  const handleRetry = () => {
    activeWakeupPromise = null;
    serverReady = false;
    setTimedOut(false);
    setShowOverlay(true);
    setAttemptKey((k) => k + 1);
  };

  if (ready) {
    return children;
  }

  // During the initial 700ms grace period on warm loads, render nothing to avoid flicker
  if (!showOverlay) {
    return null;
  }

  const titleText = timedOut
    ? isUr
      ? "سرور سے رابطہ نہیں ہو سکا"
      : "Unable to connect to server"
    : phaseMessage === "connecting"
      ? isUr
        ? "سرور سے رابطہ ہو رہا ہے..."
        : "Connecting to server..."
      : isUr
        ? "ایپلیکیشن شروع ہو رہی ہے..."
        : "Starting application...";

  const subtitleText = timedOut
    ? isUr
      ? "سرور جواب دینے میں معمول سے زیادہ وقت لے رہا ہے۔ براہِ کرم دوبارہ کوشش کریں۔"
      : "The server took longer than expected to wake up. Please try again."
    : isUr
      ? "غیر فعال رہنے کے بعد سرور کو جاگنے میں تقریباً ایک منٹ لگ سکتا ہے۔"
      : "Waking up the server after inactivity. This may take up to a minute.";

  return (
    <div
      className="flex min-h-screen items-center justify-center bg-slate-50 px-4 dark:bg-slate-950"
      dir={isUr ? "rtl" : "ltr"}
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
          {timedOut ? (
            <AlertCircle className="h-7 w-7 text-amber-500" />
          ) : (
            <Server className="h-7 w-7 animate-pulse" />
          )}
        </div>

        <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          {titleText}
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          {subtitleText}
        </p>

        {!timedOut ? (
          <div className="mt-6 flex items-center justify-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            <span className="h-2 w-2 animate-ping rounded-full bg-emerald-500" />
            <span>{isUr ? "براہِ کرم انتظار کریں..." : "Please wait..."}</span>
          </div>
        ) : (
          <div className="mt-6">
            <Button onClick={handleRetry} className="gap-2 bg-emerald-600 hover:bg-emerald-700">
              <RefreshCw className="h-4 w-4" />
              {isUr ? "دوبارہ کوشش کریں" : "Retry"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

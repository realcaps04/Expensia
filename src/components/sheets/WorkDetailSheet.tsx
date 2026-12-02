import { useMutation } from "convex/react";
import { CalendarDays, Car, Check, Copy, Flag, Loader2, Pencil, Users } from "lucide-react";
import { useMemo, useState } from "react";
import type { Id } from "../../../convex/_generated/dataModel";
import { api } from "../../../convex/_generated/api";
import { formatCompactDate, formatDisplayDate } from "../../lib/datetime";
import { formatCurrency } from "../../lib/format";
import { BottomSheet } from "./BottomSheet";
import { ConfirmSheet } from "./ConfirmSheet";

export type WorkDetailData = {
  jobId: string;
  name: string;
  startDate: number;
  endDate?: number;
  autoCharge: boolean;
  dailyTaxiCharge?: number;
  isCompleted?: boolean;
  note?: string;
  workerCount: number;
  dailyPayroll: number;
  workerTypes: Array<{
    label: string;
    workerCount: number;
    dailyRate: number;
    subtotal: number;
  }>;
  totalAmount: number;
  chargedDays: number;
  skippedDays?: number;
  dailyCharges: Array<{
    dateKey: string;
    status?: "charged" | "skipped" | "pending";
    worked: boolean;
    amount: number;
    workerCount: number;
    breakdown?: string;
  }>;
};

type WorkDetailSheetProps = {
  open: boolean;
  onClose: () => void;
  job: WorkDetailData | null;
  userId: Id<"users"> | null;
  onEdit: () => void;
};

export function WorkDetailSheet({ open, onClose, job, userId, onEdit }: WorkDetailSheetProps) {
  const setDayWorked = useMutation(api.work.setDayWorked);
  const setDaysFrom = useMutation(api.work.setDaysFrom);
  const markComplete = useMutation(api.work.markComplete);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);
  const [completeConfirmOpen, setCompleteConfirmOpen] = useState(false);
  const [applyToUpcoming, setApplyToUpcoming] = useState(true);
  const [error, setError] = useState("");

  const dayPlan = useMemo(() => {
    if (!job) return null;
    const chronological = [...job.dailyCharges].sort((a, b) =>
      a.dateKey.localeCompare(b.dateKey),
    );
    const firstDay = chronological[0] ?? null;
    const upcoming = chronological.slice(1);
    const upcomingMismatch =
      firstDay !== null &&
      upcoming.some(
        (day) =>
          day.worked !== firstDay.worked ||
          (day.worked && firstDay.worked && day.amount !== firstDay.amount),
      );
    return { chronological, firstDay, upcoming, upcomingMismatch };
  }, [job]);

  if (!job) return null;

  const isCompleted = job.isCompleted === true;
  const dateRange = job.endDate
    ? `${formatCompactDate(job.startDate)} → ${formatCompactDate(job.endDate)}`
    : `From ${formatCompactDate(job.startDate)} · ongoing`;

  const toggleDay = async (dateKey: string, worked: boolean) => {
    if (!userId) {
      setError("Please sign in to update days.");
      return;
    }

    setBusyKey(dateKey);
    setError("");
    try {
      if (applyToUpcoming) {
        await setDaysFrom({
          userId,
          jobId: job.jobId as Id<"workJobs">,
          fromDateKey: dateKey,
          worked,
          includeFrom: true,
        });
      } else {
        await setDayWorked({
          userId,
          jobId: job.jobId as Id<"workJobs">,
          dateKey,
          worked,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update day.");
    } finally {
      setBusyKey(null);
    }
  };

  const autofillUpcomingFromDay1 = async () => {
    if (!userId || !dayPlan?.firstDay || dayPlan.upcoming.length === 0) return;

    setBusyKey("autofill");
    setError("");
    try {
      await setDaysFrom({
        userId,
        jobId: job.jobId as Id<"workJobs">,
        fromDateKey: dayPlan.firstDay.dateKey,
        worked: dayPlan.firstDay.worked,
        includeFrom: false,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not autofill upcoming days.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleMarkComplete = async () => {
    if (!userId) {
      setError("Please sign in to complete work.");
      setCompleteConfirmOpen(false);
      return;
    }

    setCompleting(true);
    setError("");
    try {
      await markComplete({
        userId,
        jobId: job.jobId as Id<"workJobs">,
      });
      setCompleteConfirmOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete work.");
    } finally {
      setCompleting(false);
    }
  };

  return (
    <>
    <BottomSheet
      open={open}
      onClose={onClose}
      title={job.name}
      footer={
        <div className="space-y-2">
          {error ? <p className="text-center text-[0.8125rem] text-orange-500">{error}</p> : null}
          {!isCompleted ? (
            <button
              type="button"
              disabled={completing || !userId}
              onClick={() => setCompleteConfirmOpen(true)}
              className="flex w-full items-center justify-center gap-2 rounded-[16px] bg-slate-900 py-3.5 text-[0.9375rem] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
            >
              {completing ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <>
                  <Flag className="h-4 w-4" strokeWidth={2.25} />
                  Mark Work Complete
                </>
              )}
            </button>
          ) : (
            <p className="rounded-[14px] bg-slate-100 px-3 py-2.5 text-center text-[0.8125rem] font-medium text-slate-700">
              This work job is complete
            </p>
          )}
          <button
            type="button"
            onClick={onEdit}
            className="flex w-full items-center justify-center gap-2 rounded-[16px] border border-slate-300 bg-white py-3 text-[0.875rem] font-semibold text-slate-800 transition-colors hover:bg-slate-50"
          >
            <Pencil className="h-4 w-4" strokeWidth={2.25} />
            Edit / Save Work
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <section className="rounded-[20px] bg-white p-4 shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
          <p className="flex items-center gap-1.5 text-[0.8125rem] text-ink-secondary">
            <CalendarDays className="h-4 w-4" strokeWidth={2} />
            {dateRange}
          </p>
          <p className="mt-3 font-display text-[1.5rem] font-bold text-expense">
            {formatCurrency(-job.totalAmount, { signed: true })}
          </p>
          <p className="mt-1 text-[0.75rem] text-ink-muted">
            {job.chargedDays} charged
            {job.skippedDays ? ` · ${job.skippedDays} off` : ""}
            {job.autoCharge ? " · auto charge on" : " · auto charge off"}
            {isCompleted ? " · completed" : ""}
          </p>
          {job.note?.trim() ? (
            <p className="mt-3 text-[0.8125rem] leading-relaxed text-ink-secondary">{job.note}</p>
          ) : null}
        </section>

        <section className="rounded-[20px] bg-white p-4 shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-slate-700" strokeWidth={2} />
              <h3 className="text-[0.9375rem] font-semibold text-ink">Worker types</h3>
            </div>
            <p className="text-[0.75rem] font-medium text-ink-muted">
              {formatCurrency(job.dailyPayroll)} / day
            </p>
          </div>
          <div className="space-y-2">
            {job.workerTypes.map((type) => (
              <div
                key={`${type.label}-${type.workerCount}-${type.dailyRate}`}
                className="flex items-center justify-between gap-3 rounded-[14px] bg-slate-50 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-[0.875rem] font-semibold text-ink">{type.label}</p>
                  <p className="mt-0.5 text-[0.75rem] text-ink-muted">
                    {type.workerCount} × {formatCurrency(type.dailyRate)}
                  </p>
                </div>
                <p className="shrink-0 text-[0.8125rem] font-bold text-ink-secondary">
                  {formatCurrency(type.subtotal)}
                </p>
              </div>
            ))}
            {job.dailyTaxiCharge && job.dailyTaxiCharge > 0 ? (
              <div className="flex items-center justify-between gap-3 rounded-[14px] bg-slate-50 px-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <Car className="h-4 w-4 shrink-0 text-slate-700" strokeWidth={2} />
                  <div className="min-w-0">
                    <p className="truncate text-[0.875rem] font-semibold text-ink">Taxi</p>
                    <p className="mt-0.5 text-[0.75rem] text-ink-muted">Daily travel</p>
                  </div>
                </div>
                <p className="shrink-0 text-[0.8125rem] font-bold text-ink-secondary">
                  {formatCurrency(job.dailyTaxiCharge)}
                </p>
              </div>
            ) : null}
          </div>
        </section>

        <section className="rounded-[20px] bg-white p-4 shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
          <div className="mb-1">
            <h3 className="text-[0.9375rem] font-semibold text-ink">Daily marks</h3>
            <p className="mt-0.5 text-[0.75rem] text-ink-muted">
              Mark a day as worked to charge, or off to skip.
            </p>
          </div>

          {job.dailyCharges.length > 1 ? (
            <div className="mt-3 space-y-2">
              <label className="flex cursor-pointer items-start gap-3 rounded-[14px] border border-slate-200/90 bg-slate-50/80 px-3 py-2.5 dark:border-white/10 dark:bg-white/5">
                <input
                  type="checkbox"
                  checked={applyToUpcoming}
                  onChange={(e) => setApplyToUpcoming(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-surface-border text-teal-brand focus:ring-teal-brand/30"
                />
                <span className="min-w-0">
                  <span className="block text-[0.8125rem] font-semibold text-ink">
                    Same charges for day 2 & upcoming
                  </span>
                  <span className="mt-0.5 block text-[0.75rem] text-ink-muted">
                    Marking a day also autofills later days with the same charge or off status.
                  </span>
                </span>
              </label>

              {dayPlan?.upcomingMismatch && dayPlan.firstDay ? (
                <button
                  type="button"
                  disabled={busyKey !== null || !userId}
                  onClick={autofillUpcomingFromDay1}
                  className="flex w-full items-center justify-center gap-2 rounded-[14px] border border-dashed border-slate-300 bg-white py-2.5 text-[0.8125rem] font-semibold text-ink transition-colors hover:border-slate-400 hover:bg-slate-50 disabled:opacity-60 dark:border-white/20 dark:hover:bg-white/5"
                >
                  {busyKey === "autofill" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Copy className="h-4 w-4" strokeWidth={2.25} />
                  )}
                  Autofill upcoming from day 1
                  {dayPlan.firstDay.worked ? " (worked)" : " (off)"}
                </button>
              ) : null}
            </div>
          ) : null}

          {job.dailyCharges.length === 0 ? (
            <p className="mt-3 text-[0.8125rem] text-ink-secondary">
              No days in range yet. Set a start date and worker types first.
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              {job.dailyCharges.map((day) => {
                const busy = busyKey === day.dateKey || busyKey === "autofill";
                const isFirstDay = dayPlan?.firstDay?.dateKey === day.dateKey;
                return (
                  <div
                    key={day.dateKey}
                    className={`rounded-[14px] border px-3 py-2.5 ${
                      day.worked
                        ? "border-slate-300 bg-white"
                        : "border-dashed border-surface-border/80 bg-slate-50/80"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[0.875rem] font-semibold text-ink">
                          {formatDisplayDate(day.dateKey)}
                          {isFirstDay ? (
                            <span className="ml-1.5 text-[0.6875rem] font-medium text-ink-muted">
                              Day 1
                            </span>
                          ) : null}
                        </p>
                        <p className="mt-0.5 text-[0.75rem] text-ink-muted">
                          {day.worked
                            ? day.breakdown || `${day.workerCount} workers`
                            : "Marked off · no charge"}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {day.worked ? (
                          <p className="text-[0.8125rem] font-bold text-expense">
                            {formatCurrency(-day.amount, { signed: true })}
                          </p>
                        ) : null}
                        <button
                          type="button"
                          disabled={busy || !userId}
                          onClick={() => toggleDay(day.dateKey, !day.worked)}
                          aria-pressed={day.worked}
                          className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[0.75rem] font-semibold transition-colors disabled:opacity-60 ${
                            day.worked
                              ? "bg-slate-900 text-white"
                              : "bg-white text-ink-secondary ring-1 ring-surface-border"
                          }`}
                        >
                          {day.worked ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : null}
                          {busyKey === day.dateKey ? "…" : day.worked ? "Worked" : "Mark"}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </BottomSheet>

    <ConfirmSheet
      open={completeConfirmOpen}
      onClose={() => setCompleteConfirmOpen(false)}
      onConfirm={handleMarkComplete}
      title="Mark work complete?"
      message={
        <>
          Mark <span className="font-semibold text-ink">&quot;{job.name}&quot;</span> as
          complete? End date will be set to today and daily charges will stop after that.
        </>
      }
      confirmLabel="Mark Complete"
      busy={completing}
    />
    </>
  );
}

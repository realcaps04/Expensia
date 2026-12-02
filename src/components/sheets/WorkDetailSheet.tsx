import { CalendarDays, Pencil, Users } from "lucide-react";
import { formatCompactDate, formatDisplayDate } from "../../lib/datetime";
import { formatCurrency } from "../../lib/format";
import { BottomSheet } from "./BottomSheet";

export type WorkDetailData = {
  jobId: string;
  name: string;
  startDate: number;
  endDate?: number;
  autoCharge: boolean;
  note?: string;
  workers: Array<{ name: string; dailyRate: number }>;
  totalAmount: number;
  chargedDays: number;
  dailyCharges: Array<{ dateKey: string; amount: number; workers: string[] }>;
};

type WorkDetailSheetProps = {
  open: boolean;
  onClose: () => void;
  job: WorkDetailData | null;
  onEdit: () => void;
};

export function WorkDetailSheet({ open, onClose, job, onEdit }: WorkDetailSheetProps) {
  if (!job) return null;

  const dateRange = job.endDate
    ? `${formatCompactDate(job.startDate)} → ${formatCompactDate(job.endDate)}`
    : `From ${formatCompactDate(job.startDate)} · ongoing`;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={job.name}
      footer={
        <button
          type="button"
          onClick={onEdit}
          className="flex w-full items-center justify-center gap-2 rounded-[16px] bg-slate-900 py-3.5 text-[0.9375rem] font-semibold text-white transition-transform active:scale-[0.98]"
        >
          <Pencil className="h-4 w-4" strokeWidth={2.25} />
          Edit Work
        </button>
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
            {job.chargedDays} {job.chargedDays === 1 ? "day" : "days"} recorded
            {job.autoCharge ? " · auto charge on" : " · auto charge off"}
          </p>
          {job.note?.trim() ? (
            <p className="mt-3 text-[0.8125rem] leading-relaxed text-ink-secondary">{job.note}</p>
          ) : null}
        </section>

        <section className="rounded-[20px] bg-white p-4 shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
          <div className="mb-3 flex items-center gap-2">
            <Users className="h-4 w-4 text-slate-700" strokeWidth={2} />
            <h3 className="text-[0.9375rem] font-semibold text-ink">Workers</h3>
          </div>
          <div className="space-y-2">
            {job.workers.map((worker) => (
              <div
                key={`${worker.name}-${worker.dailyRate}`}
                className="flex items-center justify-between gap-3 rounded-[14px] bg-slate-50 px-3 py-2.5"
              >
                <p className="min-w-0 truncate text-[0.875rem] font-semibold text-ink">
                  {worker.name}
                </p>
                <p className="shrink-0 text-[0.8125rem] font-semibold text-ink-secondary">
                  {formatCurrency(worker.dailyRate)} / day
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-[20px] bg-white p-4 shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
          <h3 className="mb-3 text-[0.9375rem] font-semibold text-ink">Daily charges</h3>
          {job.dailyCharges.length === 0 ? (
            <p className="text-[0.8125rem] text-ink-secondary">
              No daily charges yet. Turn on auto charge and save to record from the start date.
            </p>
          ) : (
            <div className="space-y-2">
              {job.dailyCharges.map((day) => (
                <div
                  key={day.dateKey}
                  className="rounded-[14px] border border-surface-border/70 px-3 py-2.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[0.875rem] font-semibold text-ink">
                      {formatDisplayDate(day.dateKey)}
                    </p>
                    <p className="text-[0.875rem] font-bold text-expense">
                      {formatCurrency(-day.amount, { signed: true })}
                    </p>
                  </div>
                  <p className="mt-1 text-[0.75rem] text-ink-muted">
                    {day.workers.join(", ") || "Workers"}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </BottomSheet>
  );
}

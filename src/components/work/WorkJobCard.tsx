import { CalendarDays, HardHat, Users } from "lucide-react";
import { formatCompactDate } from "../../lib/datetime";
import { formatCurrency } from "../../lib/format";

export type WorkJobCardData = {
  _id: string;
  name: string;
  startDate: number;
  endDate?: number;
  autoCharge: boolean;
  isCompleted?: boolean;
  workerCount: number;
  typeCount: number;
  chargedDays: number;
  totalAmount: number;
  dailyPayroll: number;
  note?: string;
};

type WorkJobCardProps = {
  job: WorkJobCardData;
  onOpen: () => void;
};

export function WorkJobCard({ job, onOpen }: WorkJobCardProps) {
  const dateRange = job.endDate
    ? `${formatCompactDate(job.startDate)} → ${formatCompactDate(job.endDate)}`
    : `From ${formatCompactDate(job.startDate)} · ongoing`;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full rounded-[20px] bg-white p-4 text-left shadow-[0_2px_12px_rgba(15,23,42,0.04)] transition-transform active:scale-[0.99]"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
          <HardHat className="h-5 w-5" strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-display text-[1rem] font-semibold text-ink">{job.name}</p>
              <p className="mt-1 flex items-center gap-1.5 text-[0.75rem] text-ink-secondary">
                <CalendarDays className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                <span className="truncate">{dateRange}</span>
              </p>
            </div>
            <p className="shrink-0 text-[0.9375rem] font-bold text-expense">
              {formatCurrency(-job.totalAmount, { signed: true })}
            </p>
          </div>

          {job.note?.trim() ? (
            <p className="mt-2 line-clamp-2 text-[0.75rem] text-ink-secondary">{job.note.trim()}</p>
          ) : null}

          <div className="mt-3 flex flex-wrap items-center gap-2 text-[0.75rem] font-medium text-ink-muted">
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-50 px-2.5 py-1">
              <Users className="h-3.5 w-3.5" strokeWidth={2} />
              {job.workerCount} workers · {job.typeCount}{" "}
              {job.typeCount === 1 ? "type" : "types"}
            </span>
            <span className="rounded-full bg-slate-50 px-2.5 py-1">
              {job.chargedDays} {job.chargedDays === 1 ? "day" : "days"} charged
            </span>
            <span className="rounded-full bg-slate-50 px-2.5 py-1">
              {formatCurrency(job.dailyPayroll)} / day
            </span>
            {job.autoCharge ? (
              <span className="rounded-full bg-slate-800/90 px-2.5 py-1 text-white">Auto</span>
            ) : null}
            {job.isCompleted ? (
              <span className="rounded-full bg-teal-brand/15 px-2.5 py-1 text-teal-deep">
                Complete
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </button>
  );
}

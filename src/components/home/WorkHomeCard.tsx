import { useMutation, useQuery } from "convex/react";
import { ChevronRight, HardHat } from "lucide-react";
import { useEffect } from "react";
import { Link } from "react-router-dom";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { formatCurrency } from "../../lib/format";

type WorkHomeCardProps = {
  userId: Id<"users"> | null;
};

export function WorkHomeCard({ userId }: WorkHomeCardProps) {
  const jobs = useQuery(api.work.listWithTotals, userId ? { userId } : "skip");
  const syncDailyCharges = useMutation(api.work.syncDailyCharges);
  const rows = jobs ?? [];
  const jobCount = rows.length;
  const workerCount = rows.reduce((sum, job) => sum + job.workerCount, 0);
  const totalAmount = rows.reduce((sum, job) => sum + job.totalAmount, 0);
  const isLoading = userId !== null && jobs === undefined;

  useEffect(() => {
    if (!userId) return;
    void syncDailyCharges({ userId }).catch(() => {
      // Best-effort daily sync; list still loads even if sync fails.
    });
  }, [userId, syncDailyCharges]);

  const subtitle = isLoading
    ? "Loading work jobs…"
    : jobCount === 0
      ? "Jobs, workers & daily pay"
      : `${jobCount} ${jobCount === 1 ? "job" : "jobs"} · ${workerCount} ${
          workerCount === 1 ? "worker" : "workers"
        } · ${formatCurrency(totalAmount)}`;

  return (
    <Link
      to="/home/work"
      className="flex items-center gap-3 rounded-[20px] bg-white p-4 shadow-[0_2px_12px_rgba(15,23,42,0.04)] transition-transform active:scale-[0.99]"
    >
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
        <HardHat className="h-5 w-5" strokeWidth={2} />
      </span>

      <div className="min-w-0 flex-1 overflow-hidden">
        <p className="font-display text-[0.9375rem] font-semibold text-ink">Work</p>
        <p className="mt-0.5 truncate text-[0.75rem] leading-snug text-ink-secondary">
          {subtitle}
        </p>
      </div>

      <span className="inline-flex shrink-0 items-center gap-0.5 text-[0.8125rem] font-semibold text-slate-700">
        Manage
        <ChevronRight className="h-4 w-4" strokeWidth={2.5} />
      </span>
    </Link>
  );
}

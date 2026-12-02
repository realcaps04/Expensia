import { useMutation, useQuery } from "convex/react";
import { ChevronRight, HardHat, Plus, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { formatCompactDate } from "../../lib/datetime";
import { formatCurrency } from "../../lib/format";
import {
  AddWorkSheet,
  type WorkJobEditData,
} from "../sheets/AddWorkSheet";
import {
  WorkDetailSheet,
  type WorkDetailData,
} from "../sheets/WorkDetailSheet";

type ManageWorksHomeCardProps = {
  userId: Id<"users"> | null;
};

const HOME_WORK_ROWS = 4;

export function ManageWorksHomeCard({ userId }: ManageWorksHomeCardProps) {
  const jobs = useQuery(api.work.listWithTotals, userId ? { userId } : "skip");
  const syncDailyCharges = useMutation(api.work.syncDailyCharges);

  const [editSheetOpen, setEditSheetOpen] = useState(false);
  const [editJob, setEditJob] = useState<WorkJobEditData | null>(null);
  const [detailJobId, setDetailJobId] = useState<Id<"workJobs"> | null>(null);

  const detailJob = useQuery(
    api.work.getJob,
    userId && detailJobId ? { userId, jobId: detailJobId } : "skip",
  );

  const rows = jobs ?? [];
  const visible = rows.slice(0, HOME_WORK_ROWS);
  const isLoading = userId !== null && jobs === undefined;

  useEffect(() => {
    if (!userId) return;
    void syncDailyCharges({ userId }).catch(() => undefined);
  }, [userId, syncDailyCharges]);

  const openCreate = () => {
    setDetailJobId(null);
    setEditJob(null);
    setEditSheetOpen(true);
  };

  const openDetail = (jobId: string) => {
    setDetailJobId(jobId as Id<"workJobs">);
  };

  const openEditFromDetail = () => {
    if (!detailJob) return;
    setEditJob({
      id: detailJob._id,
      name: detailJob.name,
      startDate: detailJob.startDate,
      endDate: detailJob.endDate,
      autoCharge: detailJob.autoCharge,
      dailyTaxiCharge: detailJob.dailyTaxiCharge,
      paymentMethod: detailJob.paymentMethod,
      note: detailJob.note,
      eventId: detailJob.eventId,
      isCompleted: detailJob.isCompleted === true,
      workerTypes: detailJob.workerTypes.map((type) => ({
        label: type.label,
        workerCount: type.workerCount,
        dailyRate: type.dailyRate,
      })),
    });
    setDetailJobId(null);
    setEditSheetOpen(true);
  };

  const detailData: WorkDetailData | null = detailJob
    ? {
        jobId: detailJob._id,
        name: detailJob.name,
        startDate: detailJob.startDate,
        endDate: detailJob.endDate,
        autoCharge: detailJob.autoCharge,
        dailyTaxiCharge: detailJob.dailyTaxiCharge,
        isCompleted: detailJob.isCompleted === true,
        note: detailJob.note,
        workerCount: detailJob.workerCount,
        dailyPayroll: detailJob.dailyPayroll,
        workerTypes: detailJob.workerTypes,
        totalAmount: detailJob.totalAmount,
        chargedDays: detailJob.chargedDays,
        skippedDays: detailJob.skippedDays,
        dailyCharges: detailJob.dailyCharges,
      }
    : null;

  return (
    <>
      <section>
        <div className="mb-1 flex items-center justify-between gap-3 px-1">
          <h2 className="font-display text-[1rem] font-semibold text-ink">Manage Works</h2>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-slate-700"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
              Add
            </button>
            <Link
              to="/home/work"
              className="text-[0.8125rem] font-semibold text-teal-brand transition-colors hover:text-teal-deep"
            >
              View all
            </Link>
          </div>
        </div>

        <div className="rounded-card bg-white px-3 py-2 shadow-soft">
          {isLoading ? (
            <div className="space-y-3 px-1 py-2">
              {[1, 2].map((i) => (
                <div key={i} className="h-16 animate-pulse rounded-[14px] bg-slate-100" />
              ))}
            </div>
          ) : visible.length === 0 ? (
            <div className="px-2 py-8 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
                <HardHat className="h-5 w-5" strokeWidth={2} />
              </div>
              <p className="text-sm font-medium text-ink">No work jobs yet</p>
              <p className="mt-1 text-[0.8125rem] text-ink-secondary">
                Create a work job to manage workers and daily charges here.
              </p>
              <button
                type="button"
                onClick={openCreate}
                className="mt-4 inline-flex items-center gap-1.5 rounded-pill bg-slate-900 px-4 py-2.5 text-[0.8125rem] font-semibold text-white"
              >
                <Plus className="h-4 w-4" strokeWidth={2.5} />
                Add Work
              </button>
            </div>
          ) : (
            <div className="divide-y divide-surface-border/70">
              {visible.map((job) => {
                const dateLabel = job.endDate
                  ? `${formatCompactDate(job.startDate)} → ${formatCompactDate(job.endDate)}`
                  : `From ${formatCompactDate(job.startDate)}`;

                return (
                  <button
                    key={job._id}
                    type="button"
                    onClick={() => openDetail(job._id)}
                    className="flex w-full items-center gap-3 px-1 py-3 text-left transition-colors active:bg-slate-50"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                      <HardHat className="h-4 w-4" strokeWidth={2} />
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-[0.9375rem] font-semibold text-ink">{job.name}</p>
                        <p className="shrink-0 text-[0.875rem] font-bold text-expense">
                          {formatCurrency(-job.totalAmount, { signed: true })}
                        </p>
                      </div>
                      <p className="mt-0.5 truncate text-[0.75rem] text-ink-muted">{dateLabel}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[0.6875rem] font-medium text-ink-muted">
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-50 px-2 py-0.5">
                          <Users className="h-3 w-3" strokeWidth={2} />
                          {job.workerCount} · {job.typeCount}{" "}
                          {job.typeCount === 1 ? "type" : "types"}
                        </span>
                        <span className="rounded-full bg-slate-50 px-2 py-0.5">
                          {job.chargedDays}d charged
                        </span>
                        {job.autoCharge ? (
                          <span className="rounded-full bg-slate-800 px-2 py-0.5 text-white">Auto</span>
                        ) : null}
                        {job.isCompleted ? (
                          <span className="rounded-full bg-teal-brand/15 px-2 py-0.5 text-teal-deep">
                            Complete
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" strokeWidth={2} />
                  </button>
                );
              })}

              {rows.length > HOME_WORK_ROWS ? (
                <Link
                  to="/home/work"
                  className="flex items-center justify-center gap-1 px-2 py-3 text-[0.8125rem] font-semibold text-slate-700"
                >
                  Manage all {rows.length} works
                  <ChevronRight className="h-4 w-4" strokeWidth={2.5} />
                </Link>
              ) : null}
            </div>
          )}
        </div>
      </section>

      <AddWorkSheet
        open={editSheetOpen}
        onClose={() => {
          setEditSheetOpen(false);
          setEditJob(null);
        }}
        userId={userId}
        editJob={editJob}
      />

      <WorkDetailSheet
        open={detailJobId !== null}
        onClose={() => setDetailJobId(null)}
        job={detailData}
        userId={userId}
        onEdit={openEditFromDetail}
      />
    </>
  );
}

import { useMutation, useQuery } from "convex/react";
import { Plus, Search, SlidersHorizontal } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import {
  AddWorkSheet,
  type WorkJobEditData,
} from "../components/sheets/AddWorkSheet";
import {
  WorkDetailSheet,
  type WorkDetailData,
} from "../components/sheets/WorkDetailSheet";
import { WorkEmptyFooter } from "../components/work/WorkEmptyFooter";
import { WorkJobCard, type WorkJobCardData } from "../components/work/WorkJobCard";
import { useAuth } from "../context/AuthProvider";
import { getConvexUserId } from "../lib/session";

type SortMode = "recent" | "name";
type WorkJobRow = WorkJobCardData & {
  paymentMethod: string;
  eventId?: string;
};

export function WorkScreen() {
  const { user } = useAuth();
  const userId = getConvexUserId(user);
  const [searchParams, setSearchParams] = useSearchParams();
  const jobs = useQuery(api.work.listWithTotals, userId ? { userId } : "skip");
  const syncDailyCharges = useMutation(api.work.syncDailyCharges);

  const [editSheetOpen, setEditSheetOpen] = useState(false);
  const [editJob, setEditJob] = useState<WorkJobEditData | null>(null);
  const [detailJobId, setDetailJobId] = useState<Id<"workJobs"> | null>(null);
  const [search, setSearch] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("recent");

  const detailJob = useQuery(
    api.work.getJob,
    userId && detailJobId ? { userId, jobId: detailJobId } : "skip",
  );

  const isLoading = userId !== null && jobs === undefined;

  useEffect(() => {
    if (!userId) return;
    void syncDailyCharges({ userId }).catch(() => undefined);
  }, [userId, syncDailyCharges]);

  useEffect(() => {
    if (searchParams.get("new") !== "1") return;
    setEditJob(null);
    setEditSheetOpen(true);
    const next = new URLSearchParams(searchParams);
    next.delete("new");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const filteredJobs = useMemo(() => {
    const rows = (jobs ?? []) as WorkJobRow[];
    const query = search.trim().toLowerCase();
    let next = query
      ? rows.filter(
          (job) =>
            job.name.toLowerCase().includes(query) ||
            job.note?.toLowerCase().includes(query),
        )
      : rows;

    if (sortMode === "name") {
      next = [...next].sort((a, b) => a.name.localeCompare(b.name));
    }

    return next;
  }, [jobs, search, sortMode]);

  const openCreate = () => {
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
    <div className="px-5 pb-6 pt-[max(1rem,env(safe-area-inset-top))]">
      <div className="mx-auto flex max-w-[390px] flex-col gap-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-[1.625rem] font-bold tracking-tight text-ink">
              Work
            </h1>
            <p className="mt-1 text-[0.8125rem] text-ink-secondary">
              Worker types with count × rate, and auto daily charges
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-pill bg-slate-900 px-4 py-2.5 text-[0.8125rem] font-semibold text-white shadow-[0_4px_14px_rgba(15,23,42,0.22)] transition-transform active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" strokeWidth={2.5} />
            Add Work
          </button>
        </div>

        {!isLoading && (jobs ?? []).length > 0 ? (
          <div className="flex items-center gap-2">
            <label className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                strokeWidth={2}
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search work jobs..."
                className="w-full rounded-[14px] border border-transparent bg-white py-3 pl-10 pr-4 text-[0.875rem] text-ink shadow-[0_2px_12px_rgba(15,23,42,0.05)] placeholder:text-ink-muted/70 focus:border-slate-300 focus:outline-none focus:ring-2 focus:ring-slate-300/40"
              />
            </label>
            <button
              type="button"
              onClick={() => setSortMode((mode) => (mode === "recent" ? "name" : "recent"))}
              aria-label={sortMode === "recent" ? "Sort by name" : "Sort by recent"}
              title={sortMode === "recent" ? "Sorted by recent" : "Sorted A–Z"}
              className={`flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-[14px] border bg-white shadow-[0_2px_12px_rgba(15,23,42,0.05)] transition-colors ${
                sortMode === "name"
                  ? "border-slate-400 text-slate-800"
                  : "border-transparent text-ink-muted hover:text-ink"
              }`}
            >
              <SlidersHorizontal className="h-[18px] w-[18px]" strokeWidth={2} />
            </button>
          </div>
        ) : null}

        {isLoading ? (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-[160px] animate-pulse rounded-[20px] bg-slate-200/80 shadow-soft dark:bg-white/10"
              />
            ))}
          </div>
        ) : (jobs ?? []).length === 0 ? (
          <WorkEmptyFooter onCreate={openCreate} variant="empty" />
        ) : filteredJobs.length === 0 ? (
          <section className="rounded-[20px] bg-white px-6 py-10 text-center shadow-soft">
            <p className="font-display text-[1rem] font-semibold text-ink">No matches</p>
            <p className="mt-1 text-[0.8125rem] text-ink-secondary">
              Try a different search term.
            </p>
          </section>
        ) : (
          <>
            <div className="space-y-4">
              {filteredJobs.map((job) => (
                <WorkJobCard key={job._id} job={job} onOpen={() => openDetail(job._id)} />
              ))}
            </div>
            {!search.trim() ? (
              <WorkEmptyFooter onCreate={openCreate} variant="end-of-list" />
            ) : null}
          </>
        )}
      </div>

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
    </div>
  );
}

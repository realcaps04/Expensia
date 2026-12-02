import { useMutation } from "convex/react";
import {
  Building2,
  Calendar,
  Check,
  HardHat,
  Loader2,
  MapPin,
  NotebookPen,
  Plus,
  Trash2,
  Users,
  Zap,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { api } from "../../../convex/_generated/api";
import {
  formatDisplayDate,
  parseDateInputToMs,
  toDateInputValue,
} from "../../lib/datetime";
import { formatCurrency } from "../../lib/format";
import { PAYMENT_METHODS } from "../../lib/transaction-options";
import { BottomSheet } from "./BottomSheet";
import { ConfirmSheet, deleteItemMessage } from "./ConfirmSheet";
import { EventPickerField, parseEventId } from "./EventPickerField";
import { MerchantNameField } from "./MerchantNameField";
import { SheetFieldRow, SheetNativeInput, SheetSelect } from "./SheetFieldRow";

export type WorkWorkerFormRow = {
  key: string;
  name: string;
  dailyRate: string;
};

export type WorkJobEditData = {
  id: string;
  name: string;
  startDate: number;
  endDate?: number;
  autoCharge: boolean;
  paymentMethod: string;
  note?: string;
  eventId?: string;
  workers: Array<{ name: string; dailyRate: number }>;
};

type AddWorkSheetProps = {
  open: boolean;
  onClose: () => void;
  userId: Doc<"users">["_id"] | null;
  editJob?: WorkJobEditData | null;
  defaultEventId?: Id<"events">;
  elevated?: boolean;
  onSaved?: () => void;
};

function emptyWorker(): WorkWorkerFormRow {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: "",
    dailyRate: "",
  };
}

export function AddWorkSheet({
  open,
  onClose,
  userId,
  editJob = null,
  defaultEventId,
  elevated = false,
  onSaved,
}: AddWorkSheetProps) {
  const isEdit = editJob !== null;
  const createJob = useMutation(api.work.create);
  const updateJob = useMutation(api.work.update);
  const removeJob = useMutation(api.work.remove);

  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState(toDateInputValue());
  const [endDate, setEndDate] = useState("");
  const [autoCharge, setAutoCharge] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [note, setNote] = useState("");
  const [eventId, setEventId] = useState("");
  const [workers, setWorkers] = useState<WorkWorkerFormRow[]>([emptyWorker()]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  useEffect(() => {
    if (!open) return;

    if (editJob) {
      setName(editJob.name);
      setStartDate(toDateInputValue(new Date(editJob.startDate)));
      setEndDate(editJob.endDate ? toDateInputValue(new Date(editJob.endDate)) : "");
      setAutoCharge(editJob.autoCharge);
      setPaymentMethod(editJob.paymentMethod);
      setNote(editJob.note ?? "");
      setEventId(editJob.eventId ?? "");
      setWorkers(
        editJob.workers.length > 0
          ? editJob.workers.map((worker) => ({
              key: `${worker.name}-${worker.dailyRate}`,
              name: worker.name,
              dailyRate: String(worker.dailyRate),
            }))
          : [emptyWorker()],
      );
    } else {
      setName("");
      setStartDate(toDateInputValue());
      setEndDate("");
      setAutoCharge(true);
      setPaymentMethod("cash");
      setNote("");
      setEventId(defaultEventId ?? "");
      setWorkers([emptyWorker()]);
    }

    setError("");
    setDeleteConfirmOpen(false);
  }, [open, editJob, defaultEventId]);

  const dailyPayroll = workers.reduce((sum, worker) => {
    const rate = Number.parseFloat(worker.dailyRate.replace(/,/g, ""));
    return sum + (Number.isFinite(rate) && rate > 0 ? rate : 0);
  }, 0);

  const updateWorker = (key: string, patch: Partial<WorkWorkerFormRow>) => {
    setWorkers((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const removeWorkerRow = (key: string) => {
    setWorkers((rows) => (rows.length <= 1 ? rows : rows.filter((row) => row.key !== key)));
  };

  const addWorkerRow = () => {
    setWorkers((rows) => [...rows, emptyWorker()]);
  };

  const handleSave = async () => {
    if (!userId) {
      setError("Please sign in to save.");
      return;
    }
    if (!name.trim()) {
      setError("Enter a job or site name.");
      return;
    }

    const parsedWorkers = workers.map((worker) => ({
      name: worker.name.trim(),
      dailyRate: Number.parseFloat(worker.dailyRate.replace(/,/g, "")),
    }));

    if (parsedWorkers.some((worker) => !worker.name)) {
      setError("Enter a name for every worker.");
      return;
    }
    if (parsedWorkers.some((worker) => !Number.isFinite(worker.dailyRate) || worker.dailyRate <= 0)) {
      setError("Enter a valid daily rate for every worker.");
      return;
    }

    const payload = {
      userId,
      name: name.trim(),
      startDate: parseDateInputToMs(startDate),
      endDate: endDate ? parseDateInputToMs(endDate) : undefined,
      autoCharge,
      paymentMethod: paymentMethod as Doc<"workJobs">["paymentMethod"],
      note: note.trim() || undefined,
      eventId: parseEventId(eventId),
      workers: parsedWorkers,
    };

    setBusy(true);
    setError("");
    try {
      if (isEdit && editJob) {
        await updateJob({
          ...payload,
          jobId: editJob.id as Id<"workJobs">,
        });
      } else {
        await createJob(payload);
      }
      onSaved?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!userId || !editJob) return;

    setBusy(true);
    setError("");
    try {
      await removeJob({
        userId,
        jobId: editJob.id as Id<"workJobs">,
        deleteTransactions: true,
      });
      setDeleteConfirmOpen(false);
      onSaved?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete.");
    } finally {
      setBusy(false);
    }
  };

  const sheetTitle = isEdit ? "Edit Work" : "Add Work";
  const sheetSubtitle = isEdit
    ? "Update start date, workers, and auto daily charges."
    : "Set a start date, add workers, and auto-record each day's pay.";
  const saveLabel = isEdit ? "Update Work" : "Save Work";

  return (
    <>
      <BottomSheet
        open={open}
        onClose={onClose}
        title={sheetTitle}
        elevated={elevated}
        footer={
          <div className="space-y-2">
            {error ? <p className="text-center text-[0.8125rem] text-orange-500">{error}</p> : null}
            <button
              type="button"
              disabled={busy}
              onClick={handleSave}
              className="flex w-full items-center justify-center gap-2 rounded-[16px] bg-gradient-to-r from-slate-700 to-slate-900 py-3.5 text-[0.9375rem] font-semibold text-white shadow-[0_10px_24px_rgba(15,23,42,0.28)] transition-transform active:scale-[0.98] disabled:opacity-60"
            >
              {busy ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <>
                  <Check className="h-5 w-5" strokeWidth={2.5} />
                  {saveLabel}
                </>
              )}
            </button>
            {isEdit ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => setDeleteConfirmOpen(true)}
                className="flex w-full items-center justify-center gap-2 rounded-[16px] border border-orange-200 bg-orange-50 py-3 text-[0.875rem] font-semibold text-orange-600 transition-colors hover:bg-orange-100 disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4" />
                Delete Work Job
              </button>
            ) : null}
          </div>
        }
      >
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-full text-slate-700">
            <HardHat className="h-8 w-8" strokeWidth={1.75} />
          </div>
          <h3 className="font-display text-[1.125rem] font-bold text-ink">{sheetTitle}</h3>
          <p className="mt-1 max-w-[300px] text-[0.8125rem] leading-relaxed text-ink-secondary">
            {sheetSubtitle}
          </p>
        </div>

        <div className="mt-6 rounded-[20px] bg-white px-4 py-2 shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
          <MerchantNameField
            userId={userId}
            value={name}
            onChange={setName}
            enabled={open}
            label="Job / Site"
            placeholder="Site, project, or work name"
            icon={<MapPin className="h-4 w-4" />}
          />

          <SheetFieldRow icon={<Calendar className="h-4 w-4" />} label="Start Date">
            <SheetNativeInput
              type="date"
              value={startDate}
              onChange={setStartDate}
              displayValue={formatDisplayDate(startDate)}
            />
          </SheetFieldRow>

          <SheetFieldRow icon={<Calendar className="h-4 w-4" />} label="End Date (Optional)">
            <SheetNativeInput
              type="date"
              value={endDate}
              onChange={setEndDate}
              displayValue={endDate ? formatDisplayDate(endDate) : "Ongoing"}
              min={startDate}
            />
          </SheetFieldRow>

          <SheetFieldRow icon={<Building2 className="h-4 w-4" />} label="Payment Method">
            <SheetSelect
              value={paymentMethod}
              onChange={setPaymentMethod}
              options={PAYMENT_METHODS}
              ariaLabel="Payment Method"
            />
          </SheetFieldRow>

          <div className="flex items-center gap-3 border-b border-surface-border/80 py-3.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-ink-muted">
              <Zap className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[0.6875rem] font-medium text-ink-muted">Auto Charge Each Day</p>
              <p className="mt-0.5 text-[0.8125rem] text-ink-secondary">
                Saves each worker&apos;s daily rate as a work expense from the start date
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoCharge}
              onClick={() => setAutoCharge((value) => !value)}
              className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                autoCharge ? "bg-slate-800" : "bg-slate-200"
              }`}
            >
              <span
                className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${
                  autoCharge ? "translate-x-5" : "translate-x-0.5"
                }`}
              />
            </button>
          </div>

          <SheetFieldRow icon={<NotebookPen className="h-4 w-4" />} label="Note (Optional)">
            <SheetNativeInput
              type="text"
              value={note}
              onChange={setNote}
              placeholder="Materials, shift notes, etc."
            />
          </SheetFieldRow>

          <EventPickerField userId={userId} value={eventId} onChange={setEventId} enabled={open} />
        </div>

        <div className="mt-4 rounded-[20px] bg-white p-4 shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-slate-700" strokeWidth={2} />
              <p className="text-[0.9375rem] font-semibold text-ink">Workers</p>
            </div>
            <p className="text-[0.75rem] font-medium text-ink-muted">
              Daily total {formatCurrency(dailyPayroll)}
            </p>
          </div>

          <div className="space-y-3">
            {workers.map((worker, index) => (
              <div
                key={worker.key}
                className="rounded-[16px] border border-surface-border/80 bg-slate-50/70 p-3"
              >
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-[0.75rem] font-semibold text-ink-muted">Worker {index + 1}</p>
                  {workers.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => removeWorkerRow(worker.key)}
                      className="rounded-lg p-1.5 text-orange-600 transition-colors hover:bg-orange-50"
                      aria-label={`Remove worker ${index + 1}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>

                <label className="block">
                  <span className="text-[0.6875rem] font-medium text-ink-muted">Name</span>
                  <input
                    type="text"
                    value={worker.name}
                    onChange={(e) => updateWorker(worker.key, { name: e.target.value })}
                    placeholder="Worker name"
                    className="mt-1 w-full rounded-[12px] border border-transparent bg-white px-3 py-2.5 text-[0.875rem] font-semibold text-ink shadow-sm placeholder:font-normal placeholder:text-ink-muted focus:border-slate-300 focus:outline-none"
                  />
                </label>

                <label className="mt-2 block">
                  <span className="text-[0.6875rem] font-medium text-ink-muted">Daily rate (₹)</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={worker.dailyRate}
                    onChange={(e) =>
                      updateWorker(worker.key, {
                        dailyRate: e.target.value.replace(/[^\d.]/g, ""),
                      })
                    }
                    placeholder="0.00"
                    className="mt-1 w-full rounded-[12px] border border-transparent bg-white px-3 py-2.5 text-[0.875rem] font-semibold text-ink shadow-sm placeholder:font-normal placeholder:text-ink-muted focus:border-slate-300 focus:outline-none"
                  />
                </label>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={addWorkerRow}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-[14px] border border-dashed border-slate-300 bg-white py-3 text-[0.875rem] font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            <Plus className="h-4 w-4" strokeWidth={2.5} />
            Add worker
          </button>
        </div>
      </BottomSheet>

      <ConfirmSheet
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        onConfirm={confirmDelete}
        title="Delete work job?"
        message={
          editJob
            ? `${deleteItemMessage(editJob.name)} Linked daily work expenses will also be removed.`
            : ""
        }
        confirmLabel="Delete"
        busy={busy}
      />
    </>
  );
}

import { useMutation } from "convex/react";
import {
  Building2,
  Calendar,
  Car,
  Check,
  Flag,
  HardHat,
  Loader2,
  MapPin,
  NotebookPen,
  Plus,
  Trash2,
  Users,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { api } from "../../../convex/_generated/api";
import {
  formatDisplayDate,
  parseDateInputToUtcNoonMs,
  toDateInputValue,
} from "../../lib/datetime";
import { formatCurrency } from "../../lib/format";
import { PAYMENT_METHODS } from "../../lib/transaction-options";
import { BottomSheet } from "./BottomSheet";
import { ConfirmSheet, deleteItemMessage } from "./ConfirmSheet";
import { EventPickerField, parseEventId } from "./EventPickerField";
import { MerchantNameField } from "./MerchantNameField";
import { SheetFieldRow, SheetNativeInput, SheetSelect } from "./SheetFieldRow";

export type WorkWorkerTypeFormRow = {
  key: string;
  label: string;
  workerCount: string;
  dailyRate: string;
};

export type WorkJobEditData = {
  id: string;
  name: string;
  startDate: number;
  endDate?: number;
  autoCharge: boolean;
  dailyTaxiCharge?: number;
  paymentMethod: string;
  note?: string;
  eventId?: string;
  isCompleted?: boolean;
  workerTypes: Array<{ label: string; workerCount: number; dailyRate: number }>;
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

function emptyType(): WorkWorkerTypeFormRow {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    label: "",
    workerCount: "1",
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
  const isCompleted = editJob?.isCompleted === true;
  const createJob = useMutation(api.work.create);
  const updateJob = useMutation(api.work.update);
  const removeJob = useMutation(api.work.remove);
  const markComplete = useMutation(api.work.markComplete);

  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState(toDateInputValue());
  const [endDate, setEndDate] = useState("");
  const [autoCharge, setAutoCharge] = useState(true);
  const [dailyTaxiCharge, setDailyTaxiCharge] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [note, setNote] = useState("");
  const [eventId, setEventId] = useState("");
  const [workerTypes, setWorkerTypes] = useState<WorkWorkerTypeFormRow[]>([emptyType()]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [completeConfirmOpen, setCompleteConfirmOpen] = useState(false);

  useEffect(() => {
    if (!open) return;

    if (editJob) {
      setName(editJob.name);
      setStartDate(toDateInputValue(new Date(editJob.startDate)));
      setEndDate(editJob.endDate ? toDateInputValue(new Date(editJob.endDate)) : "");
      setAutoCharge(editJob.autoCharge);
      setDailyTaxiCharge(
        editJob.dailyTaxiCharge && editJob.dailyTaxiCharge > 0
          ? String(editJob.dailyTaxiCharge)
          : "",
      );
      setPaymentMethod(editJob.paymentMethod);
      setNote(editJob.note ?? "");
      setEventId(editJob.eventId ?? "");
      setWorkerTypes(
        editJob.workerTypes.length > 0
          ? editJob.workerTypes.map((type) => ({
              key: `${type.label}-${type.workerCount}-${type.dailyRate}`,
              label: type.label,
              workerCount: String(type.workerCount),
              dailyRate: String(type.dailyRate),
            }))
          : [emptyType()],
      );
    } else {
      setName("");
      setStartDate(toDateInputValue());
      setEndDate("");
      setAutoCharge(true);
      setDailyTaxiCharge("");
      setPaymentMethod("cash");
      setNote("");
      setEventId(defaultEventId ?? "");
      setWorkerTypes([emptyType()]);
    }

    setError("");
    setDeleteConfirmOpen(false);
    setCompleteConfirmOpen(false);
  }, [open, editJob, defaultEventId]);

  const taxiAmount = useMemo(() => {
    if (!dailyTaxiCharge.trim()) return 0;
    const value = Number.parseFloat(dailyTaxiCharge.replace(/,/g, ""));
    return Number.isFinite(value) && value > 0 ? value : 0;
  }, [dailyTaxiCharge]);

  const workersTotal = useMemo(() => {
    return workerTypes.reduce((sum, type) => {
      const count = Number.parseInt(type.workerCount.replace(/,/g, ""), 10);
      const rate = Number.parseFloat(type.dailyRate.replace(/,/g, ""));
      if (!Number.isInteger(count) || count <= 0) return sum;
      if (!Number.isFinite(rate) || rate <= 0) return sum;
      return sum + count * rate;
    }, 0);
  }, [workerTypes]);

  const dailyTotal = workersTotal + taxiAmount;

  const updateType = (key: string, patch: Partial<WorkWorkerTypeFormRow>) => {
    setWorkerTypes((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const removeType = (key: string) => {
    setWorkerTypes((rows) => (rows.length <= 1 ? rows : rows.filter((row) => row.key !== key)));
  };

  const addType = () => {
    setWorkerTypes((rows) => [...rows, emptyType()]);
  };

  const buildPayload = () => {
    if (!userId) {
      throw new Error("Please sign in to save.");
    }
    if (!name.trim()) {
      throw new Error("Enter a job or site name.");
    }

    const parsedTypes = workerTypes.map((type) => ({
      label: type.label.trim(),
      workerCount: Number.parseInt(type.workerCount.replace(/,/g, ""), 10),
      dailyRate: Number.parseFloat(type.dailyRate.replace(/,/g, "")),
    }));

    if (parsedTypes.some((type) => !type.label)) {
      throw new Error("Enter a type name for every worker group.");
    }
    if (parsedTypes.some((type) => !Number.isInteger(type.workerCount) || type.workerCount <= 0)) {
      throw new Error("Enter a valid worker count for every type.");
    }
    if (parsedTypes.some((type) => !Number.isFinite(type.dailyRate) || type.dailyRate <= 0)) {
      throw new Error("Enter a valid daily rate for every type.");
    }

    let parsedTaxi = 0;
    if (dailyTaxiCharge.trim()) {
      parsedTaxi = Number.parseFloat(dailyTaxiCharge.replace(/,/g, ""));
      if (!Number.isFinite(parsedTaxi) || parsedTaxi < 0) {
        throw new Error("Enter a valid daily taxi charge.");
      }
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      throw new Error("Enter a valid start date.");
    }
    if (endDate && !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      throw new Error("Enter a valid end date.");
    }

    const startMs = parseDateInputToUtcNoonMs(startDate);
    const endMs = endDate ? parseDateInputToUtcNoonMs(endDate) : undefined;
    if (endMs !== undefined && endMs < startMs) {
      throw new Error("End date cannot be before start date.");
    }

    return {
      userId,
      name: name.trim(),
      startDate: startMs,
      endDate: endMs,
      clearEndDate: !endDate,
      autoCharge,
      dailyTaxiCharge: parsedTaxi > 0 ? parsedTaxi : 0,
      paymentMethod: paymentMethod as Doc<"workJobs">["paymentMethod"],
      note: note.trim() || undefined,
      eventId: parseEventId(eventId),
      workerTypes: parsedTypes,
    };
  };

  const persistJob = async () => {
    const { clearEndDate, ...payload } = buildPayload();
    if (isEdit && editJob) {
      await updateJob({
        ...payload,
        clearEndDate,
        jobId: editJob.id as Id<"workJobs">,
      });
      return editJob.id as Id<"workJobs">;
    }
    const result = await createJob(payload);
    return result.jobId;
  };

  const handleSave = async () => {
    setBusy(true);
    setError("");
    try {
      await persistJob();
      onSaved?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  };

  const handleMarkComplete = async () => {
    setBusy(true);
    setError("");
    try {
      const jobId = await persistJob();
      await markComplete({ userId: userId!, jobId });
      setCompleteConfirmOpen(false);
      onSaved?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete work.");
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
    ? "Update start date, worker types, and auto daily charges."
    : "Set a start date, add worker types with count × rate, and auto-record each day.";
  const saveLabel = "Save Work";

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
            {!isCompleted ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => setCompleteConfirmOpen(true)}
                className="flex w-full items-center justify-center gap-2 rounded-[16px] border border-slate-300 bg-white py-3 text-[0.875rem] font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60"
              >
                <Flag className="h-4 w-4" strokeWidth={2.25} />
                Mark Work Complete
              </button>
            ) : (
              <p className="rounded-[14px] bg-slate-100 px-3 py-2.5 text-center text-[0.8125rem] font-medium text-slate-700">
                This work job is marked complete
              </p>
            )}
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
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-white">
                <Users className="h-4 w-4" strokeWidth={2} />
              </span>
              <div>
                <p className="text-[0.9375rem] font-semibold text-ink">Worker types</p>
                <p className="text-[0.75rem] text-ink-secondary">Count × daily rate per type</p>
              </div>
            </div>
            <p className="rounded-full bg-slate-100 px-2.5 py-1 text-[0.75rem] font-semibold text-ink dark:bg-white/10">
              {formatCurrency(dailyTotal)}
            </p>
          </div>

          <div className="mb-4 flex items-center gap-3 rounded-[16px] border border-slate-200/90 bg-[var(--bg-muted)] px-3.5 py-3 dark:border-white/10">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-white">
              <Zap className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[0.8125rem] font-semibold text-ink">Auto charge each day</p>
              <p className="mt-0.5 text-[0.75rem] text-ink-muted">
                Workers + taxi as one daily work expense
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoCharge}
              aria-label="Auto charge each day"
              onClick={() => setAutoCharge((value) => !value)}
              className={`relative h-8 w-14 shrink-0 rounded-full p-1 transition-colors ${
                autoCharge ? "bg-teal-brand" : "bg-slate-300 dark:bg-[#3A3A3A]"
              }`}
            >
              <span
                className={`block h-6 w-6 rounded-full bg-[#FFFFFF] shadow-[0_1px_3px_rgba(0,0,0,0.35)] transition-transform duration-200 ease-out ${
                  autoCharge ? "translate-x-6" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          <div className="space-y-3">
            {workerTypes.map((type, index) => {
              const count = Number.parseInt(type.workerCount.replace(/,/g, ""), 10);
              const rate = Number.parseFloat(type.dailyRate.replace(/,/g, ""));
              const subtotal =
                Number.isInteger(count) && count > 0 && Number.isFinite(rate) && rate > 0
                  ? count * rate
                  : 0;
              const isFirstType = index === 0;
              const cardTotal = subtotal + (isFirstType ? taxiAmount : 0);

              return (
                <div
                  key={type.key}
                  className="overflow-hidden rounded-[18px] border border-slate-200/90 bg-[var(--bg-muted)] dark:border-white/10"
                >
                  <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 px-3.5 py-2.5 dark:border-white/10">
                    <p className="text-[0.8125rem] font-semibold text-ink">
                      Type {index + 1}
                    </p>
                    {workerTypes.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => removeType(type.key)}
                        className="rounded-lg p-1.5 text-orange-600 transition-colors hover:bg-orange-50"
                        aria-label={`Remove worker type ${index + 1}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ) : null}
                  </div>

                  <div className="space-y-3 p-3.5">
                    <label className="block">
                      <span className="mb-1.5 block text-[0.75rem] font-medium text-ink-secondary">
                        Type name
                      </span>
                      <input
                        type="text"
                        value={type.label}
                        onChange={(e) => updateType(type.key, { label: e.target.value })}
                        placeholder="Mason, Helper, Carpenter…"
                        className="w-full rounded-[14px] border border-slate-200 !bg-[var(--bg-primary)] px-3.5 py-3 text-[0.9375rem] font-semibold text-ink shadow-sm placeholder:font-normal placeholder:text-ink-muted focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400/25 dark:border-white/15"
                      />
                    </label>

                    <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2.5">
                      <label className="block">
                        <span className="mb-1.5 block text-[0.75rem] font-medium text-ink-secondary">
                          Workers
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={type.workerCount}
                          onChange={(e) =>
                            updateType(type.key, {
                              workerCount: e.target.value.replace(/[^\d]/g, ""),
                            })
                          }
                          placeholder="0"
                          className="w-full rounded-[14px] border border-slate-200 !bg-[var(--bg-primary)] px-3 py-3 text-center text-[1.0625rem] font-bold tabular-nums text-ink shadow-sm placeholder:font-normal placeholder:text-ink-muted focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400/25 dark:border-white/15"
                        />
                      </label>

                      <span
                        className="mb-3 flex h-8 w-8 items-center justify-center rounded-full bg-slate-300/70 text-[1rem] font-bold text-ink dark:bg-white/15 dark:text-white"
                        aria-hidden
                      >
                        ×
                      </span>

                      <label className="block">
                        <span className="mb-1.5 block text-[0.75rem] font-medium text-ink-secondary">
                          Daily rate
                        </span>
                        <div className="relative">
                          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[0.875rem] font-semibold text-ink-muted">
                            ₹
                          </span>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={type.dailyRate}
                            onChange={(e) =>
                              updateType(type.key, {
                                dailyRate: e.target.value.replace(/[^\d.]/g, ""),
                              })
                            }
                            placeholder="0.00"
                            className="w-full rounded-[14px] border border-slate-200 !bg-[var(--bg-primary)] py-3 pl-7 pr-3 text-center text-[1.0625rem] font-bold tabular-nums text-ink shadow-sm placeholder:font-normal placeholder:text-ink-muted focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400/25 dark:border-white/15"
                          />
                        </div>
                      </label>
                    </div>

                    {isFirstType ? (
                      <label className="block">
                        <span className="mb-1.5 flex items-center gap-1.5 text-[0.75rem] font-medium text-ink-secondary">
                          <Car className="h-3.5 w-3.5" strokeWidth={2} />
                          Daily taxi charge
                          <span className="font-normal text-ink-muted">(optional)</span>
                        </span>
                        <div className="relative">
                          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[0.875rem] font-semibold text-ink-muted">
                            ₹
                          </span>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={dailyTaxiCharge}
                            onChange={(e) =>
                              setDailyTaxiCharge(e.target.value.replace(/[^\d.]/g, ""))
                            }
                            placeholder="0.00"
                            className="w-full rounded-[14px] border border-slate-200 !bg-[var(--bg-primary)] py-3 pl-7 pr-3 text-center text-[1.0625rem] font-bold tabular-nums text-ink shadow-sm placeholder:font-normal placeholder:text-ink-muted focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400/25 dark:border-white/15"
                          />
                        </div>
                        <span className="mt-1.5 block text-[0.6875rem] text-ink-muted">
                          Same amount for day 1, day 2, and upcoming
                        </span>
                      </label>
                    ) : null}
                  </div>

                  <div className="flex items-center justify-between gap-3 border-t border-slate-200/80 bg-[var(--bg-card)] px-3.5 py-3 dark:border-white/10">
                    <div>
                      <p className="text-[0.75rem] font-medium text-ink-secondary">
                        {isFirstType && taxiAmount > 0 ? "Type + taxi" : "Type total"}
                      </p>
                      {autoCharge ? (
                        <p className="mt-0.5 text-[0.6875rem] text-teal-deep">Auto-charged daily</p>
                      ) : null}
                    </div>
                    <p className="text-[0.9375rem] font-bold tabular-nums text-ink">
                      {formatCurrency(cardTotal)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={addType}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-[14px] border border-dashed border-slate-300 bg-transparent py-3 text-[0.875rem] font-semibold text-ink transition-colors hover:border-slate-400 hover:bg-slate-50 dark:border-white/20 dark:hover:bg-white/5"
          >
            <Plus className="h-4 w-4" strokeWidth={2.5} />
            Add worker type
          </button>

          <div className="mt-3 flex items-center justify-between rounded-[16px] bg-slate-900 px-4 py-3.5 text-white shadow-[0_8px_20px_rgba(15,23,42,0.18)]">
            <div>
              <p className="text-[0.75rem] font-medium text-white/70">
                {autoCharge ? "Daily auto charge" : "Daily total"}
              </p>
              <p className="mt-0.5 text-[0.6875rem] text-white/50">
                {taxiAmount > 0
                  ? `Workers ${formatCurrency(workersTotal)} + taxi ${formatCurrency(taxiAmount)}`
                  : autoCharge
                    ? "Workers saved each day"
                    : "All worker types combined"}
              </p>
            </div>
            <p className="font-display text-[1.25rem] font-bold tabular-nums">
              {formatCurrency(dailyTotal)}
            </p>
          </div>
        </div>
      </BottomSheet>

      <ConfirmSheet
        open={completeConfirmOpen}
        onClose={() => setCompleteConfirmOpen(false)}
        onConfirm={handleMarkComplete}
        title="Mark work complete?"
        message={
          <>
            Save this job and mark it complete
            {name.trim() ? (
              <>
                {" "}
                for <span className="font-semibold text-ink">&quot;{name.trim()}&quot;</span>
              </>
            ) : null}
            ? End date will be set to today and daily charges will stop after that.
          </>
        }
        confirmLabel="Mark Complete"
        busy={busy}
      />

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

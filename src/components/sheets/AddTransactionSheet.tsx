import { useMutation } from "convex/react";
import {
  ArrowDownFromLine,
  Briefcase,
  Building2,
  Calendar,
  Check,
  Clock,
  Loader2,
  NotebookPen,
  Store,
  Trash2,
  User,
  Wallet,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { api } from "../../../convex/_generated/api";
import {
  combineDateAndTime,
  formatDisplayDate,
  formatDisplayTime,
  toDateInputValue,
  toTimeInputValue,
} from "../../lib/datetime";
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
} from "../../lib/transaction-options";
import type { TransactionRowData } from "../../lib/transaction-types";
import { BottomSheet } from "./BottomSheet";
import { ConfirmSheet, deleteItemMessage } from "./ConfirmSheet";
import { EventPickerField, parseEventId } from "./EventPickerField";
import { MerchantNameField } from "./MerchantNameField";
import { SheetFieldRow, SheetNativeInput, SheetSelect } from "./SheetFieldRow";

type AddTransactionSheetProps = {
  open: boolean;
  onClose: () => void;
  userId: Doc<"users">["_id"] | null;
  variant: "income" | "expense";
  editTransaction?: TransactionRowData | null;
  defaultEventId?: Id<"events">;
  elevated?: boolean;
};

const CONFIG = {
  income: {
    title: "Add Income",
    editTitle: "Edit Income",
    subtitle: "Record your earnings and grow financial clarity.",
    editSubtitle: "Update this income entry.",
    saveLabel: "Save Income",
    editSaveLabel: "Update Income",
    iconBg: "bg-transparent",
    iconColor: "text-income",
    Icon: Wallet,
    btnClass: "bg-gradient-to-r from-teal-brand to-teal-deep shadow-[0_10px_24px_rgba(196,94,18,0.28)]",
    sourceLabel: "Source",
    sourcePlaceholder: "Company / Client",
    defaultCategory: "salary",
    defaultPayment: "bank_transfer",
    categories: INCOME_CATEGORIES,
  },
  expense: {
    title: "Add Expense",
    editTitle: "Edit Expense",
    subtitle: "Track your spending and stay in control.",
    editSubtitle: "Update this expense entry.",
    saveLabel: "Save Expense",
    editSaveLabel: "Update Expense",
    iconBg: "bg-transparent",
    iconColor: "text-expense",
    Icon: ArrowDownFromLine,
    btnClass: "bg-gradient-to-r from-[#E87820] to-[#C45E12] shadow-[0_10px_24px_rgba(232,120,32,0.32)]",
    sourceLabel: "Merchant",
    sourcePlaceholder: "Store or vendor",
    defaultCategory: "food",
    defaultPayment: "upi",
    categories: EXPENSE_CATEGORIES,
  },
} as const;

function resetForm(variant: "income" | "expense") {
  const cfg = CONFIG[variant];
  return {
    amount: "",
    category: cfg.defaultCategory,
    date: toDateInputValue(),
    time: toTimeInputValue(),
    paymentMethod: cfg.defaultPayment,
    title: "",
    note: "",
    eventId: "",
  };
}

function formFromTransaction(tx: TransactionRowData) {
  const date = new Date(tx.occurredAt);
  return {
    amount: String(tx.amount),
    category: tx.categoryKey,
    date: toDateInputValue(date),
    time: toTimeInputValue(date),
    paymentMethod: tx.paymentMethod,
    title: tx.title,
    note: tx.note ?? "",
    eventId: tx.eventId ?? "",
  };
}

export function AddTransactionSheet({
  open,
  onClose,
  userId,
  variant,
  editTransaction = null,
  defaultEventId,
  elevated = false,
}: AddTransactionSheetProps) {
  const isEdit = editTransaction !== null;
  const cfg = CONFIG[variant];
  const createTx = useMutation(api.transactions.create);
  const updateTx = useMutation(api.transactions.update);
  const removeTx = useMutation(api.transactions.remove);

  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<string>(cfg.defaultCategory);
  const [date, setDate] = useState(toDateInputValue());
  const [time, setTime] = useState(toTimeInputValue());
  const [paymentMethod, setPaymentMethod] = useState<string>(cfg.defaultPayment);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [eventId, setEventId] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  useEffect(() => {
    if (!open) return;

    if (editTransaction) {
      const values = formFromTransaction(editTransaction);
      setAmount(values.amount);
      setCategory(values.category);
      setDate(values.date);
      setTime(values.time);
      setPaymentMethod(values.paymentMethod);
      setTitle(values.title);
      setNote(values.note);
      setEventId(values.eventId);
    } else {
      const fresh = resetForm(variant);
      setAmount(fresh.amount);
      setCategory(fresh.category);
      setDate(fresh.date);
      setTime(fresh.time);
      setPaymentMethod(fresh.paymentMethod);
      setTitle(fresh.title);
      setNote(fresh.note);
      setEventId(defaultEventId ?? fresh.eventId);
    }
    setError("");
  }, [open, variant, editTransaction, defaultEventId]);

  const handleSave = async () => {
    if (!userId) {
      setError("Please sign in to save.");
      return;
    }

    const parsed = Number.parseFloat(amount.replace(/,/g, ""));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError("Enter a valid amount.");
      return;
    }
    if (!title.trim()) {
      setError(`Enter a ${cfg.sourceLabel.toLowerCase()}.`);
      return;
    }

    const payload = {
      userId,
      type: variant,
      amount: parsed,
      title: title.trim(),
      category: category as Doc<"transactions">["category"],
      paymentMethod: paymentMethod as Doc<"transactions">["paymentMethod"],
      note: note.trim() || undefined,
      eventId: parseEventId(eventId),
      occurredAt: combineDateAndTime(date, time),
    };

    setBusy(true);
    setError("");
    try {
      if (isEdit && editTransaction) {
        await updateTx({
          ...payload,
          transactionId: editTransaction.id as Id<"transactions">,
        });
      } else {
        await createTx(payload);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = () => {
    if (!userId || !editTransaction) return;
    setDeleteConfirmOpen(true);
  };

  const confirmDelete = async () => {
    if (!userId || !editTransaction) return;

    setBusy(true);
    setError("");
    try {
      await removeTx({
        userId,
        transactionId: editTransaction.id as Id<"transactions">,
      });
      setDeleteConfirmOpen(false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete.");
    } finally {
      setBusy(false);
    }
  };

  const sheetTitle = isEdit ? cfg.editTitle : cfg.title;
  const sheetSubtitle = isEdit ? cfg.editSubtitle : cfg.subtitle;
  const saveLabel = isEdit ? cfg.editSaveLabel : cfg.saveLabel;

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
            className={`flex w-full items-center justify-center gap-2 rounded-[16px] py-3.5 text-[0.9375rem] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60 ${cfg.btnClass}`}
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
              onClick={handleDelete}
              className="flex w-full items-center justify-center gap-2 rounded-[16px] border border-orange-200 bg-orange-50 py-3 text-[0.875rem] font-semibold text-orange-600 transition-colors hover:bg-orange-100 disabled:opacity-60"
            >
              <Trash2 className="h-4 w-4" />
              Delete Transaction
            </button>
          ) : null}
        </div>
      }
    >
      <div className="flex flex-col items-center text-center">
        <div
          className={`mb-3 flex h-16 w-16 items-center justify-center rounded-full ${cfg.iconBg} ${cfg.iconColor}`}
        >
          <cfg.Icon className="h-8 w-8" strokeWidth={1.75} />
        </div>
        <h3 className="font-display text-[1.125rem] font-bold text-ink">{sheetTitle}</h3>
        <p className="mt-1 max-w-[280px] text-[0.8125rem] leading-relaxed text-ink-secondary">
          {sheetSubtitle}
        </p>
      </div>

      <div className="mt-6 rounded-[20px] bg-white px-4 py-2 shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
        <label className="block py-4 text-center">
          <span className="sr-only">Amount</span>
          <div className="flex items-baseline justify-center gap-1">
            <span className="text-[1.75rem] font-semibold text-ink-muted">₹</span>
            <input
              type="text"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
              placeholder="0.00"
              className="w-[180px] bg-transparent text-center font-display text-[2rem] font-bold text-ink placeholder:text-ink-muted/40 focus:outline-none"
            />
          </div>
        </label>

        <SheetFieldRow icon={<Briefcase className="h-4 w-4" />} label="Category">
          <SheetSelect
            value={category}
            onChange={setCategory}
            options={cfg.categories}
            ariaLabel="Category"
          />
        </SheetFieldRow>

        <SheetFieldRow icon={<Calendar className="h-4 w-4" />} label="Date">
          <SheetNativeInput
            type="date"
            value={date}
            onChange={setDate}
            displayValue={formatDisplayDate(date)}
          />
        </SheetFieldRow>

        <SheetFieldRow icon={<Clock className="h-4 w-4" />} label="Time">
          <SheetNativeInput
            type="time"
            value={time}
            onChange={setTime}
            displayValue={formatDisplayTime(time)}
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

        <MerchantNameField
          userId={userId}
          value={title}
          onChange={setTitle}
          enabled={open}
          label={cfg.sourceLabel}
          placeholder={cfg.sourcePlaceholder}
          icon={
            variant === "income" ? (
              <User className="h-4 w-4" />
            ) : (
              <Store className="h-4 w-4" />
            )
          }
        />

        <SheetFieldRow icon={<NotebookPen className="h-4 w-4" />} label="Note (Optional)">
          <SheetNativeInput
            type="text"
            value={note}
            onChange={setNote}
            placeholder="Add a note"
          />
        </SheetFieldRow>

        <EventPickerField userId={userId} value={eventId} onChange={setEventId} enabled={open} />
      </div>
    </BottomSheet>

      <ConfirmSheet
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        onConfirm={confirmDelete}
        title="Delete item?"
        message={editTransaction ? deleteItemMessage(editTransaction.title) : ""}
        confirmLabel="Delete"
        busy={busy}
      />
    </>
  );
}

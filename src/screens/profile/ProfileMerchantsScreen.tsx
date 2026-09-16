import { useMutation, useQuery } from "convex/react";
import { Plus, Store, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import type { Id } from "../../../convex/_generated/dataModel";
import { api } from "../../../convex/_generated/api";
import {
  ProfileCard,
  ProfileSubScreen,
} from "../../components/profile/ProfileSubScreen";
import { ConfirmSheet, deleteItemMessage } from "../../components/sheets/ConfirmSheet";
import { useAuth } from "../../context/AuthProvider";
import { getConvexUserId } from "../../lib/session";

export function ProfileMerchantsScreen() {
  const { user } = useAuth();
  const userId = getConvexUserId(user);
  const merchants = useQuery(api.merchants.list, userId ? { userId } : "skip");
  const createMerchant = useMutation(api.merchants.create);
  const updateMerchant = useMutation(api.merchants.update);
  const removeMerchant = useMutation(api.merchants.remove);

  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [deleteId, setDeleteId] = useState<Id<"merchants"> | null>(null);

  const rows = useMemo(() => merchants ?? [], [merchants]);
  const deleteTarget = rows.find((row) => row._id === deleteId) ?? null;
  const isLoading = userId !== null && merchants === undefined;

  const handleAdd = async () => {
    if (!userId) return;
    const name = draft.trim();
    if (!name) {
      setError("Enter a name.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      await createMerchant({ userId, name });
      setDraft("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add.");
    } finally {
      setBusy(false);
    }
  };

  const handleRename = async (merchantId: Id<"merchants">, name: string) => {
    if (!userId) return;
    const next = name.trim();
    if (!next) return;
    try {
      await updateMerchant({ userId, merchantId, name: next });
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update.");
    }
  };

  const confirmDelete = async () => {
    if (!userId || !deleteId) return;
    setBusy(true);
    setError("");
    try {
      await removeMerchant({ userId, merchantId: deleteId });
      setDeleteId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <ProfileSubScreen title="Saved Names">
        <p className="text-[0.8125rem] leading-relaxed text-ink-secondary">
          Save merchants, sources, lenders, and list names to pick later when adding income,
          expenses, credit, or purchases.
        </p>

        <ProfileCard className="p-4">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setError("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleAdd();
                }
              }}
              placeholder="Add a name"
              className="min-w-0 flex-1 rounded-[12px] border border-surface-border bg-white px-3 py-2.5 text-[0.875rem] font-semibold text-ink placeholder:font-normal placeholder:text-ink-muted focus:border-teal-brand/40 focus:outline-none focus:ring-2 focus:ring-teal-brand/15"
            />
            <button
              type="button"
              disabled={busy || !userId}
              onClick={() => void handleAdd()}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-teal-brand text-white disabled:opacity-60"
              aria-label="Add name"
            >
              <Plus className="h-5 w-5" strokeWidth={2.5} />
            </button>
          </div>
          {error ? <p className="mt-2 text-[0.75rem] text-orange-600">{error}</p> : null}
        </ProfileCard>

        <ProfileCard className="overflow-hidden p-0">
          {isLoading ? (
            <div className="space-y-2 p-4">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-12 animate-pulse rounded-[12px] bg-slate-100 dark:bg-white/10" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-10 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-teal-brand/10 text-teal-brand">
                <Store className="h-6 w-6" strokeWidth={1.75} />
              </div>
              <p className="font-display text-[0.9375rem] font-bold text-ink">No saved names yet</p>
              <p className="mt-1 text-[0.75rem] text-ink-secondary">
                Add merchants, sources, or list names above.
              </p>
            </div>
          ) : (
            <ul>
              {rows.map((row, index) => (
                <li
                  key={row._id}
                  className={`flex items-center gap-2 px-4 py-3 ${
                    index < rows.length - 1 ? "border-b border-surface-border/80" : ""
                  }`}
                >
                  <input
                    type="text"
                    defaultValue={row.name}
                    onBlur={(e) => {
                      if (e.target.value.trim() !== row.name) {
                        void handleRename(row._id, e.target.value);
                      }
                    }}
                    className="min-w-0 flex-1 bg-transparent text-[0.875rem] font-semibold text-ink focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setDeleteId(row._id)}
                    aria-label={`Delete ${row.name}`}
                    className="shrink-0 text-red-500 transition-colors hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </ProfileCard>
      </ProfileSubScreen>

      <ConfirmSheet
        open={deleteId !== null}
        onClose={() => setDeleteId(null)}
        onConfirm={confirmDelete}
        title="Delete saved name?"
        message={deleteTarget ? deleteItemMessage(deleteTarget.name) : ""}
        confirmLabel="Delete"
        busy={busy}
      />
    </>
  );
}

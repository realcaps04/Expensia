import { HardHat, Plus } from "lucide-react";

type WorkEmptyFooterProps = {
  onCreate: () => void;
  variant: "empty" | "end-of-list";
};

export function WorkEmptyFooter({ onCreate, variant }: WorkEmptyFooterProps) {
  if (variant === "empty") {
    return (
      <section className="rounded-[20px] bg-white px-6 py-10 text-center shadow-soft">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
          <HardHat className="h-6 w-6" strokeWidth={2} />
        </div>
        <p className="font-display text-[1.0625rem] font-semibold text-ink">No work jobs yet</p>
        <p className="mt-1 text-[0.8125rem] leading-relaxed text-ink-secondary">
          Add a job with a start date and workers. Auto charge records each day&apos;s pay in Convex.
        </p>
        <button
          type="button"
          onClick={onCreate}
          className="mt-5 inline-flex items-center gap-1.5 rounded-pill bg-slate-900 px-4 py-2.5 text-[0.8125rem] font-semibold text-white"
        >
          <Plus className="h-4 w-4" strokeWidth={2.5} />
          Add Work
        </button>
      </section>
    );
  }

  return (
    <button
      type="button"
      onClick={onCreate}
      className="flex w-full items-center justify-center gap-2 rounded-[16px] border border-dashed border-slate-300 bg-white/70 py-3.5 text-[0.875rem] font-semibold text-slate-700"
    >
      <Plus className="h-4 w-4" strokeWidth={2.5} />
      Add another work job
    </button>
  );
}

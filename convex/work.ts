import { mutation, query, type MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { paymentMethod } from "./validators";

const MAX_AUTO_CHARGE_DAYS = 120;

const workerTypeInput = v.object({
  label: v.string(),
  workerCount: v.number(),
  dailyRate: v.number(),
});

type WorkerTypeInput = {
  label: string;
  workerCount: number;
  dailyRate: number;
};

async function assertJobOwner(ctx: MutationCtx, userId: Id<"users">, jobId: Id<"workJobs">) {
  const job = await ctx.db.get(jobId);
  if (!job || job.userId !== userId) {
    throw new Error("Work job not found.");
  }
  return job;
}

function normalizeWorkerTypes(types: WorkerTypeInput[]) {
  if (types.length === 0) {
    throw new Error("Add at least one worker type.");
  }

  const seen = new Set<string>();
  return types.map((type, index) => {
    const label = type.label.trim();
    if (!label) throw new Error(`Enter a type name for worker group ${index + 1}.`);

    const key = label.toLowerCase();
    if (seen.has(key)) {
      throw new Error(`"${label}" is already added. Duplicate worker types are not allowed.`);
    }
    seen.add(key);

    if (!Number.isInteger(type.workerCount) || type.workerCount <= 0) {
      throw new Error(`Enter a valid worker count for "${label}".`);
    }
    if (!Number.isFinite(type.dailyRate) || type.dailyRate <= 0) {
      throw new Error(`Enter a valid daily rate for "${label}".`);
    }

    return {
      label,
      workerCount: type.workerCount,
      dailyRate: type.dailyRate,
      subtotal: type.workerCount * type.dailyRate,
    };
  });
}

function normalizeTaxiCharge(value: number | undefined) {
  if (value === undefined) return 0;
  if (!Number.isFinite(value) || value < 0) {
    throw new Error("Enter a valid daily taxi charge.");
  }
  return value;
}

function summarizeTypes(
  types: Array<{ label: string; workerCount: number; dailyRate: number; subtotal?: number }>,
  taxiCharge = 0,
) {
  const workerCount = types.reduce((sum, type) => sum + type.workerCount, 0);
  const workersTotal = types.reduce(
    (sum, type) => sum + (type.subtotal ?? type.workerCount * type.dailyRate),
    0,
  );
  const taxi = taxiCharge > 0 ? taxiCharge : 0;
  const dailyPayroll = workersTotal + taxi;
  const workerBreakdown = types
    .map((type) => `${type.label} ${type.workerCount}×${type.dailyRate}`)
    .join("; ");
  const breakdown =
    taxi > 0
      ? workerBreakdown
        ? `${workerBreakdown}; Taxi ${taxi}`
        : `Taxi ${taxi}`
      : workerBreakdown;
  return { workerCount, workersTotal, taxiCharge: taxi, dailyPayroll, breakdown };
}

/** Snap any instant to UTC noon on its UTC calendar day (timezone-stable job dates). */
function normalizeJobDayMs(ms: number) {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12, 0, 0, 0);
}

function utcDateKeyFromMs(ms: number) {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function chargeWindowEnd(job: Doc<"workJobs">, now = Date.now()) {
  const today = normalizeJobDayMs(now);
  if (job.endDate !== undefined) {
    return Math.min(normalizeJobDayMs(job.endDate), today);
  }
  return today;
}

function eachDateKey(startMs: number, endMs: number) {
  const keys: string[] = [];
  let cursor = normalizeJobDayMs(startMs);
  const end = normalizeJobDayMs(endMs);
  if (cursor > end) return keys;

  let count = 0;
  while (cursor <= end && count < MAX_AUTO_CHARGE_DAYS) {
    keys.push(utcDateKeyFromMs(cursor));
    cursor += 86_400_000;
    count += 1;
  }
  return keys;
}

function noonForDateKey(dateKey: string) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return Date.UTC(y, m - 1, d, 12, 0, 0, 0);
}

async function replaceWorkerTypes(
  ctx: MutationCtx,
  userId: Id<"users">,
  jobId: Id<"workJobs">,
  types: Array<{ label: string; workerCount: number; dailyRate: number }>,
  now: number,
) {
  const existing = await ctx.db
    .query("workWorkerTypes")
    .withIndex("by_job", (q) => q.eq("jobId", jobId))
    .collect();

  for (const row of existing) {
    await ctx.db.delete(row._id);
  }

  for (const type of types) {
    await ctx.db.insert("workWorkerTypes", {
      userId,
      jobId,
      label: type.label,
      workerCount: type.workerCount,
      dailyRate: type.dailyRate,
      createdAt: now,
      updatedAt: now,
    });
  }
}

async function loadJobTypes(ctx: MutationCtx | { db: MutationCtx["db"] }, jobId: Id<"workJobs">) {
  const types = await ctx.db
    .query("workWorkerTypes")
    .withIndex("by_job", (q) => q.eq("jobId", jobId))
    .collect();

  return types
    .map((type) => ({
      _id: type._id,
      label: type.label,
      workerCount: type.workerCount,
      dailyRate: type.dailyRate,
      subtotal: type.workerCount * type.dailyRate,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

function dayStatus(charge: Doc<"workDayCharges">) {
  return charge.status ?? "charged";
}

async function deleteChargeTransaction(
  ctx: MutationCtx,
  userId: Id<"users">,
  transactionId: Id<"transactions"> | undefined,
) {
  if (!transactionId) return;
  const tx = await ctx.db.get(transactionId);
  if (tx && tx.userId === userId) {
    await ctx.db.delete(transactionId);
  }
}

async function upsertChargedDay(
  ctx: MutationCtx,
  job: Doc<"workJobs">,
  dateKey: string,
  summary: { workerCount: number; dailyPayroll: number; breakdown: string },
  existing: Doc<"workDayCharges"> | null,
  now: number,
) {
  const amount = summary.dailyPayroll;
  const title = `${job.name} · ${summary.workerCount} workers`;
  const note = `Auto daily work charge · ${summary.breakdown} · ${dateKey}${
    job.note ? ` · ${job.note}` : ""
  }`;
  const occurredAt = noonForDateKey(dateKey);

  if (existing) {
    let transactionId = existing.transactionId;
    if (transactionId) {
      const tx = await ctx.db.get(transactionId);
      if (tx && tx.userId === job.userId) {
        await ctx.db.patch(transactionId, {
          amount,
          title,
          paymentMethod: job.paymentMethod,
          note,
          eventId: job.eventId,
          occurredAt,
          updatedAt: now,
        });
      } else {
        transactionId = undefined;
      }
    }

    if (!transactionId) {
      transactionId = await ctx.db.insert("transactions", {
        userId: job.userId,
        type: "expense",
        amount,
        title,
        category: "work",
        paymentMethod: job.paymentMethod,
        note,
        eventId: job.eventId,
        occurredAt,
        createdAt: now,
        updatedAt: now,
      });
    }

    await ctx.db.patch(existing._id, {
      status: "charged",
      workerCount: summary.workerCount,
      amount,
      breakdown: summary.breakdown,
      transactionId,
      updatedAt: now,
    });
    return "updated" as const;
  }

  const transactionId = await ctx.db.insert("transactions", {
    userId: job.userId,
    type: "expense",
    amount,
    title,
    category: "work",
    paymentMethod: job.paymentMethod,
    note,
    eventId: job.eventId,
    occurredAt,
    createdAt: now,
    updatedAt: now,
  });

  await ctx.db.insert("workDayCharges", {
    userId: job.userId,
    jobId: job._id,
    dateKey,
    status: "charged",
    workerCount: summary.workerCount,
    amount,
    breakdown: summary.breakdown,
    transactionId,
    createdAt: now,
    updatedAt: now,
  });

  return "created" as const;
}

async function syncJobCharges(ctx: MutationCtx, job: Doc<"workJobs">) {
  if (job.isArchived || !job.autoCharge) {
    return { created: 0, updated: 0, removed: 0, totalAmount: 0 };
  }

  const types = await loadJobTypes(ctx, job._id);
  if (types.length === 0) {
    return { created: 0, updated: 0, removed: 0, totalAmount: 0 };
  }

  const summary = summarizeTypes(types, job.dailyTaxiCharge ?? 0);
  const dateKeys = eachDateKey(job.startDate, chargeWindowEnd(job));
  const dateKeySet = new Set(dateKeys);
  const now = Date.now();
  let created = 0;
  let updated = 0;
  let removed = 0;
  let totalAmount = 0;

  const existingCharges = await ctx.db
    .query("workDayCharges")
    .withIndex("by_job", (q) => q.eq("jobId", job._id))
    .collect();

  // Remove day rows that fall outside the current start/end window.
  for (const charge of existingCharges) {
    if (dateKeySet.has(charge.dateKey)) continue;

    await deleteChargeTransaction(ctx, job.userId, charge.transactionId);
    await ctx.db.delete(charge._id);
    removed += 1;
  }

  for (const dateKey of dateKeys) {
    const existing = await ctx.db
      .query("workDayCharges")
      .withIndex("by_job_and_date", (q) => q.eq("jobId", job._id).eq("dateKey", dateKey))
      .unique();

    // Respect manually skipped days — do not auto-recharge them.
    if (existing && dayStatus(existing) === "skipped") {
      continue;
    }

    const result = await upsertChargedDay(ctx, job, dateKey, summary, existing, now);
    if (result === "created") created += 1;
    else updated += 1;
    totalAmount += summary.dailyPayroll;
  }

  if (created > 0 || updated > 0 || removed > 0) {
    await ctx.db.patch(job.userId, { updatedAt: now, lastSeenAt: now });
    await ctx.db.patch(job._id, { updatedAt: now });
  }

  return { created, updated, removed, totalAmount };
}

export const create = mutation({
  args: {
    userId: v.id("users"),
    name: v.string(),
    startDate: v.number(),
    endDate: v.optional(v.number()),
    autoCharge: v.boolean(),
    dailyTaxiCharge: v.optional(v.number()),
    paymentMethod,
    note: v.optional(v.string()),
    eventId: v.optional(v.id("events")),
    workerTypes: v.array(workerTypeInput),
  },
  handler: async (ctx, args) => {
    const name = args.name.trim();
    if (!name) throw new Error("Enter a job or site name.");

    const user = await ctx.db.get(args.userId);
    if (!user) throw new Error("User not found.");

    const startDate = normalizeJobDayMs(args.startDate);
    const endDate =
      args.endDate !== undefined ? normalizeJobDayMs(args.endDate) : undefined;
    if (endDate !== undefined && endDate < startDate) {
      throw new Error("End date cannot be before start date.");
    }

    if (args.eventId) {
      const event = await ctx.db.get(args.eventId);
      if (!event || event.userId !== args.userId) {
        throw new Error("Event not found.");
      }
    }

    const workerTypes = normalizeWorkerTypes(args.workerTypes);
    const dailyTaxiCharge = normalizeTaxiCharge(args.dailyTaxiCharge);
    const now = Date.now();

    const jobId = await ctx.db.insert("workJobs", {
      userId: args.userId,
      name,
      startDate,
      endDate,
      autoCharge: args.autoCharge,
      dailyTaxiCharge: dailyTaxiCharge > 0 ? dailyTaxiCharge : undefined,
      paymentMethod: args.paymentMethod,
      note: args.note?.trim() || undefined,
      eventId: args.eventId,
      isCompleted: false,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    });

    await replaceWorkerTypes(ctx, args.userId, jobId, workerTypes, now);

    const job = await ctx.db.get(jobId);
    if (!job) throw new Error("Work job not found.");

    const sync = await syncJobCharges(ctx, job);
    await ctx.db.patch(args.userId, { updatedAt: now, lastSeenAt: now });

    return { jobId, ...sync };
  },
});

export const update = mutation({
  args: {
    userId: v.id("users"),
    jobId: v.id("workJobs"),
    name: v.string(),
    startDate: v.number(),
    endDate: v.optional(v.number()),
    /** When true, clears endDate in the DB even if endDate arg is omitted. */
    clearEndDate: v.optional(v.boolean()),
    autoCharge: v.boolean(),
    dailyTaxiCharge: v.optional(v.number()),
    paymentMethod,
    note: v.optional(v.string()),
    eventId: v.optional(v.id("events")),
    workerTypes: v.array(workerTypeInput),
  },
  handler: async (ctx, args) => {
    await assertJobOwner(ctx, args.userId, args.jobId);

    const name = args.name.trim();
    if (!name) throw new Error("Enter a job or site name.");

    const startDate = normalizeJobDayMs(args.startDate);
    const endDate =
      args.clearEndDate === true
        ? undefined
        : args.endDate !== undefined
          ? normalizeJobDayMs(args.endDate)
          : undefined;
    if (endDate !== undefined && endDate < startDate) {
      throw new Error("End date cannot be before start date.");
    }

    if (args.eventId) {
      const event = await ctx.db.get(args.eventId);
      if (!event || event.userId !== args.userId) {
        throw new Error("Event not found.");
      }
    }

    const workerTypes = normalizeWorkerTypes(args.workerTypes);
    const dailyTaxiCharge = normalizeTaxiCharge(args.dailyTaxiCharge);
    const now = Date.now();

    await ctx.db.patch(args.jobId, {
      name,
      startDate,
      endDate,
      autoCharge: args.autoCharge,
      dailyTaxiCharge: dailyTaxiCharge > 0 ? dailyTaxiCharge : undefined,
      paymentMethod: args.paymentMethod,
      note: args.note?.trim() || undefined,
      eventId: args.eventId,
      updatedAt: now,
    });

    await replaceWorkerTypes(ctx, args.userId, args.jobId, workerTypes, now);

    const updated = await ctx.db.get(args.jobId);
    if (!updated) throw new Error("Work job not found.");

    // Date window changes must resync daily charges (add/remove days outside range).
    const sync = await syncJobCharges(ctx, updated);
    await ctx.db.patch(args.userId, { updatedAt: now, lastSeenAt: now });
    return { jobId: args.jobId, ...sync };
  },
});

export const syncDailyCharges = mutation({
  args: {
    userId: v.id("users"),
    jobId: v.optional(v.id("workJobs")),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db.get(args.userId);
    if (!user) throw new Error("User not found.");

    const jobs = args.jobId
      ? [await assertJobOwner(ctx, args.userId, args.jobId)]
      : await ctx.db
          .query("workJobs")
          .withIndex("by_user_and_archived", (q) =>
            q.eq("userId", args.userId).eq("isArchived", false),
          )
          .collect();

    let created = 0;
    let totalAmount = 0;
    for (const job of jobs) {
      const result = await syncJobCharges(ctx, job);
      created += result.created;
      totalAmount += result.totalAmount;
    }

    return { created, totalAmount };
  },
});

export const markComplete = mutation({
  args: {
    userId: v.id("users"),
    jobId: v.id("workJobs"),
  },
  handler: async (ctx, args) => {
    const job = await assertJobOwner(ctx, args.userId, args.jobId);
    if (job.isCompleted) {
      return { jobId: args.jobId, alreadyCompleted: true };
    }

    const now = Date.now();
    const today = normalizeJobDayMs(now);
    const endDate =
      job.endDate !== undefined ? Math.min(normalizeJobDayMs(job.endDate), today) : today;

    if (endDate < normalizeJobDayMs(job.startDate)) {
      throw new Error("Cannot complete a job before its start date.");
    }

    await ctx.db.patch(args.jobId, {
      isCompleted: true,
      completedAt: now,
      endDate,
      updatedAt: now,
    });

    const updated = await ctx.db.get(args.jobId);
    if (!updated) throw new Error("Work job not found.");

    const sync = await syncJobCharges(ctx, updated);
    await ctx.db.patch(args.userId, { updatedAt: now, lastSeenAt: now });
    return { jobId: args.jobId, alreadyCompleted: false, ...sync };
  },
});

async function applyDayWorked(
  ctx: MutationCtx,
  job: Doc<"workJobs">,
  dateKey: string,
  worked: boolean,
  summary: { workerCount: number; dailyPayroll: number; breakdown: string },
  now: number,
) {
  const existing = await ctx.db
    .query("workDayCharges")
    .withIndex("by_job_and_date", (q) => q.eq("jobId", job._id).eq("dateKey", dateKey))
    .unique();

  if (worked) {
    await upsertChargedDay(ctx, job, dateKey, summary, existing, now);
    return;
  }

  if (existing) {
    await deleteChargeTransaction(ctx, job.userId, existing.transactionId);
    await ctx.db.patch(existing._id, {
      status: "skipped",
      amount: 0,
      workerCount: summary.workerCount,
      breakdown: summary.breakdown,
      transactionId: undefined,
      updatedAt: now,
    });
    return;
  }

  await ctx.db.insert("workDayCharges", {
    userId: job.userId,
    jobId: job._id,
    dateKey,
    status: "skipped",
    workerCount: summary.workerCount,
    amount: 0,
    breakdown: summary.breakdown,
    createdAt: now,
    updatedAt: now,
  });
}

export const setDayWorked = mutation({
  args: {
    userId: v.id("users"),
    jobId: v.id("workJobs"),
    dateKey: v.string(),
    worked: v.boolean(),
  },
  handler: async (ctx, args) => {
    const job = await assertJobOwner(ctx, args.userId, args.jobId);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args.dateKey)) {
      throw new Error("Invalid date.");
    }

    const windowKeys = new Set(eachDateKey(job.startDate, chargeWindowEnd(job)));
    if (!windowKeys.has(args.dateKey)) {
      throw new Error("Date is outside this work job range.");
    }

    const types = await loadJobTypes(ctx, job._id);
    if (types.length === 0) {
      throw new Error("Add worker types before marking days.");
    }

    const summary = summarizeTypes(types, job.dailyTaxiCharge ?? 0);
    const now = Date.now();
    await applyDayWorked(ctx, job, args.dateKey, args.worked, summary, now);

    await ctx.db.patch(args.userId, { updatedAt: now, lastSeenAt: now });
    await ctx.db.patch(args.jobId, { updatedAt: now });
    return { dateKey: args.dateKey, worked: args.worked };
  },
});

/** Apply one day's worked/skipped status to that day and all later days in range. */
export const setDaysFrom = mutation({
  args: {
    userId: v.id("users"),
    jobId: v.id("workJobs"),
    fromDateKey: v.string(),
    worked: v.boolean(),
    /** When false, only days after fromDateKey are updated (leave the source day alone). */
    includeFrom: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const job = await assertJobOwner(ctx, args.userId, args.jobId);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args.fromDateKey)) {
      throw new Error("Invalid date.");
    }

    const windowKeys = eachDateKey(job.startDate, chargeWindowEnd(job));
    if (!windowKeys.includes(args.fromDateKey)) {
      throw new Error("Date is outside this work job range.");
    }

    const types = await loadJobTypes(ctx, job._id);
    if (types.length === 0) {
      throw new Error("Add worker types before marking days.");
    }

    const includeFrom = args.includeFrom !== false;
    const targetKeys = windowKeys.filter((key) =>
      includeFrom ? key >= args.fromDateKey : key > args.fromDateKey,
    );
    if (targetKeys.length === 0) {
      return { updated: 0, fromDateKey: args.fromDateKey, worked: args.worked };
    }

    const summary = summarizeTypes(types, job.dailyTaxiCharge ?? 0);
    const now = Date.now();
    for (const dateKey of targetKeys) {
      await applyDayWorked(ctx, job, dateKey, args.worked, summary, now);
    }

    await ctx.db.patch(args.userId, { updatedAt: now, lastSeenAt: now });
    await ctx.db.patch(args.jobId, { updatedAt: now });
    return { updated: targetKeys.length, fromDateKey: args.fromDateKey, worked: args.worked };
  },
});

export const remove = mutation({
  args: {
    userId: v.id("users"),
    jobId: v.id("workJobs"),
    deleteTransactions: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await assertJobOwner(ctx, args.userId, args.jobId);

    const charges = await ctx.db
      .query("workDayCharges")
      .withIndex("by_job", (q) => q.eq("jobId", args.jobId))
      .collect();

    for (const charge of charges) {
      if (args.deleteTransactions !== false) {
        await deleteChargeTransaction(ctx, args.userId, charge.transactionId);
      }
      await ctx.db.delete(charge._id);
    }

    const types = await ctx.db
      .query("workWorkerTypes")
      .withIndex("by_job", (q) => q.eq("jobId", args.jobId))
      .collect();

    for (const type of types) {
      await ctx.db.delete(type._id);
    }

    await ctx.db.delete(args.jobId);
    return args.jobId;
  },
});

export const listWithTotals = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const jobs = await ctx.db
      .query("workJobs")
      .withIndex("by_user_and_archived", (q) =>
        q.eq("userId", args.userId).eq("isArchived", false),
      )
      .collect();

    const rows = await Promise.all(
      jobs.map(async (job) => {
        const types = await ctx.db
          .query("workWorkerTypes")
          .withIndex("by_job", (q) => q.eq("jobId", job._id))
          .collect();

        const workerTypes = types
          .map((type) => ({
            _id: type._id,
            label: type.label,
            workerCount: type.workerCount,
            dailyRate: type.dailyRate,
            subtotal: type.workerCount * type.dailyRate,
          }))
          .sort((a, b) => a.label.localeCompare(b.label));

        const summary = summarizeTypes(workerTypes, job.dailyTaxiCharge ?? 0);
        const charges = await ctx.db
          .query("workDayCharges")
          .withIndex("by_job", (q) => q.eq("jobId", job._id))
          .collect();

        const charged = charges.filter((row) => dayStatus(row) === "charged");

        return {
          ...job,
          workerTypes,
          workerCount: summary.workerCount,
          dailyTaxiCharge: summary.taxiCharge,
          dailyPayroll: summary.dailyPayroll,
          typeCount: workerTypes.length,
          chargedDays: charged.length,
          skippedDays: charges.length - charged.length,
          chargeCount: charged.length,
          totalAmount: charged.reduce((sum, row) => sum + row.amount, 0),
        };
      }),
    );

    return rows.sort((a, b) => b.startDate - a.startDate || b.updatedAt - a.updatedAt);
  },
});

export const getJob = query({
  args: {
    userId: v.id("users"),
    jobId: v.id("workJobs"),
  },
  handler: async (ctx, args) => {
    const job = await ctx.db.get(args.jobId);
    if (!job || job.userId !== args.userId) return null;

    const types = await ctx.db
      .query("workWorkerTypes")
      .withIndex("by_job", (q) => q.eq("jobId", job._id))
      .collect();

    const workerTypes = types
      .map((type) => ({
        _id: type._id,
        label: type.label,
        workerCount: type.workerCount,
        dailyRate: type.dailyRate,
        subtotal: type.workerCount * type.dailyRate,
      }))
      .sort((a, b) => a.label.localeCompare(b.label));

    const summary = summarizeTypes(
      workerTypes.length > 0 ? workerTypes : [],
      job.dailyTaxiCharge ?? 0,
    );
    const charges = await ctx.db
      .query("workDayCharges")
      .withIndex("by_job", (q) => q.eq("jobId", job._id))
      .collect();

    const chargeByDate = new Map(charges.map((charge) => [charge.dateKey, charge]));
    const windowKeys = eachDateKey(job.startDate, chargeWindowEnd(job));

    const dailyCharges = windowKeys
      .map((dateKey) => {
        const charge = chargeByDate.get(dateKey);
        const status = (charge ? dayStatus(charge) : "pending") as
          | "charged"
          | "skipped"
          | "pending";
        const worked = status === "charged";
        return {
          dateKey,
          status,
          worked,
          amount: worked ? charge?.amount ?? summary.dailyPayroll : 0,
          workerCount: charge?.workerCount ?? summary.workerCount,
          breakdown: charge?.breakdown ?? summary.breakdown,
        };
      })
      .sort((a, b) => (a.dateKey < b.dateKey ? 1 : -1));

    const charged = dailyCharges.filter((day) => day.worked);

    return {
      ...job,
      workerTypes,
      workerCount: summary.workerCount,
      dailyTaxiCharge: summary.taxiCharge,
      dailyPayroll: summary.dailyPayroll,
      typeCount: workerTypes.length,
      totalAmount: charged.reduce((sum, row) => sum + row.amount, 0),
      chargedDays: charged.length,
      skippedDays: dailyCharges.filter((day) => day.status === "skipped").length,
      chargeCount: charged.length,
      dailyCharges,
    };
  },
});

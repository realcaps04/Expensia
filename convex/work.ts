import { mutation, query, type MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { addDays, dateKeyFromMs, startOfDayMs } from "./lib/helpers";
import { paymentMethod } from "./validators";

const MAX_AUTO_CHARGE_DAYS = 120;

const workerInput = v.object({
  name: v.string(),
  dailyRate: v.number(),
});

async function assertJobOwner(ctx: MutationCtx, userId: Id<"users">, jobId: Id<"workJobs">) {
  const job = await ctx.db.get(jobId);
  if (!job || job.userId !== userId) {
    throw new Error("Work job not found.");
  }
  return job;
}

function normalizeWorkers(workers: Array<{ name: string; dailyRate: number }>) {
  if (workers.length === 0) {
    throw new Error("Add at least one worker.");
  }

  const seen = new Set<string>();
  return workers.map((worker, index) => {
    const name = worker.name.trim();
    if (!name) throw new Error(`Enter a name for worker ${index + 1}.`);

    const key = name.toLowerCase();
    if (seen.has(key)) {
      throw new Error(`"${name}" is already on this job. Duplicate workers are not allowed.`);
    }
    seen.add(key);

    if (!Number.isFinite(worker.dailyRate) || worker.dailyRate <= 0) {
      throw new Error(`Enter a valid daily rate for "${name}".`);
    }

    return { name, dailyRate: worker.dailyRate };
  });
}

function chargeWindowEnd(job: Doc<"workJobs">, now = Date.now()) {
  const todayStart = startOfDayMs(new Date(now));
  if (job.endDate !== undefined) {
    return Math.min(startOfDayMs(new Date(job.endDate)), todayStart);
  }
  return todayStart;
}

function eachDateKey(startMs: number, endMs: number) {
  const keys: string[] = [];
  let cursor = startOfDayMs(new Date(startMs));
  const end = startOfDayMs(new Date(endMs));
  if (cursor > end) return keys;

  let count = 0;
  while (cursor <= end && count < MAX_AUTO_CHARGE_DAYS) {
    keys.push(dateKeyFromMs(cursor));
    cursor = startOfDayMs(addDays(new Date(cursor), 1));
    count += 1;
  }
  return keys;
}

function noonForDateKey(dateKey: string) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0).getTime();
}

async function syncJobCharges(ctx: MutationCtx, job: Doc<"workJobs">) {
  if (!job.autoCharge || job.isArchived) {
    return { created: 0, totalAmount: 0 };
  }

  const workers = await ctx.db
    .query("workWorkers")
    .withIndex("by_job", (q) => q.eq("jobId", job._id))
    .collect();

  if (workers.length === 0) {
    return { created: 0, totalAmount: 0 };
  }

  const dateKeys = eachDateKey(job.startDate, chargeWindowEnd(job));
  const now = Date.now();
  let created = 0;
  let totalAmount = 0;

  for (const worker of workers) {
    for (const dateKey of dateKeys) {
      const existing = await ctx.db
        .query("workDayCharges")
        .withIndex("by_job_worker_date", (q) =>
          q.eq("jobId", job._id).eq("workerId", worker._id).eq("dateKey", dateKey),
        )
        .unique();

      if (existing) continue;

      const amount = worker.dailyRate;
      const transactionId = await ctx.db.insert("transactions", {
        userId: job.userId,
        type: "expense",
        amount,
        title: `${worker.name} · ${job.name}`,
        category: "work",
        paymentMethod: job.paymentMethod,
        note: `Auto daily work charge · ${dateKey}${job.note ? ` · ${job.note}` : ""}`,
        eventId: job.eventId,
        occurredAt: noonForDateKey(dateKey),
        createdAt: now,
        updatedAt: now,
      });

      await ctx.db.insert("workDayCharges", {
        userId: job.userId,
        jobId: job._id,
        workerId: worker._id,
        dateKey,
        amount,
        transactionId,
        createdAt: now,
      });

      created += 1;
      totalAmount += amount;
    }
  }

  if (created > 0) {
    await ctx.db.patch(job.userId, { updatedAt: now, lastSeenAt: now });
    await ctx.db.patch(job._id, { updatedAt: now });
  }

  return { created, totalAmount };
}

async function upsertWorkers(
  ctx: MutationCtx,
  userId: Id<"users">,
  jobId: Id<"workJobs">,
  workers: Array<{ name: string; dailyRate: number }>,
  now: number,
) {
  const existing = await ctx.db
    .query("workWorkers")
    .withIndex("by_job", (q) => q.eq("jobId", jobId))
    .collect();

  const byName = new Map(existing.map((row) => [row.name.toLowerCase(), row]));
  const keepIds = new Set<Id<"workWorkers">>();

  for (const worker of workers) {
    const key = worker.name.toLowerCase();
    const current = byName.get(key);
    if (current) {
      await ctx.db.patch(current._id, {
        name: worker.name,
        dailyRate: worker.dailyRate,
        updatedAt: now,
      });
      keepIds.add(current._id);
      continue;
    }

    const workerId = await ctx.db.insert("workWorkers", {
      userId,
      jobId,
      name: worker.name,
      dailyRate: worker.dailyRate,
      createdAt: now,
      updatedAt: now,
    });
    keepIds.add(workerId);
  }

  for (const row of existing) {
    if (keepIds.has(row._id)) continue;

    const linkedCharge = await ctx.db
      .query("workDayCharges")
      .withIndex("by_worker", (q) => q.eq("workerId", row._id))
      .first();

    if (linkedCharge) {
      // Keep historical worker rows that already produced charges.
      continue;
    }

    await ctx.db.delete(row._id);
  }
}

export const create = mutation({
  args: {
    userId: v.id("users"),
    name: v.string(),
    startDate: v.number(),
    endDate: v.optional(v.number()),
    autoCharge: v.boolean(),
    paymentMethod,
    note: v.optional(v.string()),
    eventId: v.optional(v.id("events")),
    workers: v.array(workerInput),
  },
  handler: async (ctx, args) => {
    const name = args.name.trim();
    if (!name) throw new Error("Enter a job or site name.");

    const user = await ctx.db.get(args.userId);
    if (!user) throw new Error("User not found.");

    const startDate = startOfDayMs(new Date(args.startDate));
    const endDate =
      args.endDate !== undefined ? startOfDayMs(new Date(args.endDate)) : undefined;
    if (endDate !== undefined && endDate < startDate) {
      throw new Error("End date cannot be before start date.");
    }

    if (args.eventId) {
      const event = await ctx.db.get(args.eventId);
      if (!event || event.userId !== args.userId) {
        throw new Error("Event not found.");
      }
    }

    const workers = normalizeWorkers(args.workers);
    const now = Date.now();

    const jobId = await ctx.db.insert("workJobs", {
      userId: args.userId,
      name,
      startDate,
      endDate,
      autoCharge: args.autoCharge,
      paymentMethod: args.paymentMethod,
      note: args.note?.trim() || undefined,
      eventId: args.eventId,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    });

    await upsertWorkers(ctx, args.userId, jobId, workers, now);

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
    autoCharge: v.boolean(),
    paymentMethod,
    note: v.optional(v.string()),
    eventId: v.optional(v.id("events")),
    workers: v.array(workerInput),
  },
  handler: async (ctx, args) => {
    await assertJobOwner(ctx, args.userId, args.jobId);

    const name = args.name.trim();
    if (!name) throw new Error("Enter a job or site name.");

    const startDate = startOfDayMs(new Date(args.startDate));
    const endDate =
      args.endDate !== undefined ? startOfDayMs(new Date(args.endDate)) : undefined;
    if (endDate !== undefined && endDate < startDate) {
      throw new Error("End date cannot be before start date.");
    }

    if (args.eventId) {
      const event = await ctx.db.get(args.eventId);
      if (!event || event.userId !== args.userId) {
        throw new Error("Event not found.");
      }
    }

    const workers = normalizeWorkers(args.workers);
    const now = Date.now();

    await ctx.db.patch(args.jobId, {
      name,
      startDate,
      endDate,
      autoCharge: args.autoCharge,
      paymentMethod: args.paymentMethod,
      note: args.note?.trim() || undefined,
      eventId: args.eventId,
      updatedAt: now,
    });

    await upsertWorkers(ctx, args.userId, args.jobId, workers, now);

    const updated = await ctx.db.get(args.jobId);
    if (!updated) throw new Error("Work job not found.");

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
        const tx = await ctx.db.get(charge.transactionId);
        if (tx && tx.userId === args.userId) {
          await ctx.db.delete(charge.transactionId);
        }
      }
      await ctx.db.delete(charge._id);
    }

    const workers = await ctx.db
      .query("workWorkers")
      .withIndex("by_job", (q) => q.eq("jobId", args.jobId))
      .collect();

    for (const worker of workers) {
      await ctx.db.delete(worker._id);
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
        const workers = await ctx.db
          .query("workWorkers")
          .withIndex("by_job", (q) => q.eq("jobId", job._id))
          .collect();

        const charges = await ctx.db
          .query("workDayCharges")
          .withIndex("by_job", (q) => q.eq("jobId", job._id))
          .collect();

        const totalAmount = charges.reduce((sum, row) => sum + row.amount, 0);
        const dayKeys = new Set(charges.map((row) => row.dateKey));
        const dailyPayroll = workers.reduce((sum, worker) => sum + worker.dailyRate, 0);

        return {
          ...job,
          workers: workers
            .map((worker) => ({
              _id: worker._id,
              name: worker.name,
              dailyRate: worker.dailyRate,
            }))
            .sort((a, b) => a.name.localeCompare(b.name)),
          workerCount: workers.length,
          chargedDays: dayKeys.size,
          chargeCount: charges.length,
          totalAmount,
          dailyPayroll,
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

    const workers = await ctx.db
      .query("workWorkers")
      .withIndex("by_job", (q) => q.eq("jobId", job._id))
      .collect();

    const charges = await ctx.db
      .query("workDayCharges")
      .withIndex("by_job", (q) => q.eq("jobId", job._id))
      .collect();

    const chargesByDate = new Map<
      string,
      { dateKey: string; amount: number; workers: string[] }
    >();

    for (const charge of charges) {
      const worker = workers.find((row) => row._id === charge.workerId);
      const entry = chargesByDate.get(charge.dateKey) ?? {
        dateKey: charge.dateKey,
        amount: 0,
        workers: [] as string[],
      };
      entry.amount += charge.amount;
      if (worker) entry.workers.push(worker.name);
      chargesByDate.set(charge.dateKey, entry);
    }

    const dailyCharges = [...chargesByDate.values()].sort((a, b) =>
      a.dateKey < b.dateKey ? 1 : -1,
    );

    return {
      ...job,
      workers: workers
        .map((worker) => ({
          _id: worker._id,
          name: worker.name,
          dailyRate: worker.dailyRate,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      totalAmount: charges.reduce((sum, row) => sum + row.amount, 0),
      chargedDays: chargesByDate.size,
      chargeCount: charges.length,
      dailyCharges,
    };
  },
});

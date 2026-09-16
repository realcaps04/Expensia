import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";

async function assertMerchantOwner(
  ctx: { db: { get: (id: Id<"merchants">) => Promise<Doc<"merchants"> | null> } },
  userId: Id<"users">,
  merchantId: Id<"merchants">,
) {
  const merchant = await ctx.db.get(merchantId);
  if (!merchant || merchant.userId !== userId) {
    throw new Error("Name not found.");
  }
  return merchant;
}

function normalizeName(name: string) {
  return name.trim().replace(/\s+/g, " ");
}

function nameKey(name: string) {
  return normalizeName(name).toLowerCase();
}

export const create = mutation({
  args: {
    userId: v.id("users"),
    name: v.string(),
  },
  handler: async (ctx, args) => {
    const name = normalizeName(args.name);
    if (!name) throw new Error("Enter a name.");

    const user = await ctx.db.get(args.userId);
    if (!user) throw new Error("User not found.");

    const existing = await ctx.db
      .query("merchants")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .collect();

    const match = existing.find((row) => nameKey(row.name) === nameKey(name));
    if (match) {
      if (match.isArchived) {
        await ctx.db.patch(match._id, {
          name,
          isArchived: false,
          updatedAt: Date.now(),
        });
      }
      return match._id;
    }

    const now = Date.now();
    const merchantId = await ctx.db.insert("merchants", {
      userId: args.userId,
      name,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.patch(args.userId, { updatedAt: now, lastSeenAt: now });
    return merchantId;
  },
});

export const update = mutation({
  args: {
    userId: v.id("users"),
    merchantId: v.id("merchants"),
    name: v.optional(v.string()),
    isArchived: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await assertMerchantOwner(ctx, args.userId, args.merchantId);

    const now = Date.now();
    const patch: Partial<Doc<"merchants">> = { updatedAt: now };

    if (args.name !== undefined) {
      const name = normalizeName(args.name);
      if (!name) throw new Error("Enter a name.");

      const existing = await ctx.db
        .query("merchants")
        .withIndex("by_user", (q) => q.eq("userId", args.userId))
        .collect();

      const duplicate = existing.find(
        (row) => row._id !== args.merchantId && nameKey(row.name) === nameKey(name),
      );
      if (duplicate && !duplicate.isArchived) {
        throw new Error(`"${name}" is already saved.`);
      }

      patch.name = name;
    }

    if (args.isArchived !== undefined) {
      patch.isArchived = args.isArchived;
    }

    await ctx.db.patch(args.merchantId, patch);
    await ctx.db.patch(args.userId, { updatedAt: now, lastSeenAt: now });
    return args.merchantId;
  },
});

export const remove = mutation({
  args: {
    userId: v.id("users"),
    merchantId: v.id("merchants"),
  },
  handler: async (ctx, args) => {
    await assertMerchantOwner(ctx, args.userId, args.merchantId);
    await ctx.db.delete(args.merchantId);
    return args.merchantId;
  },
});

export const list = query({
  args: {
    userId: v.id("users"),
    includeArchived: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("merchants")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .collect();

    const includeArchived = args.includeArchived ?? false;
    const filtered = includeArchived ? rows : rows.filter((row) => !row.isArchived);

    return filtered.sort((a, b) => a.name.localeCompare(b.name));
  },
});

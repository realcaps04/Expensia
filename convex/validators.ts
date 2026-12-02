import { v } from "convex/values";

export const provider = v.union(v.literal("email"), v.literal("google"));

export const transactionType = v.union(v.literal("income"), v.literal("expense"));

export const category = v.union(
  v.literal("food"),
  v.literal("transport"),
  v.literal("shopping"),
  v.literal("bills"),
  v.literal("entertainment"),
  v.literal("health"),
  v.literal("work"),
  v.literal("salary"),
  v.literal("freelance"),
  v.literal("other"),
);

export const paymentMethod = v.union(
  v.literal("cash"),
  v.literal("upi"),
  v.literal("card"),
  v.literal("bank_transfer"),
  v.literal("other"),
);

export const creditType = v.union(
  v.literal("credit_card"),
  v.literal("personal_loan"),
  v.literal("line_of_credit"),
  v.literal("other"),
);

export const purchaseUnit = v.union(
  v.literal("kg"),
  v.literal("g"),
  v.literal("L"),
  v.literal("ml"),
  v.literal("m"),
  v.literal("pcs"),
  v.literal("dozen"),
  v.literal("packet"),
  v.literal("box"),
);

export const userSettings = v.object({
  currency: v.string(),
  theme: v.union(v.literal("light"), v.literal("dark"), v.literal("system")),
  notifications: v.boolean(),
  showBalance: v.optional(v.boolean()),
  showNotificationPreview: v.optional(v.boolean()),
  autoCategorize: v.optional(v.boolean()),
  language: v.optional(v.string()),
});

export const DEFAULT_SETTINGS = {
  currency: "INR",
  theme: "light" as const,
  notifications: true,
  showBalance: true,
  showNotificationPreview: true,
  autoCategorize: true,
  language: "en",
};

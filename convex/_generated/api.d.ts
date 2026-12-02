/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as credits from "../credits.js";
import type * as events from "../events.js";
import type * as finance from "../finance.js";
import type * as lib_helpers from "../lib/helpers.js";
import type * as merchants from "../merchants.js";
import type * as passwordReset from "../passwordReset.js";
import type * as purchases from "../purchases.js";
import type * as transactions from "../transactions.js";
import type * as users from "../users.js";
import type * as validators from "../validators.js";
import type * as work from "../work.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  credits: typeof credits;
  events: typeof events;
  finance: typeof finance;
  "lib/helpers": typeof lib_helpers;
  merchants: typeof merchants;
  passwordReset: typeof passwordReset;
  purchases: typeof purchases;
  transactions: typeof transactions;
  users: typeof users;
  validators: typeof validators;
  work: typeof work;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};

/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as analytics from "../analytics.js";
import type * as auth from "../auth.js";
import type * as avatars from "../avatars.js";
import type * as contact from "../contact.js";
import type * as crons from "../crons.js";
import type * as emails from "../emails.js";
import type * as enums from "../enums.js";
import type * as guests from "../guests.js";
import type * as helpers_attachUsers from "../helpers/attachUsers.js";
import type * as helpers_avatarUrl from "../helpers/avatarUrl.js";
import type * as helpers_canAccessRole from "../helpers/canAccessRole.js";
import type * as helpers_deleteUserData from "../helpers/deleteUserData.js";
import type * as helpers_phone from "../helpers/phone.js";
import type * as hosts from "../hosts.js";
import type * as http from "../http.js";
import type * as requests from "../requests.js";
import type * as seed from "../seed.js";
import type * as users from "../users.js";
import type * as validators_guest from "../validators/guest.js";
import type * as validators_host from "../validators/host.js";
import type * as validators_request from "../validators/request.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  analytics: typeof analytics;
  auth: typeof auth;
  avatars: typeof avatars;
  contact: typeof contact;
  crons: typeof crons;
  emails: typeof emails;
  enums: typeof enums;
  guests: typeof guests;
  "helpers/attachUsers": typeof helpers_attachUsers;
  "helpers/avatarUrl": typeof helpers_avatarUrl;
  "helpers/canAccessRole": typeof helpers_canAccessRole;
  "helpers/deleteUserData": typeof helpers_deleteUserData;
  "helpers/phone": typeof helpers_phone;
  hosts: typeof hosts;
  http: typeof http;
  requests: typeof requests;
  seed: typeof seed;
  users: typeof users;
  "validators/guest": typeof validators_guest;
  "validators/host": typeof validators_host;
  "validators/request": typeof validators_request;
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

export declare const components: {
  betterAuth: import("@convex-dev/better-auth/_generated/component.js").ComponentApi<"betterAuth">;
};

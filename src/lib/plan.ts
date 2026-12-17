import type { Profile } from "./types";

/**
 * Subscription entitlement structure. Paid plans stay OFF unless
 * ENABLE_PAID_PLANS=true and Stripe is configured. While disabled every
 * account is treated as the free plan and no payment is ever requested.
 */
export const FREE_PLAN = {
  maxActiveQuests: 12,
  maxPinned: 3,
  coachDraftsPerDay: 2,
};

export const PRO_PLAN = {
  maxActiveQuests: 50,
  maxPinned: 6,
  coachDraftsPerDay: 2,
};

export function paidPlansEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.ENABLE_PAID_PLANS === "true" && Boolean(env.STRIPE_SECRET_KEY) && Boolean(env.STRIPE_PRICE_PRO_MONTHLY);
}

export function hasPro(profile: Pick<Profile, "plan" | "proUntil">, now: Date): boolean {
  if (profile.plan !== "pro") return false;
  if (!profile.proUntil) return true;
  return Date.parse(profile.proUntil) > now.getTime();
}

/** Entitlements enforced server-side; when paid plans are off everyone gets the free tier. */
export function planLimits(profile: Pick<Profile, "plan" | "proUntil">, now: Date): typeof FREE_PLAN {
  return paidPlansEnabled() && hasPro(profile, now) ? PRO_PLAN : FREE_PLAN;
}

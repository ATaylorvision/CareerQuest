/**
 * What each plan includes, in one place. The server enforces these numbers and
 * the screens show them, so they are read from here by both. No imports, so the
 * server functions can load this file too.
 */

/** Free plan allowances per calendar month. Pro and its trial have no monthly limit. */
export const FREE_LIMITS = { tailoredResumes: 2, coverLetters: 1, wrenMessages: 10 };

export const PRICE = { monthly: 24, yearly: 180 };
export const TRIAL_DAYS = 7;

export type Cycle = "monthly" | "yearly";
/** The things a free account runs out of. */
export type Metered = keyof typeof FREE_LIMITS;
/** Why someone is being offered Pro: something they ran out of, something only Pro has, or they asked. */
export type UpgradeReason = Metered | "interview" | "browse";

export const isUpgradeReason = (r: unknown): r is UpgradeReason => typeof r === "string" && (Object.keys(FREE_LIMITS).includes(r) || r === "interview" || r === "browse");

const NOUN: Record<Metered, [string, string]> = {
  tailoredResumes: ["tailored resume", "tailored resumes"],
  coverLetters: ["cover letter", "cover letters"],
  wrenMessages: ["Wren message", "Wren messages"],
};

/** "1 cover letter", "2 tailored resumes" */
export const amount = (kind: Metered, n: number) => `${n} ${NOUN[kind][n === 1 ? 0 : 1]}`;

/** The sentence shown when an allowance is gone. The same words come back from the server. */
export function usedUp(kind: Metered) {
  const n = FREE_LIMITS[kind];
  return `You have used your ${n === 1 ? "" : `${n} `}free ${NOUN[kind][n === 1 ? 0 : 1]} for this month. Free allowances reset on the 1st, and Pro has no monthly limit.`;
}

/** Counters are kept by UTC month on the server, so the reset date is worked out the same way. */
export function resetLabel(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
}

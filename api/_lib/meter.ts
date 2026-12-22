import type { SupabaseClient } from "@supabase/supabase-js";
import { FREE_LIMITS, usedUp, type Metered } from "../../src/lib/plan.js";
import { HttpError, admin, type AuthedUser } from "./http.js";

/**
 * The monthly allowance for free accounts. It lives on the server because a
 * limit enforced only in the browser is not a limit.
 */
const COLUMN: Record<Metered, string> = { tailoredResumes: "tailored_resumes", coverLetters: "cover_letters", wrenMessages: "copilot_messages" };

export const monthKey = (now = new Date()) => `${now.toISOString().slice(0, 7)}-01`;

const TRIES = 12;

export interface Spent {
  used: number;
  /** null when there is no monthly limit. */
  limit: number | null;
  /** Gives the unit back, for when the work failed and the person got nothing for it. */
  refund: () => Promise<void>;
}

export async function onPro(userId: string, db: SupabaseClient = admin()): Promise<boolean> {
  const { data } = await db.from("profiles").select("plan_tier").eq("id", userId).maybeSingle();
  return data?.plan_tier === "pro" || data?.plan_tier === "trial";
}

/** Moves a counter from exactly `from` to `to`. False if another request changed it first. */
async function swap(db: SupabaseClient, userId: string, month: string, col: string, from: number, to: number): Promise<boolean> {
  const { data, error } = await db.from("usage_counters").update({ [col]: to }).eq("user_id", userId).eq("month", month).eq(col, from).select("month");
  if (error) throw new HttpError(500, "We could not check your plan just now. Please try again.");
  return (data?.length ?? 0) > 0;
}

async function current(db: SupabaseClient, userId: string, month: string, col: string): Promise<number | null> {
  const { data, error } = await db.from("usage_counters").select(col).eq("user_id", userId).eq("month", month).maybeSingle();
  if (error) throw new HttpError(500, "We could not check your plan just now. Please try again.");
  return data ? Number((data as unknown as Record<string, number>)[col] ?? 0) : null;
}

/**
 * Takes one unit, or refuses with a 402 that names what ran out. The write only
 * lands if the count is still what we read, so requests sent at the same moment
 * cannot both take the last one.
 */
export async function spend(user: Pick<AuthedUser, "id">, kind: Metered, db: SupabaseClient = admin()): Promise<Spent> {
  const col = COLUMN[kind];
  const month = monthKey();
  const limit = (await onPro(user.id, db)) ? null : FREE_LIMITS[kind];

  for (let i = 0; i < TRIES; i++) {
    const used = await current(db, user.id, month, col);
    if (limit !== null && (used ?? 0) >= limit) throw new HttpError(402, usedUp(kind), { upgrade: kind });
    let took: boolean;
    if (used === null) {
      const { error } = await db.from("usage_counters").insert({ user_id: user.id, month, [col]: 1 });
      // 23505: another request made the row first, so go round again and count on top of it.
      if (error && error.code !== "23505") throw new HttpError(500, "We could not check your plan just now. Please try again.");
      took = !error;
    } else {
      took = await swap(db, user.id, month, col, used, used + 1);
    }
    if (took) return { used: (used ?? 0) + 1, limit, refund: () => giveBack(db, user.id, month, col) };
  }
  throw new HttpError(429, "That is a lot at once. Please wait a moment and try again.");
}

async function giveBack(db: SupabaseClient, userId: string, month: string, col: string) {
  try {
    for (let i = 0; i < TRIES; i++) {
      const used = await current(db, userId, month, col);
      if (!used || (await swap(db, userId, month, col, used, used - 1))) return;
    }
  } catch (e) {
    console.error("[meter refund]", col, (e as Error).message);
  }
}

/** Runs some work against an allowance. If the work throws, the person is not charged for it. */
export async function metered<T>(user: Pick<AuthedUser, "id">, kind: Metered, work: (s: Spent) => Promise<T>, db: SupabaseClient = admin()): Promise<T> {
  const s = await spend(user, kind, db);
  try {
    return await work(s);
  } catch (e) {
    await s.refund();
    throw e;
  }
}

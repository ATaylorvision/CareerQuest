// Tests for the free plan's monthly limits. No network: the database is a small stand in.
// Run:  npm run test:plan
import assert from "node:assert/strict";
import { metered, monthKey, spend } from "../api/_lib/meter";
import { HttpError } from "../api/_lib/http";
import { FREE_LIMITS, PRICE, isUpgradeReason, usedUp, type Metered } from "../src/lib/plan";

let pass = 0;
let fail = 0;
const test = async (name: string, fn: () => Promise<void> | void) => {
  try {
    await fn();
    pass++;
    console.log(`  PASS  ${name}`);
  } catch (e) {
    fail++;
    console.log(`  FAIL  ${name}\n        ${(e as Error).message.split("\n")[0]}`);
  }
};

type Row = Record<string, unknown>;

/** Just enough of the database client: filters, one row reads, inserts with a unique key, and updates that report what they changed. */
function fakeDb(tier: string, rows: Row[] = []) {
  const pause = () => new Promise((r) => setTimeout(r, Math.random() * 3));
  const from = (table: string) => {
    const where: [string, unknown][] = [];
    let patch: Row | null = null;
    const hit = () => rows.filter((r) => where.every(([k, v]) => (r[k] ?? 0) === v));
    const q = {
      select: () => q,
      eq: (k: string, v: unknown) => (where.push([k, v]), q),
      update: (p: Row) => ((patch = p), q),
      maybeSingle: async () => {
        await pause();
        if (table === "profiles") return { data: { plan_tier: tier }, error: null };
        const r = hit()[0];
        return { data: r ? { ...r } : null, error: null };
      },
      insert: async (r: Row) => {
        await pause();
        if (rows.some((x) => x.user_id === r.user_id && x.month === r.month)) return { error: { code: "23505" } };
        rows.push({ ...r });
        return { error: null };
      },
      then: (ok: (v: unknown) => void) =>
        void pause().then(() => {
          const h = hit();
          h.forEach((r) => Object.assign(r, patch));
          ok({ data: h.map(() => ({})), error: null });
        }),
    };
    return q;
  };
  return { db: { from } as never, rows };
}

const user = { id: "u1" };
const code = async (p: Promise<unknown>) => p.then(() => 200, (e) => (e as HttpError).status);
const COL = { tailoredResumes: "tailored_resumes", coverLetters: "cover_letters", wrenMessages: "copilot_messages" };

async function main() {
  for (const kind of Object.keys(FREE_LIMITS) as Metered[]) {
    await test(`free: ${kind} works ${FREE_LIMITS[kind]} time(s), then is refused with the reason`, async () => {
      const { db } = fakeDb("free");
      for (let i = 0; i < FREE_LIMITS[kind]; i++) assert.equal(await code(spend(user, kind, db)), 200);
      const err = await spend(user, kind, db).catch((e) => e as HttpError);
      assert.ok(err instanceof HttpError);
      assert.equal(err.status, 402);
      assert.deepEqual(err.extra, { upgrade: kind });
    });
    await test(`free: ten ${kind} requests at the same moment cannot pass the limit`, async () => {
      const { db, rows } = fakeDb("free");
      const got = await Promise.all(Array.from({ length: 10 }, () => code(spend(user, kind, db))));
      assert.equal(got.filter((c) => c === 200).length, FREE_LIMITS[kind]);
      assert.equal(rows[0][COL[kind]], FREE_LIMITS[kind]);
    });
  }
  for (const tier of ["pro", "trial"])
    await test(`${tier}: no monthly limit, and use is still counted`, async () => {
      const { db, rows } = fakeDb(tier);
      for (let i = 0; i < 25; i++) assert.equal((await spend(user, "coverLetters", db)).limit, null);
      assert.equal(rows[0].cover_letters, 25);
    });
  await test("work that fails is not charged for", async () => {
    const { db, rows } = fakeDb("free");
    assert.equal(await code(metered(user, "coverLetters", async () => { throw new HttpError(502, "AI is down"); }, db)), 502);
    assert.equal(rows[0].cover_letters, 0);
    assert.equal(await code(metered(user, "coverLetters", async () => "a letter", db)), 200);
    assert.equal(await code(metered(user, "coverLetters", async () => "another", db)), 402);
  });
  await test("one allowance does not use up another", async () => {
    const { db } = fakeDb("free");
    await spend(user, "coverLetters", db);
    assert.equal(await code(spend(user, "tailoredResumes", db)), 200);
  });
  await test("last month's use does not count against this month", async () => {
    const { db } = fakeDb("free", [{ user_id: "u1", month: "2020-01-01", cover_letters: 9 }]);
    assert.equal(await code(spend(user, "coverLetters", db)), 200);
  });
  await test("months are kept by UTC date", () => assert.equal(monthKey(new Date("2026-12-31T23:30:00Z")), "2026-12-01"));
  await test("only known reasons open the upgrade steps", () => {
    assert.ok(isUpgradeReason("coverLetters") && isUpgradeReason("interview"));
    assert.ok(!isUpgradeReason("toString") && !isUpgradeReason(undefined));
  });
  await test("the yearly price is $15 a month, as the pricing page says", () => assert.equal(PRICE.yearly / 12, 15));
  await test("the used up message reads properly for one and for many", () => {
    assert.match(usedUp("coverLetters"), /your free cover letter for/);
    assert.match(usedUp("wrenMessages"), /your 10 free Wren messages for/);
  });
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
void main();

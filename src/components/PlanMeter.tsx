import { Lock, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FREE_LIMITS, resetLabel, usedUp, type Metered, type UpgradeReason } from "@/lib/plan";
import { freeLeft, isPro, usedOf } from "@/lib/selectors";
import { askUpgrade } from "@/lib/upgrade";
import { cn } from "@/lib/utils";
import { useStore } from "@/store/AppStore";

const LABEL: Record<Metered, string> = { tailoredResumes: "Tailored resumes", coverLetters: "Cover letters", wrenMessages: "Wren messages" };

/** How much of one free allowance is left. Shown beside the thing that spends it. Pro sees nothing. */
export function PlanMeter({ kind, className }: { kind: Metered; className?: string }) {
  const { state } = useStore();
  if (isPro(state)) return null;
  const left = freeLeft(state, kind);
  return (
    <button
      type="button"
      onClick={() => askUpgrade(kind)}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors hover:border-primary/50",
        left === 0 ? "border-danger-border bg-danger-soft text-danger" : left === 1 ? "border-warning-border bg-warning-soft text-warning" : "bg-muted text-muted-foreground",
        className,
      )}
    >
      <span className="num">{left}</span> of <span className="num">{FREE_LIMITS[kind]}</span> free left
    </button>
  );
}

/** Takes the place of a tool once its free allowance is gone. */
export function LimitCard({ kind, className }: { kind: Metered; className?: string }) {
  return (
    <div className={cn("rounded-xl border border-primary/30 bg-primary-soft/50 p-4 text-sm", className)}>
      <p className="flex items-start gap-2">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
        <span>{usedUp(kind)}</span>
      </p>
      <Button size="sm" className="mt-3 w-full" onClick={() => askUpgrade(kind)}>
        <Sparkles /> See what Pro adds
      </Button>
    </div>
  );
}

/** The three allowances as bars. */
export function PlanBars() {
  const { state } = useStore();
  return (
    <ul className="space-y-2.5">
      {(Object.keys(FREE_LIMITS) as Metered[]).map((k) => {
        const used = Math.min(usedOf(state, k), FREE_LIMITS[k]);
        return (
          <li key={k}>
            <div className="mb-1 flex justify-between gap-2 text-xs">
              <span className="text-muted-foreground">{LABEL[k]}</span>
              <span className="num font-medium">
                {used} of {FREE_LIMITS[k]}
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
              <div className={cn("h-full rounded-full", used >= FREE_LIMITS[k] ? "bg-danger" : "bg-primary")} style={{ width: `${(used / FREE_LIMITS[k]) * 100}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Sits at the bottom of the menu for free accounts, so the limits are never a surprise. */
export function FreePlanCard({ onOpen }: { onOpen?: () => void }) {
  const { state } = useStore();
  if (isPro(state)) return null;
  const out = (Object.keys(FREE_LIMITS) as Metered[]).find((k) => freeLeft(state, k) === 0);
  const reason: UpgradeReason = out ?? "browse";
  return (
    <div className="rounded-xl border bg-card p-3">
      <div className="mb-2.5 text-xs font-semibold">Your free plan this month</div>
      <PlanBars />
      <p className="mt-2.5 text-[11px] text-muted-foreground">Resets {resetLabel()}.</p>
      <Button
        size="sm"
        className="mt-2.5 w-full"
        onClick={() => {
          onOpen?.();
          askUpgrade(reason);
        }}
      >
        <Sparkles /> Try Pro free
      </Button>
    </div>
  );
}

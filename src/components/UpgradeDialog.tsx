import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, ShieldCheck } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PlanBars } from "@/components/PlanMeter";
import { SignupGate } from "@/components/SignupGate";
import { useStartPro } from "@/hooks/useStartPro";
import { daysFromNow, fmtLongDate } from "@/lib/date";
import { FREE_LIMITS, PRICE, TRIAL_DAYS, amount, isUpgradeReason, resetLabel, type Cycle, type Metered, type UpgradeReason } from "@/lib/plan";
import { freeLeft, isPro } from "@/lib/selectors";
import { UPGRADE_EVENT } from "@/lib/upgrade";
import { cn } from "@/lib/utils";
import { useLive } from "@/live/LiveProvider";
import { useStore } from "@/store/AppStore";

export const WANTS_PRO_KEY = "cq-wants-pro";

const PITCH: Record<UpgradeReason, { title: string; body: string }> = {
  tailoredResumes: { title: "Tailor a resume for every job", body: "Each posting asks for something a little different. With Pro you can fit your resume to every one you apply to." },
  coverLetters: { title: "Send a letter with every application", body: "With Pro you can write one for each job, and rewrite it in a different tone until it sounds like you." },
  wrenMessages: { title: "Keep working with Wren", body: "With Pro you can keep asking questions and keep having Wren edit your resume, line by line." },
  interview: { title: "Get feedback on your practice answers", body: "Pro reads your answer against your own resume, tells you what worked and what to change, and shows you a tighter version." },
  browse: { title: "Do more with Pro", body: "Everything on the free plan, without the monthly limits." },
};

const INCLUDED: { reason: UpgradeReason; text: string }[] = [
  { reason: "tailoredResumes", text: "Unlimited tailored resumes" },
  { reason: "coverLetters", text: "Unlimited cover letters, in any tone" },
  { reason: "wrenMessages", text: "Unlimited Wren, for chat and resume edits" },
  { reason: "interview", text: "Feedback on your interview practice answers" },
];

/**
 * The upgrade, in two steps: what you get and which plan, then exactly what you
 * will pay and when. Payment itself happens on Stripe's page. It opens when a
 * free allowance runs out, or when someone asks.
 */
export function UpgradeDialog() {
  const { state, update } = useStore();
  const { user } = useLive();
  const startPro = useStartPro();
  const [reason, setReason] = useState<UpgradeReason | null>(null);
  const [step, setStep] = useState<1 | 2>(1);
  const [cycle, setCycle] = useState<Cycle>("monthly");
  const [account, setAccount] = useState(false);
  const pro = isPro(state);
  const guest = !!user?.is_anonymous;

  useEffect(() => {
    const open = (e: Event) => {
      const r = (e as CustomEvent).detail;
      setStep(1);
      setReason(isUpgradeReason(r) ? r : "browse");
    };
    window.addEventListener(UPGRADE_EVENT, open);
    return () => window.removeEventListener(UPGRADE_EVENT, open);
  }, []);

  // Someone who picked Pro before signing up gets taken to it once setup is done.
  useEffect(() => {
    if (state.mode !== "live" || !state.authed || !state.onboarded || guest || !user) return;
    try {
      if (localStorage.getItem(WANTS_PRO_KEY) !== "1") return;
      localStorage.removeItem(WANTS_PRO_KEY);
    } catch {
      return;
    }
    if (!pro) {
      setStep(1);
      setReason("browse");
    }
  }, [state.mode, state.authed, state.onboarded, guest, user, pro]);

  const why = reason ?? "browse";
  const kind = why in FREE_LIMITS ? (why as Metered) : null;
  const left = kind ? freeLeft(state, kind) : null;
  const price = PRICE[cycle];
  const chargeDay = fmtLongDate(daysFromNow(TRIAL_DAYS));
  const perks = [...INCLUDED].sort((a, b) => Number(b.reason === why) - Number(a.reason === why));

  const go = () => {
    if (guest) {
      setReason(null);
      setAccount(true);
      return;
    }
    setReason(null);
    startPro(cycle);
  };

  return (
    <>
      <Dialog open={!!reason && !pro} onOpenChange={(o) => !o && setReason(null)}>
        <DialogContent className="max-h-[92vh] max-w-md overflow-y-auto">
          <DialogHeader>
            <p className="text-xs font-medium text-muted-foreground">Step {step} of 2</p>
            <DialogTitle className="font-display text-2xl">{step === 1 ? PITCH[why].title : "Check it before you start"}</DialogTitle>
            <DialogDescription>
              {step === 1 ? (
                <>
                  {left === 0 && kind && <>You have used your {amount(kind, FREE_LIMITS[kind])} for this month. </>}
                  {left !== null && left > 0 && kind && <>You have {amount(kind, left)} left this month. </>}
                  {PITCH[why].body}
                </>
              ) : (
                "This is everything you will be charged, and when."
              )}
            </DialogDescription>
          </DialogHeader>

          {step === 1 ? (
            <div className="space-y-4">
              <ul className="space-y-2 text-sm">
                {perks.map((p) => (
                  <li key={p.reason} className={cn("flex gap-2.5", p.reason === why && "font-semibold")}>
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden /> {p.text}
                  </li>
                ))}
              </ul>

              <div role="radiogroup" aria-label="Choose how to pay" className="grid grid-cols-2 gap-2.5">
                {(["monthly", "yearly"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={cycle === c}
                    onClick={() => setCycle(c)}
                    className={cn("rounded-xl border p-3 text-left transition-colors", cycle === c ? "border-primary bg-primary-soft/60 ring-1 ring-primary" : "hover:border-primary/40")}
                  >
                    <span className="block text-sm font-semibold">{c === "monthly" ? "Monthly" : "Yearly"}</span>
                    <span className="num mt-0.5 block font-display text-xl font-semibold">${c === "monthly" ? PRICE.monthly : PRICE.yearly / 12}</span>
                    <span className="block text-xs text-muted-foreground">{c === "monthly" ? "a month" : `a month, billed $${PRICE.yearly} a year`}</span>
                  </button>
                ))}
              </div>

              <Button size="lg" className="w-full" onClick={() => setStep(2)}>
                Continue <ArrowRight />
              </Button>
              <Button variant="ghost" className="w-full" onClick={() => setReason(null)}>
                Stay on the free plan
              </Button>
              <details className="rounded-lg border p-3 text-sm">
                <summary className="cursor-pointer text-xs font-medium text-muted-foreground">What I have used this month</summary>
                <div className="mt-3">
                  <PlanBars />
                  <p className="mt-2.5 text-xs text-muted-foreground">Free allowances reset on {resetLabel()}.</p>
                </div>
              </details>
            </div>
          ) : (
            <div className="space-y-4">
              <dl className="divide-y rounded-xl border px-4 text-sm">
                <div className="flex justify-between gap-4 py-3">
                  <dt>Today</dt>
                  <dd className="num font-semibold">$0</dd>
                </div>
                <div className="flex justify-between gap-4 py-3">
                  <dt>On {chargeDay}</dt>
                  <dd className="num font-semibold">${price}</dd>
                </div>
                <div className="flex justify-between gap-4 py-3">
                  <dt>After that</dt>
                  <dd className="num font-semibold">
                    ${price} every {cycle === "monthly" ? "month" : "year"}
                  </dd>
                </div>
              </dl>
              <p className="text-sm text-muted-foreground">Cancel before {chargeDay} in Account and billing and you pay nothing. Your resumes, letters and tracker stay either way.</p>
              <Button size="lg" className="w-full" onClick={go}>
                {guest ? "Create my account first" : `Start my ${TRIAL_DAYS} day free trial`} <ArrowRight />
              </Button>
              <Button variant="ghost" className="w-full" onClick={() => setStep(1)}>
                <ArrowLeft /> Back
              </Button>
              <p className="flex items-start gap-2 text-xs text-muted-foreground">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                {state.mode === "live" ? "You enter your card on Stripe's secure page. We never see it." : "This is the sample account, so nothing is charged."}
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* A guest has no email or password yet, so their plan would have nowhere to live. */}
      {account && <SignupGate
        purpose="upgrade"
        open={account}
        onOpenChange={setAccount}
        onCreated={async () => {
          update((s) => void (s.onboarded = true));
          return false;
        }}
        onContinue={(email) => startPro(cycle, email)}
      />}
    </>
  );
}

import { toast } from "sonner";
import { daysFromNow, fmtLongDate } from "@/lib/date";
import { TRIAL_DAYS, type Cycle } from "@/lib/plan";
import { openCheckout } from "@/live/billing";
import { useLive } from "@/live/LiveProvider";
import { useStore } from "@/store/AppStore";

/** Starts Pro. Real accounts go to Stripe's payment page; the sample account just switches over. */
export function useStartPro() {
  const { state, update } = useStore();
  const { user } = useLive();
  return (cycle: Cycle, email?: string) => {
    if (state.mode === "live") {
      if (user) openCheckout({ id: user.id, email: email ?? user.email }, cycle);
      return;
    }
    const ends = daysFromNow(TRIAL_DAYS);
    update((s) => {
      s.billing = { ...s.billing, tier: "trial", cycle, trialStartedAt: new Date().toISOString(), trialEndsAt: ends, renewsAt: ends, cancelledAt: null };
    });
    toast.success(`Your ${TRIAL_DAYS} day Pro trial has started`, { description: `It ends on ${fmtLongDate(ends)}. No charge before then.` });
  };
}

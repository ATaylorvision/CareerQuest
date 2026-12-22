import { toast } from "sonner";
import type { Cycle } from "@/lib/plan";
import { api } from "./api";

/** Stripe's own payment pages. The address is public; what turns something on is Stripe telling our server the payment cleared. */
const LINKS = {
  monthly: "https://buy.stripe.com/test_7sYcMY0198zg9bW1eF38402",
  yearly: "https://buy.stripe.com/test_8x23cocNV16OgEo2iJ38403",
} as const;

/** Sends the person to Stripe to pay. Their account id rides along so we know who paid. */
export function openCheckout(user: { id: string; email?: string | null }, cycle: Cycle) {
  const url = new URL(LINKS[cycle]);
  url.searchParams.set("client_reference_id", user.id);
  if (user.email) url.searchParams.set("prefilled_email", user.email);
  window.location.assign(url.toString());
}

/** Stripe's page for cards, invoices and cancelling. */
export async function openPortal() {
  try {
    const { url } = await api<{ url: string }>("stripe", {});
    window.location.assign(url);
  } catch (e) {
    toast.error("We could not open your billing page", { description: e instanceof Error ? e.message : "Please try again." });
  }
}

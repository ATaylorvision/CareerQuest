import type { UpgradeReason } from "@/lib/plan";

export const UPGRADE_EVENT = "cq:upgrade";

/** Opens the upgrade steps from anywhere. The reason decides what they talk about. */
export function askUpgrade(reason: UpgradeReason) {
  window.dispatchEvent(new CustomEvent<UpgradeReason>(UPGRADE_EVENT, { detail: reason }));
}

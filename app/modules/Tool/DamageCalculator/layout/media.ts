import { useSyncExternalStore } from "react";
import { PHONE } from "~/components/ui/media";

export const TWO_COLUMNS_QUERY = "((width >= 881px) and (height >= 501px)) or (width >= 1101px)";
export const TWO_COLUMNS = `@media ${TWO_COLUMNS_QUERY}`;
export const TIGHT_COLUMNS = "@media (width >= 881px) and (width < 1101px) and (height >= 501px)";
export const DOCK_HEIGHT = 80;

/** 先分出手机，剩下不够摆电脑两栏的窗口用页签和右栏。 */
const phoneQuery = PHONE.slice("@media ".length);
const tabletQuery = "(width >= 768px) and ((width < 881px) or ((width < 1101px) and (height < 501px)))";
export const NARROW_RAIL = "@media (width >= 768px) and (width < 1101px)";
export const TABLET = `@media ${tabletQuery}`;
export const COMPACT = `${PHONE}, ${tabletQuery}`;

export function calculatorMode(matches: (query: string) => boolean) {
  if (matches(phoneQuery)) return "phone";
  return matches(TWO_COLUMNS_QUERY) ? "desktop" : "tablet";
}

function subscribe(onChange: () => void) {
  const media = [phoneQuery, TWO_COLUMNS_QUERY].map((q) => window.matchMedia(q));
  media.forEach((m) => m.addEventListener("change", onChange));
  return () => media.forEach((m) => m.removeEventListener("change", onChange));
}
const snapshot = () => calculatorMode((q) => window.matchMedia(q).matches);
function useMode() {
  return useSyncExternalStore(subscribe, snapshot, () => "desktop" as const);
}
export const usePhone = () => useMode() === "phone";
export const useCompact = () => useMode() !== "desktop";

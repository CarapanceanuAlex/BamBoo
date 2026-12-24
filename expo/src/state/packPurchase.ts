import { useEffect, useRef } from "react";

import { useCurrencyBurst } from "../components/CurrencyBurst";
import { usePayments } from "./payments";

// The Shop's view of coin pack payments: coins rise up the screen when one is credited while it is open.
export function usePackPurchase() {
  const { pack, start, check, clearError } = usePayments();
  const burst = useCurrencyBurst();
  const seen = useRef(pack.credits);
  useEffect(() => {
    if (pack.credits === seen.current) return;
    seen.current = pack.credits;
    burst("coin");
  }, [pack.credits, burst]);
  return { ...pack, start, check, clearError };
}

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";

import type { SwipeDirection } from "../types";

type PendingSwipe = { pandaId: string; direction: SwipeDirection };

type SwipeRequestValue = {
  pendingSwipe: PendingSwipe | null;
  // The profile page asks Discover to swipe the card once it is back on screen.
  requestSwipe: (pandaId: string, direction: SwipeDirection) => void;
  clearPendingSwipe: () => void;
};

const SwipeRequestContext = createContext<SwipeRequestValue | null>(null);

export function SwipeRequestProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [pendingSwipe, setPendingSwipe] = useState<PendingSwipe | null>(null);
  const requestSwipe = useCallback(
    (pandaId: string, direction: SwipeDirection) =>
      setPendingSwipe({ pandaId, direction }),
    [],
  );
  const clearPendingSwipe = useCallback(() => setPendingSwipe(null), []);
  const value = useMemo(
    () => ({ pendingSwipe, requestSwipe, clearPendingSwipe }),
    [pendingSwipe, requestSwipe, clearPendingSwipe],
  );
  return <SwipeRequestContext value={value}>{children}</SwipeRequestContext>;
}

export function useSwipeRequest(): SwipeRequestValue {
  const value = useContext(SwipeRequestContext);
  if (!value)
    throw new Error("useSwipeRequest must be used inside SwipeRequestProvider");
  return value;
}

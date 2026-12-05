import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "react-native-reanimated";

import { countUpValue } from "./bambooFlight";

const STEPS = 12;
const STEP_MS = 45;

// The number shown for `value`: steps from the old one to the new one when it changes (no animation on first render,
// while the value is still loading or the load that makes it `ready`, or under reduced motion). Used for coins.
export function useCountUp(value: number, ready = true): number {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(value);
  const current = useRef(value);
  const wasReady = useRef(ready);

  useEffect(() => {
    const from = current.current;
    const loaded = !wasReady.current;
    wasReady.current = ready;
    if (!ready || loaded || reduced || from === value) {
      current.current = value;
      setShown(value);
      return;
    }
    let step = 0;
    const timer = setInterval(() => {
      step += 1;
      const next = countUpValue(from, value, step, STEPS);
      current.current = next;
      setShown(next);
      if (step >= STEPS) clearInterval(timer);
    }, STEP_MS);
    return () => clearInterval(timer);
  }, [value, ready, reduced]);

  return shown;
}

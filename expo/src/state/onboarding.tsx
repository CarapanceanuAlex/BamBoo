import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { loadOnboardingSeen, saveOnboardingSeen } from "../storage/preferences";

type OnboardingValue = {
  // null until the saved flag is read; the landing waits for it before routing.
  seen: boolean | null;
  markSeen: () => void;
};

const OnboardingContext = createContext<OnboardingValue | null>(null);

// Intro slides show once per device.
export function OnboardingProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [seen, setSeen] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    loadOnboardingSeen().then((value) => {
      if (active) setSeen(value);
    });
    return () => {
      active = false;
    };
  }, []);

  const markSeen = useCallback(() => {
    setSeen(true);
    void saveOnboardingSeen();
  }, []);

  const value = useMemo(() => ({ seen, markSeen }), [seen, markSeen]);
  return <OnboardingContext value={value}>{children}</OnboardingContext>;
}

export function useOnboarding(): OnboardingValue {
  const value = useContext(OnboardingContext);
  if (!value) {
    throw new Error("useOnboarding must be used inside OnboardingProvider");
  }
  return value;
}

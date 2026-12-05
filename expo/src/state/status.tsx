import { createContext, useContext, useMemo, useState } from "react";

import { useSession } from "./session";

export const STATUS_MAX_LENGTH = 60;

type MyStatus = { text: string; updatedAt: string };

type StatusValue = {
  myStatus: MyStatus | null;
  // Trims and caps the text; empty or whitespace-only clears the note.
  setMyStatus: (text: string) => void;
};

const StatusContext = createContext<StatusValue | null>(null);

// Local stand-in for the backend: the note lives in memory and resets on reload.
export function StatusProvider({ children }: { children: React.ReactNode }) {
  const { user } = useSession();
  // The key remounts the store, so one user's note never shows for the next.
  return <StatusStore key={user?.id ?? "signed-out"}>{children}</StatusStore>;
}

function StatusStore({ children }: { children: React.ReactNode }) {
  const [myStatus, setStatus] = useState<MyStatus | null>(null);

  const value = useMemo(
    () => ({
      myStatus,
      setMyStatus: (text: string) => {
        const clean = text.trim().slice(0, STATUS_MAX_LENGTH);
        setStatus(
          clean ? { text: clean, updatedAt: new Date().toISOString() } : null,
        );
      },
    }),
    [myStatus],
  );

  return <StatusContext value={value}>{children}</StatusContext>;
}

export function useMyStatus(): StatusValue {
  const value = useContext(StatusContext);
  if (!value) throw new Error("useMyStatus must be used inside StatusProvider");
  return value;
}

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import * as api from "../api";
import type { MyStatus } from "../api";
import { useSession } from "./session";

export { STATUS_MAX_LENGTH } from "../api";

type StatusValue = {
  myStatus: MyStatus | null;
  // Trims the text; empty or whitespace-only clears the note. Rejects with an ApiError when the save fails.
  setMyStatus: (text: string) => Promise<void>;
};

const StatusContext = createContext<StatusValue | null>(null);

// The user's Notes status, loaded from the api layer and saved through it.
export function StatusProvider({ children }: { children: React.ReactNode }) {
  const { user, getApiAccessToken } = useSession();
  // The key remounts the store, so one user's note never shows for the next.
  return (
    <StatusStore
      key={user?.id ?? "signed-out"}
      userId={user?.id}
      getApiAccessToken={getApiAccessToken}
    >
      {children}
    </StatusStore>
  );
}

function StatusStore({
  userId,
  getApiAccessToken,
  children,
}: {
  userId: string | undefined;
  getApiAccessToken: () => Promise<string | undefined>;
  children: React.ReactNode;
}) {
  const [myStatus, setStatus] = useState<MyStatus | null>(null);
  // Set once the user saves, so a slow first load can't overwrite a newer note.
  const saved = useRef(false);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    getApiAccessToken()
      .then(api.getMyStatus)
      .then((status) => {
        if (!cancelled && !saved.current) setStatus(status);
      })
      // shortcut: a failed load shows no note until the next launch, add a retry if notes start to matter more.
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userId, getApiAccessToken]);

  const setMyStatus = useCallback(
    async (text: string) => {
      const next = await api.setMyStatus(text, await getApiAccessToken());
      saved.current = true;
      setStatus(next);
    },
    [getApiAccessToken],
  );

  const value = useMemo(
    () => ({ myStatus, setMyStatus }),
    [myStatus, setMyStatus],
  );

  return <StatusContext value={value}>{children}</StatusContext>;
}

export function useMyStatus(): StatusValue {
  const value = useContext(StatusContext);
  if (!value) throw new Error("useMyStatus must be used inside StatusProvider");
  return value;
}

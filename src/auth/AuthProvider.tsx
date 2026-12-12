import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { countQueuedWrites, OFFLINE_QUEUE_CHANGE, syncQueuedWrites } from "../lib/offlineQueue";

interface AuthContextValue {
  session: Session | null;
  loading: boolean;
  error: string | null;
  offlineQueueCount: number;
  offlineSyncError: string;
  retryOfflineSync: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [offlineQueueCount, setOfflineQueueCount] = useState(0);
  const [offlineSyncError, setOfflineSyncError] = useState("");
  const syncOfflineRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) {
        setSession(nextSession);
        setError(null);
        setLoading(false);
      }
    });

    supabase.auth.getSession()
      .then(({ data, error: sessionError }) => {
        if (!active) return;
        if (sessionError) setError(sessionError.message);
        else setSession(data.session);
        setLoading(false);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : "Unable to load your session.");
        setLoading(false);
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const userId = session?.user.id;
    if (!userId || !supabase) {
      setOfflineQueueCount(0);
      setOfflineSyncError("");
      syncOfflineRef.current = () => undefined;
      return;
    }

    let active = true;
    let syncing = false;
    const client = supabase;
    const refreshCount = async () => {
      try {
        const count = await countQueuedWrites(userId);
        if (active) setOfflineQueueCount(count);
      } catch (cause) {
        if (active) {
          setOfflineSyncError(cause instanceof Error
            ? `Local offline queue is unavailable: ${cause.message}`
            : "Local offline queue is unavailable.");
        }
      }
    };
    const sync = async () => {
      if (!active || syncing || !navigator.onLine) {
        await refreshCount();
        return;
      }
      syncing = true;
      try {
        const result = await syncQueuedWrites(client, userId);
        if (!active) return;
        setOfflineSyncError(result.errors[0] ?? "");
        setOfflineQueueCount(result.pending);
      } catch (cause) {
        if (active) {
          setOfflineSyncError(cause instanceof Error
            ? `Offline progress could not sync: ${cause.message}`
            : "Offline progress could not sync.");
        }
      } finally {
        syncing = false;
      }
    };
    const handleOnline = () => { void sync(); };
    const handleQueueChange = () => {
      void refreshCount();
      if (navigator.onLine) void sync();
    };

    syncOfflineRef.current = () => { void sync(); };
    window.addEventListener("online", handleOnline);
    window.addEventListener(OFFLINE_QUEUE_CHANGE, handleQueueChange);
    if (navigator.onLine) void sync();
    else void refreshCount();

    return () => {
      active = false;
      syncOfflineRef.current = () => undefined;
      window.removeEventListener("online", handleOnline);
      window.removeEventListener(OFFLINE_QUEUE_CHANGE, handleQueueChange);
    };
  }, [session?.user.id]);

  function retryOfflineSync() {
    syncOfflineRef.current();
  }

  return (
    <AuthContext.Provider value={{
      session,
      loading,
      error,
      offlineQueueCount,
      offlineSyncError,
      retryOfflineSync,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider.");
  return context;
}

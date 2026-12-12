import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "../auth/AuthProvider";

export type Appearance = "light" | "dark" | "system";

interface AppearanceContextValue {
  appearance: Appearance;
  setAppearance: (value: Appearance) => void;
  error: string;
}

const AppearanceContext = createContext<AppearanceContextValue | undefined>(undefined);

function isAppearance(value: string | null): value is Appearance {
  return value === "light" || value === "dark" || value === "system";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const storageKey = `lumo-appearance:${session?.user.id ?? "guest"}`;
  const [appearance, setAppearanceState] = useState<Appearance>("system");
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      setAppearanceState(isAppearance(saved) ? saved : "system");
      setError("");
    } catch (cause) {
      setAppearanceState("system");
      setError(cause instanceof Error ? cause.message : "Appearance preference could not be loaded.");
    } finally {
      setLoadedKey(storageKey);
    }
  }, [storageKey]);

  useEffect(() => {
    if (loadedKey !== storageKey) return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const applyTheme = () => {
      const isDark = appearance === "dark" || (appearance === "system" && media.matches);
      document.documentElement.dataset.theme = isDark ? "dark" : "light";
    };
    applyTheme();
    if (appearance !== "system") return;
    media.addEventListener("change", applyTheme);
    return () => media.removeEventListener("change", applyTheme);
  }, [appearance, loadedKey, storageKey]);

  function setAppearance(value: Appearance) {
    setAppearanceState(value);
    try {
      window.localStorage.setItem(storageKey, value);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Appearance preference could not be saved.");
    }
  }

  const contextValue = useMemo(
    () => ({ appearance, setAppearance, error }),
    [appearance, error, storageKey],
  );
  return <AppearanceContext.Provider value={contextValue}>{children}</AppearanceContext.Provider>;
}

export function useAppearance() {
  const context = useContext(AppearanceContext);
  if (!context) throw new Error("useAppearance must be used within ThemeProvider.");
  return context;
}

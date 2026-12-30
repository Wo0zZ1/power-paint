"use client";

import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useSyncExternalStore,
  type PropsWithChildren,
} from "react";

import { useLocalStorage } from "@/shared/lib/hooks/useLocalStorage";

import type { Theme } from "./config";
import { DEFAULT_THEME, THEME_PREFERENCE_STORAGE_KEY } from "./config";
import { getSystemTheme } from "./getSystemTheme";

type ResolvedTheme = Exclude<Theme, "system">;

interface ThemeState {
  themePreference: Theme;
  resolvedTheme: ResolvedTheme;
  setThemePreference: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeState | null>(null);
const getServerTheme = (): ResolvedTheme => "light";
const subscribeToHydration = () => () => {};
const getHydrated = () => true;
const getServerHydrated = () => false;
const subscribeToSystemTheme = (listener: () => void) => {
  const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
  mediaQuery.addEventListener("change", listener);
  return () => mediaQuery.removeEventListener("change", listener);
};

const useThemeState = (): ThemeState => {
  const [storedPreference, setThemePreference] = useLocalStorage<Theme>(
    THEME_PREFERENCE_STORAGE_KEY,
    DEFAULT_THEME,
  );
  const isHydrated = useSyncExternalStore(
    subscribeToHydration,
    getHydrated,
    getServerHydrated,
  );
  const systemTheme = useSyncExternalStore(
    subscribeToSystemTheme,
    getSystemTheme,
    getServerTheme,
  );
  const themePreference = isHydrated ? storedPreference : DEFAULT_THEME;
  const resolvedTheme = isHydrated
    ? themePreference === "system"
      ? systemTheme
      : themePreference
    : getServerTheme();

  useLayoutEffect(() => {
    const root = window.document.documentElement;
    if (!root.classList.contains(resolvedTheme)) {
      root.classList.remove("light", "dark");
      root.classList.add(resolvedTheme);
    }
  }, [resolvedTheme]);

  return useMemo(
    () => ({ themePreference, resolvedTheme, setThemePreference }),
    [themePreference, resolvedTheme, setThemePreference],
  );
};

export const ThemeProvider = ({ children }: PropsWithChildren) => {
  const value = useThemeState();
  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error("useTheme must be used within ThemeProvider");
  return theme;
};

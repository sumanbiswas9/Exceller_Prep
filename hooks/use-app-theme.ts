"use client";

import { useCallback } from "react";
import { useTheme } from "next-themes";

export type AppThemeMode = "light" | "dark" | "system";

const THEME_ORDER: AppThemeMode[] = ["light", "dark", "system"];

/**
 * Unified 3-way theme hook (`light` -> `dark` -> `system`) backed by next-themes.
 */
export function useAppTheme() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const mode: AppThemeMode =
    theme === "light" || theme === "dark" || theme === "system" ? theme : "system";

  const cycleTheme = useCallback(() => {
    const idx = THEME_ORDER.indexOf(mode);
    const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length]!;
    setTheme(next);
  }, [mode, setTheme]);

  return {
    mode,
    resolvedTheme,
    setTheme,
    cycleTheme,
    label: mode === "system" ? "System" : mode === "dark" ? "Dark" : "Light",
  };
}

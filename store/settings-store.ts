"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { MAX_LISTENING_REPLAYS_DEFAULT, type SectionId } from "@/lib/constants";

export type ColorPaletteMode = "standard" | "colorblind-safe";

interface SettingsState {
  audioCuesEnabled: boolean;
  colorPalette: ColorPaletteMode;
  listeningMaxReplays: number;
  strictExamMode: boolean;
  skipInstructions: Partial<Record<SectionId, boolean>>;

  setAudioCuesEnabled: (enabled: boolean) => void;
  setColorPalette: (mode: ColorPaletteMode) => void;
  setListeningMaxReplays: (count: number) => void;
  setStrictExamMode: (enabled: boolean) => void;
  setSkipInstructions: (sectionId: SectionId, skip: boolean) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      audioCuesEnabled: false,
      colorPalette: "colorblind-safe",
      listeningMaxReplays: MAX_LISTENING_REPLAYS_DEFAULT,
      strictExamMode: true,
      skipInstructions: {},

      setAudioCuesEnabled: (audioCuesEnabled) => set({ audioCuesEnabled }),
      setColorPalette: (colorPalette) => set({ colorPalette }),
      setListeningMaxReplays: (count) =>
        set({ listeningMaxReplays: Math.min(3, Math.max(1, Math.floor(count))) }),
      setStrictExamMode: (strictExamMode) => set({ strictExamMode }),
      setSkipInstructions: (sectionId, skip) =>
        set((state) => ({
          skipInstructions: {
            ...state.skipInstructions,
            [sectionId]: skip,
          },
        })),
    }),
    {
      name: "capgemini-exceller-settings",
      version: 2,
      storage: createJSONStorage(() => localStorage),
      migrate: (persistedState: unknown) => {
        if (!persistedState || typeof persistedState !== "object") {
          return {
            audioCuesEnabled: false,
            colorPalette: "colorblind-safe" as const,
            listeningMaxReplays: MAX_LISTENING_REPLAYS_DEFAULT,
            strictExamMode: true,
            skipInstructions: {},
          };
        }
        const s = persistedState as Partial<SettingsState>;
        return {
          audioCuesEnabled: Boolean(s.audioCuesEnabled),
          colorPalette: s.colorPalette === "standard" ? "standard" : "colorblind-safe",
          listeningMaxReplays:
            typeof s.listeningMaxReplays === "number"
              ? Math.min(3, Math.max(1, Math.floor(s.listeningMaxReplays)))
              : MAX_LISTENING_REPLAYS_DEFAULT,
          strictExamMode: s.strictExamMode !== false,
          skipInstructions:
            s.skipInstructions && typeof s.skipInstructions === "object"
              ? s.skipInstructions
              : {},
        } as SettingsState;
      },
    }
  )
);

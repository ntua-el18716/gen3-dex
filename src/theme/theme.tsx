import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { colorScheme, useColorScheme, vars } from "nativewind";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Platform, View } from "react-native";

import { readPreference, writePreference } from "@/lib/preferences";
import { GAMES, type Game } from "@/db/schema";
import { useCurrentGame } from "@/state/current-game";

import { GAME_ACCENTS, type Rgb } from "./colors";
import palette from "./palette.json";

/** "system" follows the device setting (app.json: userInterfaceStyle "automatic"). */
export const THEME_PREFERENCES = ["system", "light", "dark"] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

const PREFERENCE_KEY = "theme";

function savedPreference(): ThemePreference {
  const value = readPreference(PREFERENCE_KEY);
  return THEME_PREFERENCES.find((p) => p === value) ?? "system";
}

// Applied before the first render, so a saved choice doesn't flash.
const initialPreference = savedPreference();
colorScheme.set(initialPreference);

const ThemePreferenceContext = createContext<{
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
} | null>(null);

export function useThemePreference() {
  const value = use(ThemePreferenceContext);
  if (!value) {
    throw new Error(
      "useThemePreference must be used inside <AppThemeProvider>",
    );
  }
  return value;
}

/**
 * The app's colours, as semantic tokens (canvas, surface, ink…) with a light
 * and a dark value each. Tailwind classes like `bg-surface` read them through
 * CSS variables (see tailwind.config.js), so components never need `dark:`
 * variants; the few props that need a real colour use useColors().
 */
export type ColorToken = keyof (typeof palette)["light"];
type Scheme = keyof typeof palette;

// JSON imports type the triples as number[]; every entry has three values.
const PALETTE = palette as unknown as Record<Scheme, Record<ColorToken, Rgb>>;

const toRgb = ([r, g, b]: Rgb) => `rgb(${r}, ${g}, ${b})`;

function useScheme(): Scheme {
  // The system setting, or the user's choice once colorScheme.set() is called.
  return useColorScheme().colorScheme === "dark" ? "dark" : "light";
}

// Precompute all 10 (scheme, game) palettes, colour strings, and NativeWind
// CSS variable bundles once at load so switching games does zero allocations.
type ThemeBundle = {
  rgb: Record<ColorToken, Rgb>;
  colors: Record<ColorToken, string>;
  themeVars: ReturnType<typeof vars>;
};

const BUNDLES: Record<Scheme, Record<Game, ThemeBundle>> = {
  light: Object.fromEntries(
    GAMES.map((game) => {
      const rgb: Record<ColorToken, Rgb> = {
        ...PALETTE.light,
        accent: GAME_ACCENTS.light[game],
      };
      const colors = Object.fromEntries(
        Object.entries(rgb).map(([t, c]) => [t, toRgb(c)]),
      ) as Record<ColorToken, string>;
      const themeVars = vars(
        Object.fromEntries(
          Object.entries(rgb).map(([token, c]) => [`--${token}`, c.join(" ")]),
        ),
      );
      return [game, { rgb, colors, themeVars }];
    }),
  ) as Record<Game, ThemeBundle>,
  dark: Object.fromEntries(
    GAMES.map((game) => {
      const rgb: Record<ColorToken, Rgb> = {
        ...PALETTE.dark,
        accent: GAME_ACCENTS.dark[game],
      };
      const colors = Object.fromEntries(
        Object.entries(rgb).map(([t, c]) => [t, toRgb(c)]),
      ) as Record<ColorToken, string>;
      const themeVars = vars(
        Object.fromEntries(
          Object.entries(rgb).map(([token, c]) => [`--${token}`, c.join(" ")]),
        ),
      );
      return [game, { rgb, colors, themeVars }];
    }),
  ) as Record<Game, ThemeBundle>,
};

/**
 * The palette as RGB triples, with the current game's colour as the accent
 * (e.g. green in Emerald, orange in FireRed). For colour maths like tints.
 */
export function usePalette(): Record<ColorToken, Rgb> {
  const scheme = useScheme();
  const { game } = useCurrentGame();
  return BUNDLES[scheme][game].rgb;
}

/** Real colour strings for props that can't take a className. */
export function useColors(): Record<ColorToken, string> {
  const scheme = useScheme();
  const { game } = useCurrentGame();
  return BUNDLES[scheme][game].colors;
}

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const scheme = useScheme();
  const { game } = useCurrentGame();
  const { rgb, colors, themeVars } = BUNDLES[scheme][game];

  const [preference, setPreferenceState] = useState(initialPreference);
  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    writePreference(PREFERENCE_KEY, next);
  }, []);
  // Switch NativeWind's scheme after React has committed, not mid-update.
  useEffect(() => {
    colorScheme.set(preference);
  }, [preference]);
  const preferenceValue = useMemo(
    () => ({ preference, setPreference }),
    [preference, setPreference],
  );

  // React Native Web portals <Modal> directly into document.body, outside the
  // themeVars <View>. Mirror the active CSS variables on <html> so modals match.
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const root = document.documentElement.style;
    for (const [token, c] of Object.entries(rgb)) {
      root.setProperty(`--${token}`, c.join(" "));
    }
  }, [rgb]);

  // The window behind the app (visible under Android's navigation bar).
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.canvas);
  }, [colors.canvas]);

  // React Navigation draws the header and screen backgrounds itself.
  const navigationTheme = useMemo(() => {
    const base = scheme === "dark" ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.accent,
        background: colors.canvas,
        card: colors.surface,
        text: colors.ink,
        border: colors.line,
      },
    };
  }, [scheme, colors]);

  return (
    <ThemePreferenceContext value={preferenceValue}>
      <ThemeProvider value={navigationTheme}>
        <View style={themeVars} className="flex-1 bg-canvas">
          {children}
        </View>
        <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      </ThemeProvider>
    </ThemePreferenceContext>
  );
}

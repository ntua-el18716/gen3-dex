import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, {
  Easing,
  interpolate,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import Svg, { Path, Polygon } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import type { PagerHeaderProps } from "@/components/collapsible-pager";
import { GamePicker } from "@/components/game-picker";
import { PokeballMark } from "@/components/pokeball-mark";
import { dexNumber } from "@/components/pokemon-row";
import { Sprite } from "@/components/sprite";
import { TypeBadge } from "@/components/type-badge";
import { IconButton, TABULAR } from "@/components/ui";
import type { PokemonDetail } from "@/db/queries";
import type { Game } from "@/db/schema";
import type { CastformForm } from "@/generated/sprites";
import { hexToRgb, mix, typeColor } from "@/theme/colors";
import { useColors, usePalette } from "@/theme/theme";

import { TypeDefensesModal } from "./type-defenses-modal";

// NativeWind classes don't reach Reanimated's Animated.View, so animated views
// use plain style objects.

// Layout of the expanded header, in dp below the status bar.
const BAR = 56; // the collapsed bar
const SPRITE = 192;
const SPRITE_TOP = 28;
const NAME_TOP = 224;
const NAME_HEIGHT = 40;
const DETAILS_TOP = 268;
const HERO = 342; // expanded height, without the tabs
const TABS = 44;

/** Header sizes for a status bar of `top` dp. */
export function heroMetrics(top: number) {
  return { height: top + HERO + TABS, collapse: HERO - BAR };
}

/** 0 → 1 over [from, to], clamped (inside worklets). */
function progress(value: number, from: number, to: number) {
  "worklet";
  return Math.min(1, Math.max(0, (value - from) / (to - from)));
}

/**
 * The Pokémon page's header. Expanded: big sprite, name, types, facts, game
 * picker. As the page scrolls it collapses into a bar: the sprite is
 * cropped by the shrinking header and fades, the name slides up into a
 * centred title, the details fade, and a thumbnail appears. The tabs ride
 * along at its bottom edge.
 */
export function HeroHeader({
  pokemon,
  spriteGame,
  castformForm,
  tabs,
  top,
  scrollY,
  pagerX,
  index,
  goTo,
  width,
}: PagerHeaderProps & {
  pokemon: PokemonDetail;
  /** Override game for form-specific sprites (e.g. Deoxys formes). */
  spriteGame?: Game;
  /** Active Castform weather form. */
  castformForm?: CastformForm;
  tabs: string[];
  /** Status bar height. */
  top: number;
  width: number;
}) {
  const { canvas } = usePalette();
  const [shiny, setShiny] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [defensesOpen, setDefensesOpen] = useState(false);
  const { collapse } = heroMetrics(top);
  // Runs 0 → 38 GBA frames (633ms at 60fps); -1 when idle.
  const sparkleFrame = useSharedValue(-1);
  const toggleShiny = () => {
    const next = !shiny;
    setShiny(next);
    if (next) {
      sparkleFrame.set(0);
      sparkleFrame.set(
        withTiming(SHINY_TOTAL_FRAMES, {
          duration: SHINY_DURATION_MS,
          easing: Easing.linear,
        }),
      );
    } else {
      sparkleFrame.set(-1);
    }
  };

  // Only the visible controls take touches (state, so React re-renders).
  useAnimatedReaction(
    () => scrollY.get() > collapse / 2,
    (now, before) => {
      if (now !== before) scheduleOnRN(setCollapsed, now);
    },
  );

  const shift = (y: number) => {
    "worklet";
    return Math.min(Math.max(y, 0), collapse);
  };
  const container = useAnimatedStyle(() => ({
    transform: [{ translateY: -shift(scrollY.get()) }],
  }));
  // Things that stay put on screen while the header slides up.
  const pinned = useAnimatedStyle(() => ({
    transform: [{ translateY: shift(scrollY.get()) }],
  }));
  const sprite = useAnimatedStyle(() => {
    const c = shift(scrollY.get());
    return {
      opacity: 1 - progress(c / collapse, 0.3, 0.85),
      transform: [{ translateY: c * 0.5 }],
    };
  });
  const name = useAnimatedStyle(() => {
    const c = shift(scrollY.get());
    const p = c / collapse;
    const from = top + NAME_TOP + NAME_HEIGHT / 2;
    const to = top + BAR / 2;
    return {
      transform: [
        { translateY: interpolate(p, [0, 1], [from, to]) - from + c },
        { scale: interpolate(p, [0, 1], [1, 0.6]) },
      ],
    };
  });
  const details = useAnimatedStyle(() => ({
    opacity: 1 - progress(shift(scrollY.get()) / collapse, 0, 0.22),
  }));
  const fadeOut = useAnimatedStyle(() => ({
    opacity: 1 - progress(shift(scrollY.get()) / collapse, 0, 0.4),
  }));
  const fadeIn = useAnimatedStyle(() => ({
    opacity: progress(shift(scrollY.get()) / collapse, 0.7, 1),
  }));

  const gradient = [
    mix(hexToRgb(typeColor(pokemon.type1)), canvas, 0.38),
    mix(hexToRgb(typeColor(pokemon.type2 ?? pokemon.type1)), canvas, 0.16),
  ] as const;

  return (
    <Animated.View
      // Touches outside the controls fall through to the page below, so
      // dragging anywhere on the header scrolls.
      pointerEvents="box-none"
      style={[
        { position: "absolute", left: 0, overflow: "hidden" },
        { top: 0, width, height: top + HERO + TABS },
        container,
      ]}
    >
      <LinearGradient
        colors={gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.6, y: 1 }}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: top + HERO,
        }}
        pointerEvents="none"
      />

      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: "absolute",
            alignItems: "center",
            justifyContent: "center",
          },
          {
            top: top + SPRITE_TOP,
            left: (width - SPRITE) / 2,
            width: SPRITE,
            height: SPRITE,
          },
          sprite,
        ]}
      >
        <PokeballMark
          size={220}
          opacity={0.045}
          style={{ position: "absolute" }}
        />
        <Sprite
          id={pokemon.id}
          size={SPRITE}
          shiny={shiny}
          preloadShiny
          game={spriteGame}
          castformForm={castformForm}
        />
        <ShinySparkles frame={sparkleFrame} />
      </Animated.View>

      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: "absolute",
            left: 0,
            right: 0,
            flexDirection: "row",
            alignItems: "baseline",
            justifyContent: "center",
            gap: 10,
          },
          { top: top + NAME_TOP, height: NAME_HEIGHT },
          name,
        ]}
      >
        <Text className="text-xl font-semibold text-ink-subtle" style={TABULAR}>
          {dexNumber(pokemon.id)}
        </Text>
        <Text
          className="text-[32px] font-bold tracking-tight text-ink"
          numberOfLines={1}
        >
          {pokemon.name}
        </Text>
      </Animated.View>

      <Animated.View
        pointerEvents={collapsed ? "none" : "box-none"}
        style={[
          {
            position: "absolute",
            left: 16,
            right: 16,
            alignItems: "center",
            gap: 10,
          },
          { top: top + DETAILS_TOP },
          details,
        ]}
      >
        <Text className="text-callout text-ink-muted" numberOfLines={1}>
          {pokemon.category} Pokémon
          {pokemon.formName ? ` · ${pokemon.formName}` : ""}
        </Text>
        <Pressable
          onPress={() => setDefensesOpen(true)}
          hitSlop={8}
          aria-label="View type weaknesses and resistances"
          className="flex-row items-center gap-2 active:opacity-70"
        >
          <TypeBadge type={pokemon.type1} />
          {pokemon.type2 && <TypeBadge type={pokemon.type2} />}
        </Pressable>
      </Animated.View>

      {/* The bar: back button on left, collapsed thumbnail on right. */}
      <Animated.View
        pointerEvents="box-none"
        style={[
          {
            position: "absolute",
            left: 0,
            right: 0,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: 12,
          },
          { top, height: BAR },
          pinned,
        ]}
      >
        <BackButton />
        <Animated.View
          style={[{ position: "absolute", right: 12 }, fadeIn]}
          pointerEvents={collapsed ? "auto" : "none"}
        >
          <Pressable
            onPress={toggleShiny}
            aria-label="Shiny"
            role="switch"
            aria-checked={shiny}
          >
            <Sprite
              id={pokemon.id}
              size={48}
              shiny={shiny}
              game={spriteGame}
              castformForm={castformForm}
            />
          </Pressable>
        </Animated.View>
      </Animated.View>

      {/* Top-right pills: game chooser with shiny toggle right below it (sibling of BAR so Android never clips touches). */}
      <Animated.View
        pointerEvents={collapsed ? "none" : "box-none"}
        style={[
          {
            position: "absolute",
            top: top + 10,
            right: 12,
            alignItems: "flex-end",
            gap: 8,
          },
          pinned,
          fadeOut,
        ]}
      >
        <GamePicker pill />
        <ShinyToggle shiny={shiny} onPress={toggleShiny} />
      </Animated.View>

      <TabBar
        tabs={tabs}
        index={index}
        goTo={goTo}
        pagerX={pagerX}
        width={width}
        top={top + HERO}
      />

      <TypeDefensesModal
        pokemon={pokemon}
        visible={defensesOpen}
        onClose={() => setDefensesOpen(false)}
      />
    </Animated.View>
  );
}

function BackButton() {
  return (
    <IconButton
      name={{ ios: "chevron.left", android: "arrow_back", web: "arrow_back" }}
      label="Back"
      onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
      translucent
    />
  );
}

function ShinyToggle({
  shiny,
  onPress,
}: {
  shiny: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      // aria-* props work on native and, unlike accessibilityState, reach
      // the HTML on web.
      role="switch"
      aria-checked={shiny}
      aria-label="Shiny"
      hitSlop={8}
      className={`h-9 flex-row items-center gap-1.5 rounded-full pl-3 pr-3.5 active:opacity-60 ${shiny ? "bg-accent" : "bg-surface/75"}`}
    >
      <SymbolView
        name={{ ios: "sparkles", android: "auto_awesome", web: "auto_awesome" }}
        tintColor={shiny ? colors["on-accent"] : colors.ink}
        size={16}
      />
      <Text
        className={`text-callout font-semibold ${shiny ? "text-on-accent" : "text-ink"}`}
      >
        Shiny
      </Text>
    </Pressable>
  );
}

/** Section tabs; the underline follows the pager as you swipe. */
function TabBar({
  tabs,
  index,
  goTo,
  pagerX,
  width,
  top,
}: {
  tabs: string[];
  index: number;
  goTo: (index: number) => void;
  pagerX: SharedValue<number>;
  width: number;
  top: number;
}) {
  const colors = useColors();
  const tabWidth = (width - 16) / tabs.length;
  const underline = useAnimatedStyle(() => ({
    transform: [{ translateX: (pagerX.get() / width) * tabWidth }],
  }));
  return (
    <View
      className="absolute left-0 right-0 flex-row border-b border-line bg-canvas px-2"
      style={{ top, height: TABS }}
    >
      {tabs.map((title, i) => (
        <Pressable
          key={title}
          onPress={() => goTo(i)}
          role="tab"
          aria-selected={i === index}
          className="flex-1 items-center justify-center"
        >
          <Text
            numberOfLines={1}
            className={`text-callout font-semibold ${i === index ? "text-ink" : "text-ink-subtle"}`}
          >
            {title}
          </Text>
        </Pressable>
      ))}
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: "absolute",
            bottom: 0,
            height: 2,
            borderRadius: 2,
            backgroundColor: colors.accent,
          },
          { left: 8 + tabWidth * 0.25, width: tabWidth * 0.5 },
          underline,
        ]}
      />
    </View>
  );
}

// Exact GBA constants from pret/pokeemerald & pokefirered `battle_anim_throw.c`
// (`Task_ShinyStars`, `SpriteCB_ShinyStars_Encircle`, `SpriteCB_ShinyStars_Diagonal`).
const SHINY_TOTAL_FRAMES = 38; // 16 (last spawn) + 22 (full 256-step encircle)
const SHINY_DURATION_MS = Math.round((SHINY_TOTAL_FRAMES / 60) * 1000);
const GBA_SCALE = 2.5; // Maps GBA 64px battler offsets cleanly into the 192px hero box

type StarSpec = {
  idx: number;
  kind: "encircle" | "diagonal";
  spawnFrame: number;
  tier: "big" | "medium" | "small";
  size: number;
};

const SHINY_STARS: StarSpec[] = (["encircle", "diagonal"] as const).flatMap(
  (kind) =>
    [0, 1, 2, 3, 4].map((idx) => ({
      idx,
      kind,
      // Diagonal stars wait 4 frames before becoming visible (de-synced from encircle).
      spawnFrame: idx * 4 + (kind === "diagonal" ? 4 : 0),
      tier: idx === 0 ? "big" : idx < 4 ? "medium" : "small",
      size: idx === 0 ? 28 : idx < 4 ? 18 : 12,
    })),
);

/**
 * Cartridge-accurate Gen 3 shiny battle-entry animation (`Task_ShinyStars`):
 * - 5 encircling stars (1 big → 3 medium → 1 small, 4 frames apart) whipping
 *   360° around the Pokémon starting from the bottom (`sin(phase)*24, cos(phase)*24`).
 * - 5 diagonal stars (same 1→3→1 tail, delayed 4 frames) streaking from
 *   bottom-left `(-32, +32)` to top-right `(+32, -32)` at `(+5, -5)` per frame.
 */
function ShinySparkles({ frame }: { frame: SharedValue<number> }) {
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        inset: 0,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {SHINY_STARS.map((star) => (
        <GbaShinyStar
          key={`${star.kind}-${star.idx}`}
          star={star}
          frame={frame}
        />
      ))}
    </View>
  );
}

function GbaShinyStar({
  star,
  frame,
}: {
  star: StarSpec;
  frame: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => {
    const f = frame.get();
    if (f < 0) return { opacity: 0 };
    const age = f - star.spawnFrame;
    if (age < 0) return { opacity: 0 };

    if (star.kind === "encircle") {
      const phase = age * 12;
      if (phase > 255) return { opacity: 0 };
      const rad = (phase / 256) * Math.PI * 2;
      const radius = 24 * GBA_SCALE;
      const twinkle =
        star.tier === "big" ? 1 : 0.88 + 0.16 * Math.sin(age * 1.4);
      return {
        opacity: 1,
        transform: [
          { translateX: Math.sin(rad) * radius },
          { translateY: Math.cos(rad) * radius },
          { scale: twinkle },
        ],
      };
    }

    // SHINY_STAR_DIAGONAL: starts at (-32, +32), moves (+5, -5) per frame until x > 32.
    const gx = -32 + age * 5;
    const gy = 32 - age * 5;
    if (gx > 32) return { opacity: 0 };
    return {
      opacity: 1,
      transform: [
        { translateX: gx * GBA_SCALE },
        { translateY: gy * GBA_SCALE },
      ],
    };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: "absolute" }, style]}
    >
      {star.tier === "small" ? (
        <Svg width={star.size} height={star.size} viewBox="0 0 24 24">
          <Path
            d="M12 1.5 L15 9 L22.5 12 L15 15 L12 22.5 L9 15 L1.5 12 L9 9 Z"
            fill="#FFF7B2"
            stroke="#D97706"
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
        </Svg>
      ) : (
        <Svg width={star.size} height={star.size} viewBox="0 0 24 24">
          <Polygon
            points="12,1.5 15.1,8.3 22.5,9.1 17,14.1 18.5,21.5 12,17.8 5.5,21.5 7,14.1 1.5,9.1 8.9,8.3"
            fill={star.tier === "big" ? "#FFE066" : "#FFF3A1"}
            stroke="#C27803"
            strokeWidth={1.5}
            strokeLinejoin="round"
          />
        </Svg>
      )}
    </Animated.View>
  );
}

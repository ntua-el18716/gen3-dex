import { SymbolView } from "expo-symbols";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Sprite } from "@/components/sprite";
import {
  TownMap,
  type MapRect,
  type MapSpritePin,
} from "@/components/town-map";
import { Card, Divider, Pills } from "@/components/ui";
import type { NuzlockeLocation } from "@/db/nuzlocke-queries";
import type { PokemonListItem } from "@/db/queries";
import type { Game } from "@/db/schema";
import { REGION } from "@/lib/league";
import type { NuzlockeEncounter } from "@/lib/nuzlocke";
import {
  areaFor,
  areasAt,
  REGION_MAPS,
  type TownMapArea,
  type TownMapId,
} from "@/lib/town-map";
import { useColors } from "@/theme/theme";

const FALLEN_COLOR = "#EF4444";
const MISSED_COLOR = "#64748B";
const SHINY_GOLD = "#E2B33C";

type Props = {
  game: Game;
  locations: NuzlockeLocation[];
  encounterByLoc: ReadonlyMap<number, NuzlockeEncounter>;
  pokemonById: ReadonlyMap<number, PokemonListItem>;
  onEditLocation: (loc: NuzlockeLocation) => void;
  onSelectMon: (enc: NuzlockeEncounter) => void;
};

/** Interactive Hoenn / Kanto / Sevii map showing caught, fallen, and missed Nuzlocke routes. */
export function NuzlockeRouteMap({
  game,
  locations,
  encounterByLoc,
  pokemonById,
  onEditLocation,
  onSelectMon,
}: Props) {
  const colors = useColors();
  const region = REGION[game];
  const maps = REGION_MAPS[region];
  const [chosenMap, setChosenMap] = useState<TownMapId | null>(null);
  const [showSprites, setShowSprites] = useState(true);
  const [tapped, setTapped] = useState<TownMapArea[]>([]);

  const map: TownMapId =
    chosenMap && maps.some((m) => m.id === chosenMap) ? chosenMap : maps[0]!.id;

  // Map every Nuzlocke location with a mapSection onto its Town Map area.
  const { byArea, areaByKey } = useMemo(() => {
    const grouped = new Map<string, NuzlockeLocation[]>();
    const meta = new Map<string, TownMapArea>();
    for (const loc of locations) {
      if (!loc.mapSection) continue;
      const area = areaFor(region, loc.mapSection);
      if (!area) continue;
      meta.set(area.key, area);
      const list = grouped.get(area.key) ?? [];
      list.push(loc);
      grouped.set(area.key, list);
    }
    return { byArea: grouped, areaByKey: meta };
  }, [locations, region]);

  // Count logged encounters per TownMapId (for Kanto + Sevii Islands tabs).
  const loggedPerMap = useMemo(() => {
    const counts = new Map<TownMapId, number>();
    for (const [key, locs] of byArea) {
      const area = areaByKey.get(key);
      if (!area) continue;
      let n = 0;
      for (const l of locs) {
        if (encounterByLoc.has(l.id)) n += 1;
      }
      if (n > 0) counts.set(area.map, (counts.get(area.map) ?? 0) + n);
    }
    return counts;
  }, [byArea, areaByKey, encounterByLoc]);

  // Build colour-coded route overlays and centered sprite pins for the active map.
  const { marked, pins } = useMemo(() => {
    const rects: MapRect[] = [];
    const spritePins: MapSpritePin[] = [];

    for (const [key, locs] of byArea) {
      const area = areaByKey.get(key);
      if (!area || area.map !== map) continue;

      const logged = locs
        .map((l) => encounterByLoc.get(l.id))
        .filter((e): e is NuzlockeEncounter => e !== undefined);
      if (logged.length === 0) continue;

      // Prioritize alive > fallen > missed if multiple sub-locations share an area.
      const primary =
        logged.find((e) => e.status !== "missed" && e.placement !== "dead") ??
        logged.find((e) => e.status !== "missed" && e.placement === "dead") ??
        logged[0]!;

      const isMissed = primary.status === "missed";
      const isDead = !isMissed && primary.placement === "dead";
      const fillColor = isMissed
        ? MISSED_COLOR
        : isDead
          ? FALLEN_COLOR
          : colors.accent;

      rects.push({
        x: area.x,
        y: area.y,
        width: area.width,
        height: area.height,
        color: fillColor,
        opacity: isMissed ? 0.65 : 0.78,
      });

      if (showSprites && primary.pokemonId !== null) {
        spritePins.push({
          key: area.key,
          cx: area.x + area.width / 2,
          cy: area.y + area.height / 2,
          pokemonId: primary.pokemonId,
          game,
          shiny: primary.shiny,
          dimmed: isMissed || isDead,
          ringColor: primary.shiny
            ? SHINY_GOLD
            : isMissed
              ? MISSED_COLOR
              : isDead
                ? FALLEN_COLOR
                : "#FFFFFF",
        });
      }
    }
    return { marked: rects, pins: spritePins };
  }, [
    byArea,
    areaByKey,
    map,
    encounterByLoc,
    colors.accent,
    showSprites,
    game,
  ]);

  const selected = tapped.filter(
    (a) => a.map === map && a.key.startsWith(`${region}:`),
  );

  // Deduplicate locations across selected overlapping areas.
  const selectedLocations = useMemo(() => {
    const seen = new Set<number>();
    const list: NuzlockeLocation[] = [];
    for (const area of selected) {
      for (const loc of byArea.get(area.key) ?? []) {
        if (!seen.has(loc.id)) {
          seen.add(loc.id);
          list.push(loc);
        }
      }
    }
    return list;
  }, [selected, byArea]);

  const starterLoc = locations.find((l) => l.kind === "starter") ?? null;
  const starterUnpicked = starterLoc !== null && !encounterByLoc.has(0);

  const onTapTile = (col: number, row: number) => {
    const hits = areasAt(region, map, col, row).filter((a) =>
      byArea.has(a.key),
    );
    setTapped(hits);
  };

  return (
    <View className="gap-3">
      {maps.length > 1 && (
        <Pills
          options={maps.map((m) => {
            const n = loggedPerMap.get(m.id) ?? 0;
            return {
              value: m.id,
              label: n > 0 ? `${m.label} · ${n}` : m.label,
            };
          })}
          value={map}
          onChange={(id) => {
            setChosenMap(id);
            setTapped([]);
          }}
        />
      )}

      <Card className="overflow-hidden">
        <TownMap
          map={map}
          marked={marked}
          selected={selected}
          pins={pins}
          onTapTile={onTapTile}
          bottomLeftOverlay={
            <Pressable
              onPress={() => setShowSprites((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel={
                showSprites
                  ? "Hide Pokémon sprites on map"
                  : "Show Pokémon sprites on map"
              }
              className="flex-row items-center gap-1 rounded-full px-2.5 py-1.5 active:opacity-70"
              style={{ backgroundColor: "rgba(15, 23, 42, 0.78)" }}
            >
              <SymbolView
                name={{
                  ios: showSprites ? "eye.fill" : "eye.slash",
                  android: showSprites ? "visibility" : "visibility_off",
                  web: showSprites ? "visibility" : "visibility_off",
                }}
                tintColor="#FFFFFF"
                size={12}
              />
              <Text className="text-[11px] font-semibold text-white">
                {showSprites ? "Sprites" : "Tiles only"}
              </Text>
            </Pressable>
          }
        />

        {/* Compact legend */}
        <View className="flex-row flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
          <View className="flex-row items-center gap-3">
            <LegendDot color={colors.accent} label="Caught" />
            <LegendDot color={FALLEN_COLOR} label="Fallen" />
            <LegendDot color={MISSED_COLOR} label="Missed" />
          </View>
          <Text className="text-micro text-ink-subtle">
            Pinch or double-tap to zoom
          </Text>
        </View>
      </Card>

      {/* Selected route(s) card */}
      {selectedLocations.length > 0 ? (
        <Card>
          {selectedLocations.map((loc, i) => {
            const enc = encounterByLoc.get(loc.id);
            const sp =
              enc?.pokemonId !== null && enc?.pokemonId !== undefined
                ? pokemonById.get(enc.pokemonId)
                : undefined;
            const isMissed = enc?.status === "missed";
            const isDead = enc && !isMissed && enc.placement === "dead";

            return (
              <View key={loc.id}>
                {i > 0 && <Divider className="ml-4" />}
                <Pressable
                  onPress={() => {
                    if (enc && !isMissed && sp) onSelectMon(enc);
                    else onEditLocation(loc);
                  }}
                  className="flex-row items-center gap-3 px-4 py-3 active:bg-sunken"
                >
                  {sp ? (
                    <View style={{ opacity: isMissed || isDead ? 0.45 : 1 }}>
                      <Sprite
                        id={sp.id}
                        size={46}
                        game={game}
                        shiny={enc?.shiny}
                      />
                    </View>
                  ) : (
                    <View className="h-[46px] w-[46px] items-center justify-center rounded-tile bg-sunken">
                      <SymbolView
                        name={{ ios: "mappin", android: "place", web: "place" }}
                        tintColor={colors["ink-subtle"]}
                        size={18}
                      />
                    </View>
                  )}

                  <View className="flex-1 gap-0.5">
                    <Text
                      className="text-body font-semibold text-ink"
                      numberOfLines={2}
                    >
                      {loc.name}
                    </Text>
                    {enc ? (
                      <Text
                        className="text-caption text-ink-muted"
                        numberOfLines={1}
                      >
                        {isMissed
                          ? sp
                            ? `Missed (${sp.name})`
                            : "Encounter missed"
                          : enc.nickname
                            ? `${enc.nickname} (${sp?.name ?? ""})`
                            : (sp?.name ?? "Recorded")}
                      </Text>
                    ) : (
                      <Text className="text-caption text-ink-subtle">
                        {loc.pokemonIds.length} species available
                      </Text>
                    )}
                  </View>

                  {enc ? (
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation();
                        onEditLocation(loc);
                      }}
                      hitSlop={6}
                      className="rounded-full bg-sunken px-3 py-1.5 active:opacity-70"
                    >
                      <Text className="text-caption font-semibold text-ink">
                        Edit
                      </Text>
                    </Pressable>
                  ) : (
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation();
                        onEditLocation(loc);
                      }}
                      hitSlop={6}
                      className="rounded-full bg-accent px-3.5 py-1.5 active:opacity-80"
                    >
                      <Text className="text-caption font-bold text-on-accent">
                        Add
                      </Text>
                    </Pressable>
                  )}
                </Pressable>
              </View>
            );
          })}
        </Card>
      ) : (
        <Card className="gap-2.5 p-3.5">
          <Text className="text-caption text-ink-muted">
            Tap any route, town, or cave on the map to record or inspect its
            encounter.
          </Text>
          {starterUnpicked && starterLoc && (
            <>
              <Divider />
              <Pressable
                onPress={() => onEditLocation(starterLoc)}
                className="flex-row items-center justify-between active:opacity-70"
              >
                <View className="flex-row items-center gap-2.5">
                  <View className="h-9 w-9 items-center justify-center rounded-tile bg-accent/15">
                    <SymbolView
                      name={{ ios: "star.fill", android: "star", web: "star" }}
                      tintColor={colors.accent}
                      size={16}
                    />
                  </View>
                  <View>
                    <Text className="text-callout font-semibold text-ink">
                      Starter Pokémon
                    </Text>
                    <Text className="text-caption text-ink-subtle">
                      Pick your starter to begin the run
                    </Text>
                  </View>
                </View>
                <View className="rounded-full bg-accent px-3 py-1">
                  <Text className="text-caption font-bold text-on-accent">
                    Pick
                  </Text>
                </View>
              </Pressable>
            </>
          )}
        </Card>
      )}
    </View>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <View className="flex-row items-center gap-1.5">
      <View
        className="h-2.5 w-2.5 rounded-full"
        style={{ backgroundColor: color }}
      />
      <Text className="text-caption font-medium text-ink-muted">{label}</Text>
    </View>
  );
}

import { asc, eq } from "drizzle-orm";

import {
  dojoPokemonId,
  eeveeEvolutionId,
  emeraldLatiId,
  fossilPokemonId,
  frlgRoamerId,
  getOakSections,
  otherFossilPokemonId,
  starterPokemonId,
  type OakChoices,
  type OakMissable,
  type OakSectionDef,
} from "@/lib/oak-challenge";
import { isUnusedMap } from "@/lib/places";

import type { Db } from "./queries";
import {
  encounter,
  evolution,
  item,
  location,
  pokemon,
  staticEncounter,
  type EncounterMethod,
  type EvolutionMethod,
  type Game,
  type PokemonType,
  type StaticEncounterKind,
} from "./schema";

export type OakEntrySource =
  | {
      kind: "wild";
      locationName: string;
      method: EncounterMethod;
      rate: number;
    }
  | {
      kind: "static";
      staticKind: StaticEncounterKind;
      locationName: string;
    }
  | {
      kind: "evolve";
      fromId: number;
      fromName: string;
      label: string;
    }
  | {
      kind: "breed";
      parentName: string;
      note?: string;
    };

export type OakPokemonEntry = {
  id: number;
  name: string;
  type1: PokemonType;
  type2: PokemonType | null;
  source: OakEntrySource;
  /** True if this Pokémon is flagged as missable in this section. */
  missableNote: string | null;
};

/**
 * A group of newly obtainable Pokémon in a section that belong to the same
 * evolution family (e.g. Whismur → Loudred → Exploud), ordered base-first.
 */
export type OakFamilyGroup = {
  rootId: number;
  entries: OakPokemonEntry[];
};

export type OakResolvedSection = {
  def: OakSectionDef;
  index: number;
  /** Pokémon newly obtainable in this section, ordered by evolution family. */
  families: OakFamilyGroup[];
  /** Flat list of newly obtainable Pokémon IDs in this section. */
  newIds: number[];
  /** Cumulative total obtainable Pokémon through the end of this section. */
  cumulativeTotal: number;
  /** Missables filtered to Pokémon actually obtainable in this section (e.g. matching chosen Roamer). */
  missables: (OakMissable & { name: string })[];
};

export type OakGamePlan = {
  game: Game;
  sections: OakResolvedSection[];
  totalObtainable: number;
};

type SpeciesRow = {
  id: number;
  name: string;
  type1: PokemonType;
  type2: PokemonType | null;
};

type EvoEdge = {
  from: number;
  to: number;
  method: EvolutionMethod;
  level: number | null;
  itemId: number | null;
  itemName: string | null;
};

type WildRow = {
  locationKey: string;
  locationName: string;
  method: EncounterMethod;
  pokemonId: number;
  rate: number;
};

type StaticRow = {
  kind: StaticEncounterKind;
  locationKey: string | null;
  locationName: string | null;
  pokemonId: number;
};

type StaticDbCache = {
  speciesById: Map<number, SpeciesRow>;
  evolutionsFrom: Map<number, EvoEdge[]>;
  evolutionsTo: Map<number, EvoEdge[]>;
  rootOf: Map<number, number>;
  wildByGame: Map<Game, WildRow[]>;
  staticByGame: Map<Game, StaticRow[]>;
  plans: Map<string, OakGamePlan>;
};

const cache = new WeakMap<Db, StaticDbCache>();

function getStaticCache(db: Db): StaticDbCache {
  let entry = cache.get(db);
  if (entry) return entry;

  const speciesRows = db
    .select({
      id: pokemon.id,
      name: pokemon.name,
      type1: pokemon.type1,
      type2: pokemon.type2,
    })
    .from(pokemon)
    .orderBy(asc(pokemon.id))
    .all();

  const speciesById = new Map(speciesRows.map((s) => [s.id, s]));

  const itemNameById = new Map(
    db
      .select({ id: item.id, name: item.name })
      .from(item)
      .all()
      .map((i) => [i.id, i.name]),
  );

  const evoRows = db
    .select({
      from: evolution.fromPokemonId,
      to: evolution.toPokemonId,
      method: evolution.method,
      level: evolution.level,
      itemId: evolution.itemId,
    })
    .from(evolution)
    .all();

  const evolutionsFrom = new Map<number, EvoEdge[]>();
  const evolutionsTo = new Map<number, EvoEdge[]>();
  const parentOf = new Map<number, number>();

  for (const r of evoRows) {
    const edge: EvoEdge = {
      from: r.from,
      to: r.to,
      method: r.method,
      level: r.level,
      itemId: r.itemId,
      itemName: r.itemId !== null ? (itemNameById.get(r.itemId) ?? null) : null,
    };
    const out = evolutionsFrom.get(r.from);
    if (out) out.push(edge);
    else evolutionsFrom.set(r.from, [edge]);

    const inc = evolutionsTo.get(r.to);
    if (inc) inc.push(edge);
    else evolutionsTo.set(r.to, [edge]);

    if (!parentOf.has(r.to)) parentOf.set(r.to, r.from);
  }

  const rootOf = new Map<number, number>();
  for (const s of speciesRows) {
    let cur = s.id;
    const seen = new Set<number>();
    while (parentOf.has(cur) && !seen.has(cur)) {
      seen.add(cur);
      cur = parentOf.get(cur)!;
    }
    rootOf.set(s.id, cur);
  }

  entry = {
    speciesById,
    evolutionsFrom,
    evolutionsTo,
    rootOf,
    wildByGame: new Map(),
    staticByGame: new Map(),
    plans: new Map(),
  };
  cache.set(db, entry);
  return entry;
}

function getWildRows(db: Db, game: Game, data: StaticDbCache): WildRow[] {
  let rows = data.wildByGame.get(game);
  if (rows) return rows;

  // Aggregate multi-slot rates per (locationKey, method, pokemonId).
  const raw = db
    .select({
      locationKey: location.key,
      locationName: location.name,
      method: encounter.method,
      pokemonId: encounter.pokemonId,
      rate: encounter.rate,
    })
    .from(encounter)
    .innerJoin(location, eq(location.id, encounter.locationId))
    .where(eq(encounter.game, game))
    .all()
    .filter((r) => !isUnusedMap(r.locationKey));

  const agg = new Map<string, WildRow>();
  for (const r of raw) {
    const k = `${r.locationKey}|${r.method}|${r.pokemonId}`;
    const existing = agg.get(k);
    if (existing) {
      existing.rate += r.rate;
    } else {
      agg.set(k, { ...r });
    }
  }
  rows = [...agg.values()];
  data.wildByGame.set(game, rows);
  return rows;
}

function getStaticRows(db: Db, game: Game, data: StaticDbCache): StaticRow[] {
  let rows = data.staticByGame.get(game);
  if (rows) return rows;

  const locById = new Map(
    db
      .select({ id: location.id, key: location.key, name: location.name })
      .from(location)
      .all()
      .map((l) => [l.id, l]),
  );

  rows = db
    .select({
      kind: staticEncounter.kind,
      locationId: staticEncounter.locationId,
      pokemonId: staticEncounter.pokemonId,
    })
    .from(staticEncounter)
    .where(eq(staticEncounter.game, game))
    .all()
    .map((r) => {
      const loc = r.locationId !== null ? locById.get(r.locationId) : undefined;
      return {
        kind: r.kind,
        locationKey: loc?.key ?? null,
        locationName: loc?.name ?? null,
        pokemonId: r.pokemonId,
      };
    });
  data.staticByGame.set(game, rows);
  return rows;
}

/** Short human-readable evolution label for a POC checklist row. */
function formatEvoLabel(edge: EvoEdge): string {
  switch (edge.method) {
    case "level":
      return `Lv. ${edge.level}`;
    case "level-attack-gt-defense":
      return `Lv. ${edge.level} (Atk > Def)`;
    case "level-attack-eq-defense":
      return `Lv. ${edge.level} (Atk = Def)`;
    case "level-attack-lt-defense":
      return `Lv. ${edge.level} (Atk < Def)`;
    case "level-silcoon":
    case "level-cascoon":
      return `Lv. ${edge.level}`;
    case "level-ninjask":
      return `Lv. ${edge.level}`;
    case "level-shedinja":
      return `Lv. ${edge.level} (empty slot + Poké Ball)`;
    case "item":
      return edge.itemName === "ThunderStone"
        ? "Thunder Stone"
        : (edge.itemName ?? "Stone");
    case "friendship":
      return "Friendship";
    case "beauty":
      return "170 Beauty";
    default:
      return "Evolve";
  }
}

const METHOD_LABEL: Record<EncounterMethod, string> = {
  grass: "Wild",
  surf: "Surf",
  "rock-smash": "Rock Smash",
  "old-rod": "Old Rod",
  "good-rod": "Good Rod",
  "super-rod": "Super Rod",
  "feebas-spots": "Feebas tiles",
};

export function formatOakSource(source: OakEntrySource): string {
  switch (source.kind) {
    case "wild":
      return `${source.locationName} · ${METHOD_LABEL[source.method]} ${source.rate}%`;
    case "static": {
      const tag =
        source.staticKind === "starter"
          ? "Starter"
          : source.staticKind === "trade"
            ? "In-game trade"
            : source.staticKind === "prize"
              ? "Game Corner"
              : source.staticKind === "egg"
                ? "Egg"
                : source.staticKind === "roaming"
                  ? "Roaming"
                  : source.staticKind === "gift"
                    ? "Gift"
                    : "Static";
      return source.locationName ? `${tag} · ${source.locationName}` : tag;
    }
    case "evolve":
      return `Evolve ${source.fromName} (${source.label})`;
    case "breed":
      return source.note
        ? `Breed ${source.parentName} (${source.note})`
        : `Breed ${source.parentName}`;
  }
}

/**
 * Baby Pokémon that require incense (and therefore cannot be bred in FRLG
 * where Sea Incense & Lax Incense do not exist).
 */
const INCENSE_BABIES: Record<number, "sea" | "lax"> = {
  298: "sea", // Azurill
  360: "lax", // Wynaut
};

/**
 * Computes the complete Professor Oak Challenge plan for `game` and `choices`,
 * deriving every section's newly obtainable Pokémon directly from `gen3.db`.
 */
export function getOakGamePlan(
  db: Db,
  game: Game,
  choices: OakChoices,
): OakGamePlan {
  const data = getStaticCache(db);
  const cacheKey = `${game}:${choices.starter}:${choices.fossil}:${choices.dojo}:${choices.eevee}:${choices.latis}`;
  const cached = data.plans.get(cacheKey);
  if (cached) return cached;

  const isKanto = game === "firered" || game === "leafgreen";
  const sections = getOakSections(game);
  const wildRows = getWildRows(db, game, data);
  const staticRows = getStaticRows(db, game, data);

  const chosenStarter = starterPokemonId(game, choices.starter);
  const chosenFossil = fossilPokemonId(game, choices.fossil);
  const secondFossil = otherFossilPokemonId(game, choices.fossil);
  const chosenDojo = dojoPokemonId(choices.dojo);
  const chosenEeveeEvo = eeveeEvolutionId(choices.eevee);
  const chosenFrlgRoamer = frlgRoamerId(choices.starter);
  const chosenEmeraldLati = emeraldLatiId(choices.latis);

  // Cumulative progression state across sections.
  const obtained = new Set<number>();
  const grassLocs = new Set<string>();
  const waterLocs = new Set<string>();
  const rockSmashLocs = new Set<string>();
  const methods = new Set<EncounterMethod>();
  const extraLocMethods = new Map<string, Set<EncounterMethod>>();
  const stones = new Set<number>();
  let breedingUnlocked = false;
  let seaIncense = false;
  let laxIncense = false;
  let beautyUnlocked = false;
  let nationalDexUnlocked = !isKanto; // Hoenn has no #151 evolution cap

  const resolvedSections: OakResolvedSection[] = [];

  for (let idx = 0; idx < sections.length; idx++) {
    const def = sections[idx]!;
    for (const m of def.unlockedMethods ?? []) methods.add(m);
    for (const loc of def.grassLocations ?? []) grassLocs.add(loc);
    for (const loc of def.waterLocations ?? []) waterLocs.add(loc);
    for (const loc of def.rockSmashLocations ?? []) rockSmashLocs.add(loc);
    for (const ex of def.extraEncounters ?? []) {
      let set = extraLocMethods.get(ex.key);
      if (!set) {
        set = new Set();
        extraLocMethods.set(ex.key, set);
      }
      for (const m of ex.methods) set.add(m);
    }
    for (const s of def.stonesUnlocked ?? []) stones.add(s);
    if (def.unlocksBreeding) breedingUnlocked = true;
    if (def.unlocksSeaIncense) seaIncense = true;
    if (def.unlocksLaxIncense) laxIncense = true;
    if (def.unlocksBeauty) beautyUnlocked = true;
    if (def.unlocksNationalDex) nationalDexUnlocked = true;

    const newInSection = new Map<number, OakEntrySource>();
    const addCandidate = (id: number, source: OakEntrySource) => {
      if (obtained.has(id)) return;
      const existing = newInSection.get(id);
      if (!existing) {
        newInSection.set(id, source);
        return;
      }
      // Prefer highest-rate wild encounter if multiple wild routes unlock together.
      if (
        existing.kind === "wild" &&
        source.kind === "wild" &&
        source.rate > existing.rate
      ) {
        newInSection.set(id, source);
      }
    };

    // 1. Wild encounters available in this section
    for (const w of wildRows) {
      let allowed = false;
      if (w.method === "grass") {
        allowed = methods.has("grass") && grassLocs.has(w.locationKey);
      } else if (w.method === "rock-smash") {
        allowed = methods.has("rock-smash") && rockSmashLocs.has(w.locationKey);
      } else if (
        w.method === "old-rod" ||
        w.method === "good-rod" ||
        w.method === "super-rod" ||
        w.method === "surf"
      ) {
        allowed = methods.has(w.method) && waterLocs.has(w.locationKey);
      }
      if (!allowed) {
        const extra = extraLocMethods.get(w.locationKey);
        if (extra?.has(w.method)) allowed = true;
      }
      if (!allowed) continue;
      addCandidate(w.pokemonId, {
        kind: "wild",
        locationName: w.locationName,
        method: w.method,
        rate: w.rate,
      });
    }

    // 2. Static encounters, gifts, trades, Game Corner prizes, and roamers
    const sectionStatics = new Set(def.staticLocations ?? []);
    for (const s of staticRows) {
      if (s.kind === "roaming") {
        if (!def.roamingUnlocked) continue;
        if (isKanto && s.pokemonId !== chosenFrlgRoamer) continue;
        if (game === "emerald" && s.pokemonId !== chosenEmeraldLati) continue;
        addCandidate(s.pokemonId, {
          kind: "static",
          staticKind: "roaming",
          locationName: isKanto ? "Kanto" : "Hoenn",
        });
        continue;
      }

      if (!s.locationKey || !sectionStatics.has(s.locationKey)) continue;

      // Filter branching choices & FRLG version-exclusive Game Corner prizes
      if (s.kind === "starter" && s.pokemonId !== chosenStarter) continue;

      if (
        s.locationKey === "MAP_RUSTBORO_CITY_DEVON_CORP_2F" &&
        s.pokemonId !== chosenFossil
      ) {
        continue;
      }

      if (
        s.locationKey === "MAP_CINNABAR_ISLAND_POKEMON_LAB_EXPERIMENT_ROOM" &&
        s.kind === "gift" &&
        (s.pokemonId === 138 || s.pokemonId === 140) &&
        s.pokemonId !== chosenFossil
      ) {
        continue;
      }

      if (
        s.locationKey === "MAP_SAFFRON_CITY_DOJO" &&
        s.pokemonId !== chosenDojo
      ) {
        continue;
      }

      if (s.locationKey === "MAP_CELADON_CITY_GAME_CORNER_PRIZE_ROOM") {
        // Scyther (123) is FireRed-only; Pinsir (127) is LeafGreen-only.
        if (game === "firered" && s.pokemonId === 127) continue;
        if (game === "leafgreen" && s.pokemonId === 123) continue;
      }

      addCandidate(s.pokemonId, {
        kind: "static",
        staticKind: s.kind,
        locationName: s.locationName ?? "",
      });
    }

    // Emerald Post-Game: second Hoenn fossil from Desert Underpass
    if (def.secondFossilUnlocked) {
      addCandidate(secondFossil, {
        kind: "static",
        staticKind: "gift",
        locationName: "Desert Underpass Fossil",
      });
    }

    // 3. Propagate single-cartridge evolutions & Day Care breeding until fixed point
    const isAvailable = (id: number) =>
      obtained.has(id) || newInSection.has(id);

    let changed = true;
    while (changed) {
      changed = false;

      // 3a. Forward evolutions
      for (const fromId of [...obtained, ...newInSection.keys()]) {
        const edges = data.evolutionsFrom.get(fromId);
        if (!edges) continue;
        const fromSpecies = data.speciesById.get(fromId);
        if (!fromSpecies) continue;

        for (const edge of edges) {
          if (isAvailable(edge.to)) continue;

          // Single-cartridge POC excludes all trade evolutions.
          if (edge.method === "trade" || edge.method === "trade-item") continue;
          // FRLG has no internal clock (no Espeon/Umbreon).
          if (
            isKanto &&
            (edge.method === "friendship-day" ||
              edge.method === "friendship-night")
          ) {
            continue;
          }
          // FRLG locks evolutions to #152+ until National Dex is obtained.
          if (isKanto && !nationalDexUnlocked && edge.to > 151) continue;
          // Beauty evolution requires the Lilycove Pokéblock Case.
          if (edge.method === "beauty" && !beautyUnlocked) continue;
          // Evolution stones must be unlocked.
          if (edge.method === "item") {
            if (edge.itemId === null || !stones.has(edge.itemId)) continue;
            // In FRLG before post-game breeding, you only have one Celadon Eevee.
            if (
              isKanto &&
              fromId === 133 &&
              !breedingUnlocked &&
              edge.to !== chosenEeveeEvo
            ) {
              continue;
            }
          }

          newInSection.set(edge.to, {
            kind: "evolve",
            fromId,
            fromName: fromSpecies.name,
            label: formatEvoLabel(edge),
          });
          changed = true;
        }
      }

      // 3b. Day Care breeding (unlocks baby / base pre-evolutions)
      if (breedingUnlocked) {
        const hasDitto = isAvailable(132);
        for (const curId of [...obtained, ...newInSection.keys()]) {
          const incoming = data.evolutionsTo.get(curId);
          if (!incoming) continue;
          const parentSpecies = data.speciesById.get(curId);
          if (!parentSpecies) continue;

          for (const edge of incoming) {
            const babyId = edge.from;
            if (isAvailable(babyId)) continue;
            // FRLG cannot hatch #152+ eggs before National Dex.
            if (isKanto && !nationalDexUnlocked && babyId > 151) continue;
            // Incense babies require Sea Incense (Azurill) or Lax Incense (Wynaut).
            const incense = INCENSE_BABIES[babyId];
            if (incense === "sea" && !seaIncense) continue;
            if (incense === "lax" && !laxIncense) continue;
            // Tyrogue comes from male-only Hitmonlee/Hitmonchan, so Ditto is required.
            if (babyId === 236 && !hasDitto) continue;

            newInSection.set(babyId, {
              kind: "breed",
              parentName: parentSpecies.name,
              note:
                incense === "sea"
                  ? "Sea Incense"
                  : incense === "lax"
                    ? "Lax Incense"
                    : babyId === 236
                      ? "with Ditto"
                      : undefined,
            });
            changed = true;
          }
        }
      }
    }

    // Commit this section's newly obtainable species into cumulative obtained set
    for (const id of newInSection.keys()) obtained.add(id);

    const missableMap = new Map<number, string>();
    const sectionMissables: (OakMissable & { name: string })[] = [];
    for (const m of def.missables ?? []) {
      if (!newInSection.has(m.pokemonId)) continue;
      const sp = data.speciesById.get(m.pokemonId);
      if (!sp) continue;
      missableMap.set(m.pokemonId, m.note);
      sectionMissables.push({ ...m, name: sp.name });
    }

    // Group section's new entries by evolution family root, base-first inside each family
    const byRoot = new Map<number, OakPokemonEntry[]>();
    for (const [id, source] of newInSection) {
      const sp = data.speciesById.get(id);
      if (!sp) continue;
      const root = data.rootOf.get(id) ?? id;
      const entry: OakPokemonEntry = {
        id: sp.id,
        name: sp.name,
        type1: sp.type1,
        type2: sp.type2,
        source,
        missableNote: missableMap.get(id) ?? null,
      };
      const list = byRoot.get(root);
      if (list) list.push(entry);
      else byRoot.set(root, [entry]);
    }

    // Order entries within each family: non-evolutions (wild/static/breed) first,
    // then evolutions ordered by distance from base (via simple topological pass).
    const families: OakFamilyGroup[] = [...byRoot.entries()]
      .sort(([a], [b]) => a - b)
      .map(([rootId, list]) => {
        const idsInGroup = new Set(list.map((e) => e.id));
        const depthCache = new Map<number, number>();
        const depth = (id: number, trail = new Set<number>()): number => {
          const hit = depthCache.get(id);
          if (hit !== undefined) return hit;
          if (trail.has(id)) return 0;
          trail.add(id);
          const parents = (data.evolutionsTo.get(id) ?? [])
            .map((e) => e.from)
            .filter((p) => idsInGroup.has(p));
          const d =
            parents.length === 0
              ? 0
              : 1 + Math.max(...parents.map((p) => depth(p, trail)));
          depthCache.set(id, d);
          return d;
        };
        const sorted = [...list].sort(
          (a, b) => depth(a.id) - depth(b.id) || a.id - b.id,
        );
        return { rootId, entries: sorted };
      });

    const newIds = families.flatMap((f) => f.entries.map((e) => e.id));

    resolvedSections.push({
      def,
      index: idx,
      families,
      newIds,
      cumulativeTotal: obtained.size,
      missables: sectionMissables,
    });
  }

  const plan: OakGamePlan = {
    game,
    sections: resolvedSections,
    totalObtainable: obtained.size,
  };
  data.plans.set(cacheKey, plan);
  return plan;
}

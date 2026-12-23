import { asc } from "drizzle-orm";

import { leagueFor, REGION, STARTERS } from "@/lib/league";

import { getTrainerTeams } from "./league-queries";
import { listPlaces, type Db } from "./queries";
import { evolution, pokemon, type Game, type PokemonType } from "./schema";

export type EvolutionNext = {
  id: number;
  name: string;
};

export type EvolutionGraph = {
  /** Maps every species id to its evolution family's canonical root id (for Dupes Clause). */
  familyOf: Map<number, number>;
  /** Direct next evolutions for a species (for 1-tap Evolve in Nuzlocke runs). */
  evolutionsOf: Map<number, EvolutionNext[]>;
};

const evolutionGraphCache = new WeakMap<Db, EvolutionGraph>();
const levelCapsCache = new WeakMap<Db, Map<Game, LevelCapMilestone[]>>();
const bossLevelCapsCache = new WeakMap<Db, Map<Game, BossLevelCap[]>>();

/**
 * Computes connected evolution families (for Dupes Clause) and direct next
 * evolutions (for evolving caught Pokémon) straight from `gen3.db`.
 */
export function getEvolutionGraph(db: Db): EvolutionGraph {
  const cached = evolutionGraphCache.get(db);
  if (cached) return cached;
  const species = db
    .select({ id: pokemon.id, name: pokemon.name })
    .from(pokemon)
    .orderBy(asc(pokemon.id))
    .all();
  const nameOf = new Map(species.map((s) => [s.id, s.name]));

  const edges = db
    .select({
      from: evolution.fromPokemonId,
      to: evolution.toPokemonId,
    })
    .from(evolution)
    .all();

  const parent = new Map<number, number>();
  for (const s of species) parent.set(s.id, s.id);
  const find = (x: number): number => {
    let root = x;
    while (parent.get(root) !== root) root = parent.get(root)!;
    let cur = x;
    while (cur !== root) {
      const next = parent.get(cur)!;
      parent.set(cur, root);
      cur = next;
    }
    return root;
  };
  const unite = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) return;
    // Always keep the lowest dex id as the canonical family root.
    if (ra < rb) parent.set(rb, ra);
    else parent.set(ra, rb);
  };

  const evolutionsOf = new Map<number, EvolutionNext[]>();
  for (const e of edges) {
    unite(e.from, e.to);
    const list = evolutionsOf.get(e.from) ?? [];
    if (!list.some((x) => x.id === e.to)) {
      list.push({ id: e.to, name: nameOf.get(e.to) ?? `#${e.to}` });
      evolutionsOf.set(e.from, list);
    }
  }

  const familyOf = new Map<number, number>();
  for (const s of species) familyOf.set(s.id, find(s.id));

  const graph = { familyOf, evolutionsOf };
  evolutionGraphCache.set(db, graph);
  return graph;
}

export type LevelCapMilestone = {
  /** Number of badges earned BEFORE this fight (0 = 1st Gym … 8 = League/E4). */
  badgeIndex: number;
  label: string;
  leaderName: string;
  place: string;
  type?: PokemonType;
  levelCap: number;
  /** Primary trainer key in `leagueFor(game)` so Nuzlocke can jump straight to this boss. */
  bossKey: string;
};

/**
 * Exact Hardcore Nuzlocke level caps for each Gym Leader and the Elite Four
 * / Champion in `game`, derived from each boss's highest-level Pokémon in gen3.db.
 */
export function getLevelCaps(db: Db, game: Game): LevelCapMilestone[] {
  let byGame = levelCapsCache.get(db);
  if (!byGame) {
    byGame = new Map();
    levelCapsCache.set(db, byGame);
  }
  const cached = byGame.get(game);
  if (cached) return cached;

  const sections = leagueFor(game);
  const gyms = sections.find((s) => s.kind === "gym")?.trainers ?? [];
  const elite = sections.find((s) => s.kind === "elite")?.trainers ?? [];
  const champion = sections.find((s) => s.kind === "champion")?.trainers ?? [];

  const keys = [
    ...gyms.flatMap((t) => t.variants[0]?.keys ?? []),
    ...elite.flatMap((t) => t.variants[0]?.keys ?? []),
    ...champion.flatMap((t) => t.variants[0]?.keys ?? []),
  ];
  const teams = getTrainerTeams(db, game, keys);

  const maxLevel = (trainerKeys: string[]) => {
    let highest = 0;
    let leaderName = "";
    for (const k of trainerKeys) {
      const t = teams.get(k);
      if (!t) continue;
      if (!leaderName) leaderName = t.name;
      for (const mon of t.team) {
        if (mon.level > highest) highest = mon.level;
      }
    }
    return { highest, leaderName };
  };

  const caps: LevelCapMilestone[] = gyms.map((g, i) => {
    const firstKeys = g.variants[0]?.keys ?? [];
    const { highest, leaderName } = maxLevel(firstKeys);
    return {
      badgeIndex: i,
      label: `Gym ${i + 1}`,
      leaderName: leaderName || g.place,
      place: g.place,
      type: g.type,
      levelCap: highest,
      bossKey: firstKeys[0] ?? "",
    };
  });

  // Standard Hardcore Nuzlocke rule: the Pokémon League cap is the 4th Elite
  // Four member's ace (so you enter the E4 without overleveling it).
  const lastElite = elite[elite.length - 1];
  if (lastElite) {
    const firstKeys = lastElite.variants[0]?.keys ?? [];
    const { highest, leaderName } = maxLevel(firstKeys);
    caps.push({
      badgeIndex: gyms.length,
      label: "Elite Four",
      leaderName: leaderName || "Elite Four",
      place: "Pokémon League",
      type: lastElite.type,
      levelCap: highest,
      bossKey: firstKeys[0] ?? "",
    });
  }

  const champ = champion[0];
  if (champ) {
    const firstKeys = champ.variants[0]?.keys ?? [];
    const { highest, leaderName } = maxLevel(firstKeys);
    caps.push({
      badgeIndex: gyms.length + 1,
      label: "Champion",
      leaderName: leaderName || "Champion",
      place: champ.place,
      type: champ.type,
      levelCap: highest,
      bossKey: firstKeys[0] ?? "",
    });
  }

  byGame.set(game, caps);
  return caps;
}

export type BossLevelCap = {
  kind: "rival" | "boss";
  name: string;
  place: string;
  levelCap: number;
  bossKey: string;
};

/**
 * Ace levels for major non-Gym Rival and Evil Team Boss/Admin battles in `game`,
 * derived from `leagueFor(game)` and `gen3.db`, so Hardcore Nuzlockers can plan
 * for mid-game difficulty spikes (e.g. Route 110 Rival, Maxie/Archie, Giovanni).
 */
export function getBossLevelCaps(db: Db, game: Game): BossLevelCap[] {
  let byGame = bossLevelCapsCache.get(db);
  if (!byGame) {
    byGame = new Map();
    bossLevelCapsCache.set(db, byGame);
  }
  const cached = byGame.get(game);
  if (cached) return cached;

  const sections = leagueFor(game).filter(
    (s) => s.kind === "rival" || s.kind === "boss",
  );
  const allKeys = sections.flatMap((s) =>
    s.trainers.flatMap((t) => t.variants.flatMap((v) => v.keys)),
  );
  const teams = getTrainerTeams(db, game, allKeys);
  const out: BossLevelCap[] = [];

  for (const section of sections) {
    const kind = section.kind as "rival" | "boss";
    for (const trainer of section.trainers) {
      const firstKeys = trainer.variants[0]?.keys ?? [];
      let highest = 0;
      let name = "";
      for (const variant of trainer.variants) {
        for (const k of variant.keys) {
          const team = teams.get(k);
          if (!team) continue;
          if (!name) name = team.name;
          for (const mon of team.team) {
            if (mon.level > highest) highest = mon.level;
          }
        }
      }
      if (highest > 0 && firstKeys[0]) {
        out.push({
          kind,
          name: name || trainer.place,
          place: trainer.place,
          levelCap: highest,
          bossKey: firstKeys[0],
        });
      }
    }
  }

  const sorted = out.sort((a, b) => a.levelCap - b.levelCap);
  byGame.set(game, sorted);
  return sorted;
}

export type NuzlockeLocation = {
  /** 0 for the Starter pick, otherwise `location.id` from gen3.db. */
  id: number;
  name: string;
  kind: "starter" | "route" | "town" | "other";
  /** pret MAPSEC_* constant for placing on the Town Map (null for Starter). */
  mapSection: string | null;
  pokemonIds: number[];
};

/** Every Nuzlocke encounter location in `game`, starting with the Starter. */
export function getNuzlockeLocations(db: Db, game: Game): NuzlockeLocation[] {
  const region = REGION[game];
  const starterLocation: NuzlockeLocation = {
    id: 0,
    name: "Starter",
    kind: "starter",
    mapSection: null,
    pokemonIds: [...STARTERS[region]],
  };
  const places = listPlaces(db, game).map((p) => ({
    id: p.id,
    name: p.name,
    kind: p.kind,
    mapSection: p.mapSection,
    pokemonIds: p.pokemonIds,
  }));
  return [starterLocation, ...places];
}

/** Places whose Pokémon is given to you, not caught. */
export const GIFT_KINDS: readonly NuzlockeLocation["kind"][] = ["starter"];

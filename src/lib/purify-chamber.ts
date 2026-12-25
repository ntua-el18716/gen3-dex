/**
 * Pokémon XD's Purify Chamber: nine Sets, each a Shadow Pokémon with up to
 * four others in a ring around it. The better the type matchups going round,
 * the faster its Heart Gauge empties.
 *
 * There's no decompilation of XD, so these rules are Bulbapedia's ("Purify
 * Chamber"): every 161 steps the gauge drops by
 *
 *   (base for the number in the ring + 6 per super effective matchup
 *    − 3 per resisted one, both doubled in a full ring)
 *   × 4/3 or 2/3 if the Shadow Pokémon is strong or weak against the one it faces
 *
 * Normal counts as super effective against itself and immunities as
 * resistances. How two types combine isn't stated there. Smogon's example of
 * a perfect ring (Poison/Flying → Fighting/Grass → Steel → Ice/Water) has
 * Steel beating Ice/Water, so one super effective pair of types is enough,
 * whatever the others do.
 */
import type { PokemonType } from "@/db/schema";

import type { TypeMatchup } from "./damage";

export const SET_COUNT = 9;
export const RING_SIZE = 4;
export const STEPS_PER_DROP = 161;
const BASE = [0, 10, 27, 49, 96] as const;

export type Typed = { type1: PokemonType; type2: PokemonType | null };
export type Matchup = "strong" | "neutral" | "weak";
export type Matcher = (attacker: Typed, defender: Typed) => Matchup;

const typesOf = (p: Typed) => (p.type2 ? [p.type1, p.type2] : [p.type1]);

/** The Chamber's own matchups, from the game's type chart. */
export function chamberMatcher(chart: readonly TypeMatchup[]): Matcher {
  const table = new Map(
    chart.map((m) => [`${m.attackingType}>${m.defendingType}`, m.multiplier]),
  );
  return (attacker, defender) => {
    let weak = false;
    for (const a of typesOf(attacker)) {
      for (const d of typesOf(defender)) {
        const multiplier =
          a === "normal" && d === "normal" ? 2 : (table.get(`${a}>${d}`) ?? 1);
        if (multiplier > 1) return "strong";
        if (multiplier < 1) weak = true;
      }
    }
    return weak ? "weak" : "neutral";
  };
}

/** Each ring Pokémon's matchup against the next one clockwise. */
export function ringMatchups(
  ring: readonly Typed[],
  match: Matcher,
): Matchup[] {
  if (ring.length < 2) return [];
  return ring.map((p, i) => match(p, ring[(i + 1) % ring.length]!));
}

/** How much the Heart Gauge drops every 161 steps. */
export function gaugeDrop(
  ring: readonly Typed[],
  /** The Shadow Pokémon's matchup against the one it faces. */
  facing: Matchup,
  match: Matcher,
): number {
  const points = ringMatchups(ring, match).reduce(
    (sum, m) => sum + (m === "strong" ? 6 : m === "weak" ? -3 : 0),
    0,
  );
  const doubled = ring.length === RING_SIZE ? points * 2 : points;
  const total = (BASE[ring.length] ?? 0) + doubled;
  const thirds = facing === "strong" ? 4 : facing === "weak" ? 2 : 3;
  return Math.floor((total * thirds) / 3);
}

/** The one in the ring the Shadow Pokémon should face: its best matchup. */
export function bestFacing(
  shadow: Typed,
  ring: readonly Typed[],
  match: Matcher,
): { index: number; matchup: Matchup } | null {
  let best: { index: number; matchup: Matchup } | null = null;
  const rank = { strong: 2, neutral: 1, weak: 0 };
  ring.forEach((p, index) => {
    const matchup = match(shadow, p);
    if (!best || rank[matchup] > rank[best.matchup]) best = { index, matchup };
  });
  return best;
}

/** Steps until a full Heart Gauge is empty. */
export function stepsToPurify(heartGauge: number, drop: number): number | null {
  if (drop <= 0) return null;
  return Math.ceil(heartGauge / drop) * STEPS_PER_DROP;
}

/** A full ring where everyone beats the next: the fastest kind of Set. */
export function isPerfectRing(ring: readonly Typed[], match: Matcher): boolean {
  return (
    ring.length === RING_SIZE &&
    ringMatchups(ring, match).every((m) => m === "strong")
  );
}

const sharesType = (a: Typed, b: Typed) =>
  typesOf(a).some((t) => typesOf(b).includes(t));

/**
 * The best ring of four from the Pokémon given (one of each pair of types is
 * enough to look at; it can be used more than once only if it's listed more
 * than once). Between equally fast rings, one that shares fewer types with the
 * Shadow Pokémon wins: sharing one is said to cost a bar of flow.
 */
export function suggestRing<T extends Typed & { id: number }>(
  shadow: Typed,
  candidates: readonly T[],
  match: Matcher,
): T[] | null {
  const byTypes = new Map<string, T>();
  for (const c of candidates) {
    const key = typesOf(c).sort().join("/");
    if (!byTypes.has(key)) byTypes.set(key, c);
  }
  const pool = [...byTypes.values()];
  if (pool.length < RING_SIZE) return null;

  const POINTS = { strong: 6, neutral: 0, weak: -3 };
  const next = pool.map((a) => pool.map((b) => POINTS[match(a, b)]));
  const facing = pool.map((p) => match(shadow, p));
  const shared = pool.map((p) => (sharesType(shadow, p) ? 1 : 0));

  let best: number[] | null = null;
  let bestScore = -Infinity;
  const ring: number[] = [];
  const finish = (points: number, overlap: number) => {
    const total = points + next[ring[3]!]![ring[0]!]!;
    const matchups = ring.map((i) => facing[i]!);
    const thirds = matchups.includes("strong")
      ? 4
      : matchups.includes("neutral")
        ? 3
        : 2;
    const score = (BASE[4] + total * 2) * thirds - overlap;
    if (score > bestScore) {
      bestScore = score;
      best = [...ring];
    }
  };
  const extend = (points: number, overlap: number) => {
    if (ring.length === RING_SIZE) return finish(points, overlap);
    const left = RING_SIZE - ring.length + 1;
    // Even with only strong matchups from here it couldn't win.
    if ((BASE[4] + (points + 6 * left) * 2) * 4 - overlap <= bestScore) return;
    for (let i = 0; i < pool.length; i++) {
      // A ring reads the same from any start: begin with its lowest number.
      if (i <= ring[0]! || ring.includes(i)) continue;
      const add = next[ring.at(-1)!]![i]!;
      ring.push(i);
      extend(points + add, overlap + shared[i]!);
      ring.pop();
    }
  };
  for (let i = 0; i < pool.length; i++) {
    ring.push(i);
    extend(0, shared[i]!);
    ring.pop();
  }
  return best && (best as number[]).map((i) => pool[i]!);
}

/** One Set as the user plans it: species by National Dex number. */
export type ChamberSet = {
  shadowId: number | null;
  /** Clockwise. */
  ring: (number | null)[];
};
export type ChamberState = ChamberSet[];

const emptySet = (): ChamberSet => ({
  shadowId: null,
  ring: Array<null>(RING_SIZE).fill(null),
});

export function emptyChamber(): ChamberState {
  return Array.from({ length: SET_COUNT }, emptySet);
}

export function withSet(
  state: ChamberState,
  index: number,
  patch: Partial<ChamberSet>,
): ChamberState {
  return state.map((s, i) => (i === index ? { ...s, ...patch } : s));
}

export function withRingSlot(
  state: ChamberState,
  index: number,
  slot: number,
  pokemonId: number | null,
): ChamberState {
  const ring = state[index]?.ring.map((p, i) => (i === slot ? pokemonId : p));
  return ring ? withSet(state, index, { ring }) : state;
}

export function serializeChamber(state: ChamberState): string {
  return JSON.stringify(state);
}

/** Reads saved data; anything malformed becomes an empty place. */
export function parseChamber(raw: string | null): ChamberState {
  const state = emptyChamber();
  if (!raw) return state;
  const species = (value: unknown) =>
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 386
      ? value
      : null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return state;
    return state.map((_, i) => {
      const saved = parsed[i] as Partial<ChamberSet> | null | undefined;
      const ring: unknown = saved?.ring;
      return {
        shadowId: species(saved?.shadowId),
        ring: Array.from({ length: RING_SIZE }, (_, slot) =>
          species(Array.isArray(ring) ? ring[slot] : null),
        ),
      };
    });
  } catch {
    return state;
  }
}

/** What a planned Set does, for the screens. */
export function describeSet<T extends Typed>(
  set: ChamberSet,
  species: ReadonlyMap<number, T>,
  shadows: ReadonlyMap<number, { heartGauge: number }>,
  match: Matcher,
) {
  // Empty places don't break the circle: the ring closes over them.
  const filled = set.ring.flatMap((id, slot) => {
    const pokemon = id === null ? undefined : species.get(id);
    return pokemon ? [{ slot, pokemon }] : [];
  });
  const ring = filled.map((f) => f.pokemon);
  const shadow = set.shadowId === null ? undefined : species.get(set.shadowId);
  const facing = shadow ? bestFacing(shadow, ring, match) : null;
  const drop = gaugeDrop(ring, facing?.matchup ?? "neutral", match);
  const heartGauge =
    set.shadowId === null ? undefined : shadows.get(set.shadowId)?.heartGauge;
  const matchups = ringMatchups(ring, match);
  return {
    shadow,
    ring,
    /** Per place in the ring: its matchup against the next one, if any. */
    matchups: set.ring.map((_, slot) => {
      const at = filled.findIndex((f) => f.slot === slot);
      return at < 0 ? null : (matchups[at] ?? null);
    }),
    /** The place the Shadow Pokémon should face. */
    facingSlot: facing ? (filled[facing.index]?.slot ?? null) : null,
    facing: facing?.matchup ?? null,
    drop,
    perfect: isPerfectRing(ring, match),
    /** From a full Heart Gauge. */
    steps: heartGauge === undefined ? null : stepsToPurify(heartGauge, drop),
  };
}

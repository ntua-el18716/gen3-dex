import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { eq } from "drizzle-orm";
import { existsSync } from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import { REGION } from "@/lib/league";
import { DEFAULT_OAK_CHOICES, getOakSections } from "@/lib/oak-challenge";

import { getOakGamePlan } from "./oak-queries";
import { getObtainablePokemonIds } from "./queries";
import { GAMES, location } from "./schema";
import * as schema from "./schema";

const DB_PATH = path.resolve("assets/db/gen3.db");

const TRADE_EVOLUTIONS = [
  65, // Alakazam
  68, // Machamp
  76, // Golem
  94, // Gengar
  186, // Politoed
  199, // Slowking
  208, // Steelix
  212, // Scizor
  230, // Kingdra
  233, // Porygon2
  367, // Huntail
  368, // Gorebyss
];

const EVENT_ONLY = [151, 249, 250, 251, 385, 386];

describe.skipIf(!existsSync(DB_PATH))("Professor Oak Challenge queries", () => {
  const sqlite = new Database(DB_PATH, { readonly: true });
  const db = drizzle(sqlite, { schema });
  afterAll(() => sqlite.close());

  it.each(GAMES)("every listed location key exists in %s", (game) => {
    const region = REGION[game];
    const knownKeys = new Set(
      db
        .select({ key: location.key })
        .from(location)
        .where(eq(location.region, region))
        .all()
        .map((r) => r.key),
    );
    const missing: string[] = [];
    for (const sec of getOakSections(game)) {
      for (const key of [
        ...(sec.grassLocations ?? []),
        ...(sec.waterLocations ?? []),
        ...(sec.rockSmashLocations ?? []),
        ...(sec.staticLocations ?? []),
        ...(sec.extraEncounters ?? []).map((e) => e.key),
      ]) {
        if (!knownKeys.has(key)) missing.push(`${sec.id}:${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it.each(GAMES)(
    "has no duplicate species, trade evos, or event legendaries in %s",
    (game) => {
      const plan = getOakGamePlan(db, game, DEFAULT_OAK_CHOICES);
      const seen = new Set<number>();
      for (const sec of plan.sections) {
        for (const id of sec.newIds) {
          expect(seen.has(id), `${game} duplicate #${id}`).toBe(false);
          seen.add(id);
        }
        expect(sec.cumulativeTotal).toBe(seen.size);
      }
      expect(plan.totalObtainable).toBe(seen.size);
      expect(plan.totalObtainable).toBeGreaterThan(130);

      for (const tradeId of TRADE_EVOLUTIONS) {
        expect(
          seen.has(tradeId),
          `${game} should exclude trade #${tradeId}`,
        ).toBe(false);
      }
      for (const eventId of EVENT_ONLY) {
        expect(
          seen.has(eventId),
          `${game} should exclude event #${eventId}`,
        ).toBe(false);
      }
    },
  );

  it("enforces FireRed & LeafGreen cartridge rules (National Dex lock, version exclusives, breeding, roamer)", () => {
    const fr = getOakGamePlan(db, "firered", {
      ...DEFAULT_OAK_CHOICES,
      starter: "fire",
      fossil: "first",
      dojo: "hitmonlee",
      eevee: "jolteon",
    });
    const lg = getOakGamePlan(db, "leafgreen", {
      ...DEFAULT_OAK_CHOICES,
      starter: "grass",
      fossil: "second",
      dojo: "hitmonchan",
      eevee: "flareon",
    });

    const frAll = new Set(fr.sections.flatMap((s) => s.newIds));
    const lgAll = new Set(lg.sections.flatMap((s) => s.newIds));

    // Version exclusives (Game Corner Scyther vs Pinsir)
    expect(frAll.has(123)).toBe(true); // Scyther
    expect(frAll.has(127)).toBe(false); // Pinsir
    expect(lgAll.has(127)).toBe(true); // Pinsir
    expect(lgAll.has(123)).toBe(false); // Scyther

    // No RTC (Espeon/Umbreon) and no Sea/Lax Incense (Azurill/Wynaut) in FRLG
    for (const impossible of [196, 197, 298, 360]) {
      expect(frAll.has(impossible)).toBe(false);
      expect(lgAll.has(impossible)).toBe(false);
    }

    // No #152+ Pokémon before Post-Game National Dex
    for (const sec of fr.sections.filter((s) => s.def.id !== "post-game")) {
      expect(sec.newIds.filter((id) => id > 151)).toEqual([]);
    }

    // Post-Game unlocks Crobat, Blissey, Bellossom, Tyrogue -> all 3 Hitmons, and other 2 Eeveelutions
    const frPost = new Set(fr.sections.at(-1)!.newIds);
    expect(frPost.has(169)).toBe(true); // Crobat
    expect(frPost.has(182)).toBe(true); // Bellossom
    expect(frPost.has(242)).toBe(true); // Blissey
    expect(frPost.has(236)).toBe(true); // Tyrogue
    expect(frPost.has(107)).toBe(true); // Hitmonchan (via Tyrogue)
    expect(frPost.has(237)).toBe(true); // Hitmontop (via Tyrogue)
    expect(frPost.has(134)).toBe(true); // Vaporeon (bred Eevee)
    expect(frPost.has(136)).toBe(true); // Flareon (bred Eevee)
    expect(frPost.has(245)).toBe(true); // Suicune (Charmander roamer)
    expect(frPost.has(243)).toBe(false);
    expect(frPost.has(244)).toBe(false);

    // LeafGreen with Bulbasaur gets Entei (244)
    const lgPost = new Set(lg.sections.at(-1)!.newIds);
    expect(lgPost.has(244)).toBe(true);
    expect(lgPost.has(245)).toBe(false);
  });

  it("enforces Hoenn cartridge rules (Rustboro trade, fossils, Feebas/Milotic, Rayquaza, Bagon)", () => {
    const em = getOakGamePlan(db, "emerald", {
      ...DEFAULT_OAK_CHOICES,
      starter: "water",
      fossil: "first",
      latis: "latios",
    });
    const ru = getOakGamePlan(db, "ruby", {
      ...DEFAULT_OAK_CHOICES,
      starter: "fire",
      fossil: "first",
    });
    const sa = getOakGamePlan(db, "sapphire", {
      ...DEFAULT_OAK_CHOICES,
      starter: "grass",
      fossil: "second",
    });

    // Section 1 trades
    const emS1 = new Set(em.sections[0]!.newIds);
    expect(emS1.has(273)).toBe(true); // Seedot
    expect(emS1.has(274)).toBe(true); // Nuzleaf
    expect(emS1.has(275)).toBe(false); // Shiftry waits for Leaf Stone!

    const ruS1 = new Set(ru.sections[0]!.newIds);
    expect(ruS1.has(296)).toBe(true); // Makuhita trade
    expect(ruS1.has(297)).toBe(true); // Hariyama

    // Emerald gets second fossil in Post-Game; Ruby/Sapphire only get chosen fossil
    const emAll = new Set(em.sections.flatMap((s) => s.newIds));
    const ruAll = new Set(ru.sections.flatMap((s) => s.newIds));
    const saAll = new Set(sa.sections.flatMap((s) => s.newIds));
    expect(emAll.has(345) && emAll.has(347)).toBe(true);
    expect(ruAll.has(345) && !ruAll.has(347)).toBe(true);
    expect(!saAll.has(345) && saAll.has(347)).toBe(true);

    // Feebas & Milotic unlock in Pre-Badge 7 (Surf + Pokéblock Case)
    const emSurf = new Set(
      em.sections.find((s) => s.def.id === "pre-badge-7")!.newIds,
    );
    expect(emSurf.has(349) && emSurf.has(350)).toBe(true);

    // Emerald gets Rayquaza before Badge 8, and Kyogre+Groudon+chosen Latios in Post-Game
    const emB8 = new Set(
      em.sections.find((s) => s.def.id === "pre-badge-8")!.newIds,
    );
    const emPost = new Set(
      em.sections.find((s) => s.def.id === "post-game")!.newIds,
    );
    expect(emB8.has(384)).toBe(true);
    expect(emPost.has(382) && emPost.has(383) && emPost.has(381)).toBe(true);
    expect(emPost.has(380)).toBe(false);

    // Bagon -> Salamence unlock in Pre-Elite Four
    const emE4 = new Set(
      em.sections.find((s) => s.def.id === "pre-e4")!.newIds,
    );
    expect(emE4.has(371) && emE4.has(373)).toBe(true);
  });

  it.each(GAMES)(
    "covers every non-event, non-trade single-cartridge Pokémon in %s across choices",
    (game) => {
      const union = new Set<number>();
      for (const starter of ["grass", "fire", "water"] as const) {
        for (const fossil of ["first", "second"] as const) {
          for (const latis of ["latias", "latios"] as const) {
            const plan = getOakGamePlan(db, game, {
              ...DEFAULT_OAK_CHOICES,
              starter,
              fossil,
              latis,
            });
            for (const s of plan.sections) {
              for (const id of s.newIds) union.add(id);
            }
          }
        }
      }

      const excluded = new Set<number>([
        ...TRADE_EVOLUTIONS,
        ...EVENT_ONLY,
        // Eon Ticket Southern Island opposite Lati in R/S
        ...(game === "ruby" ? [380] : game === "sapphire" ? [381] : []),
        // Emerald Johto starters require completing Hoenn Dex (needs trading)
        ...(game === "emerald"
          ? [152, 153, 154, 155, 156, 157, 158, 159, 160]
          : []),
        // FRLG has no RTC (Espeon/Umbreon), no Sea/Lax Incense (Azurill/Wynaut),
        // and Game Corner Pinsir/Scyther are version-exclusive
        ...(game === "firered" ? [127, 196, 197, 298, 360] : []),
        ...(game === "leafgreen" ? [123, 196, 197, 298, 360] : []),
      ]);

      const obtainable = getObtainablePokemonIds(db, game);
      const missed = [...obtainable].filter(
        (id) => !union.has(id) && !excluded.has(id),
      );
      expect(missed).toEqual([]);
    },
  );
});

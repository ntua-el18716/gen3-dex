import Database from "better-sqlite3";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { existsSync } from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import { formatFatherLearn, sharesEggGroup, SMEARGLE_ID } from "@/lib/breeding";

import {
  getBreedableGoalIds,
  getBreedingGoalMeta,
  getEggMoveBreeding,
  listEggGroupCatalog,
  listEggMoveSpecies,
} from "./breeding-queries";
import * as schema from "./schema";

const DB_PATH = path.resolve("assets/db/gen3.db");

describe.skipIf(!existsSync(DB_PATH))("breeding-queries", () => {
  const sqlite = new Database(DB_PATH, { readonly: true });
  const db = drizzle(sqlite, { schema });
  afterAll(() => sqlite.close());

  const moveIdByName = (name: string) => {
    const row = db
      .select({ id: schema.move.id })
      .from(schema.move)
      .where(eq(schema.move.name, name))
      .get();
    if (!row) throw new Error(`Unknown move ${name}`);
    return row.id;
  };

  it("finds direct fathers for Charmander + Dragon Dance and collapses evolution lines", () => {
    const plan = getEggMoveBreeding(
      db,
      4,
      moveIdByName("Dragon Dance"),
      "emerald",
    )!;
    expect(plan).not.toBeNull();
    expect(plan.impossible).toBe(false);
    expect(plan.mother.eggSpecies.name).toBe("Charmander");
    const names = plan.directFathers.map((f) => f.species.name);
    expect(names).toContain("Horsea");
    expect(names).toContain("Altaria");
    expect(names).toContain("Gyarados");
    // Seadra and Kingdra are collapsed into Horsea.
    expect(names).not.toContain("Seadra");
    expect(names).not.toContain("Kingdra");
    const horsea = plan.directFathers.find((f) => f.species.name === "Horsea")!;
    expect(formatFatherLearn(horsea.learn)).toBe("Lv 50");
  });

  it("resolves evolved Pokémon to their egg species (Charizard -> Charmander)", () => {
    const plan = getEggMoveBreeding(
      db,
      6,
      moveIdByName("Dragon Dance"),
      "emerald",
    )!;
    expect(plan.target.name).toBe("Charizard");
    expect(plan.mother.eggSpecies.name).toBe("Charmander");
    expect(plan.mother.mothers.map((m) => m.name)).toEqual([
      "Charmander",
      "Charmeleon",
      "Charizard",
    ]);
  });

  it("distinguishes Azurill (Sea Incense) vs Marill (no Sea Incense) egg moves on Azumarill", () => {
    const encore = getEggMoveBreeding(
      db,
      184,
      moveIdByName("Encore"),
      "emerald",
    )!;
    expect(encore.mother.eggSpecies.name).toBe("Azurill");
    expect(encore.mother.incense).toBe("Sea Incense");
    expect(encore.mother.mothers.map((m) => m.name)).toEqual([
      "Marill",
      "Azumarill",
    ]);

    const bellyDrum = getEggMoveBreeding(
      db,
      184,
      moveIdByName("Belly Drum"),
      "emerald",
    )!;
    expect(bellyDrum.mother.eggSpecies.name).toBe("Marill");
    expect(bellyDrum.mother.incense).toBeNull();
    expect(bellyDrum.mother.note).toContain("without Sea Incense");
  });

  it("handles special gender-split mothers (Nidoran♂ from Nidoran♀, Volbeat from Illumise)", () => {
    const nido = getEggMoveBreeding(
      db,
      32,
      moveIdByName("Amnesia"),
      "emerald",
    )!;
    expect(nido.mother.mothers.map((m) => m.name)).toEqual(["Nidoran♀"]);
    expect(nido.directFathers.length).toBeGreaterThan(0);

    const volbeat = getEggMoveBreeding(
      db,
      313,
      moveIdByName("Baton Pass"),
      "emerald",
    )!;
    expect(volbeat.mother.mothers.map((m) => m.name)).toEqual(["Illumise"]);
    expect(volbeat.directFathers.map((f) => f.species.name)).toContain(
      "Ninjask",
    );
  });

  it("handles Tyrogue's all-male Ditto breeding and flags Helping Hand as impossible", () => {
    const rapidSpin = getEggMoveBreeding(
      db,
      236,
      moveIdByName("Rapid Spin"),
      "emerald",
    )!;
    expect(rapidSpin.mother.dittoOnly).toBe(true);
    expect(rapidSpin.directFathers.map((f) => f.species.name)).toEqual([
      "Hitmontop",
    ]);
    expect(rapidSpin.impossible).toBe(false);

    const helpingHand = getEggMoveBreeding(
      db,
      236,
      moveIdByName("Helping Hand"),
      "emerald",
    )!;
    expect(helpingHand.impossible).toBe(true);
    expect(helpingHand.otherGames).toEqual([]);
  });

  it("finds multi-step non-Smeargle chains (e.g. Exeggcute + AncientPower, Smoochum + Wish)", () => {
    const ancientPower = getEggMoveBreeding(
      db,
      102,
      moveIdByName("AncientPower"),
      "emerald",
    )!;
    expect(ancientPower.directFathers).toEqual([]);
    expect(ancientPower.chains.length).toBeGreaterThan(0);
    expect(ancientPower.chains[0]!.steps).toHaveLength(3);
    expect(ancientPower.chains[0]!.usesSmeargle).toBe(false);

    const smoochumWish = getEggMoveBreeding(
      db,
      238,
      moveIdByName("Wish"),
      "emerald",
    )!;
    expect(smoochumWish.mother.mothers.map((m) => m.name)).toEqual(["Jynx"]);
    expect(smoochumWish.chains.length).toBeGreaterThan(0);
    expect(smoochumWish.chains[0]!.steps).toHaveLength(3);
  });

  it("handles Smeargle-only direct moves without redundant chains, and Smeargle chains when required", () => {
    const meditate = getEggMoveBreeding(
      db,
      56,
      moveIdByName("Meditate"),
      "emerald",
    )!;
    expect(meditate.directFathers).toEqual([]);
    expect(meditate.smeargleFather?.species.id).toBe(SMEARGLE_ID);
    expect(meditate.chains).toEqual([]);
    expect(meditate.impossible).toBe(false);

    const icicleSpear = getEggMoveBreeding(
      db,
      90,
      moveIdByName("Icicle Spear"),
      "emerald",
    )!;
    expect(icicleSpear.directFathers).toEqual([]);
    expect(icicleSpear.smeargleFather).toBeNull();
    expect(icicleSpear.chains.length).toBeGreaterThan(0);
    expect(icicleSpear.chains[0]!.usesSmeargle).toBe(true);
    expect(icicleSpear.chains[0]!.steps[0]!.father.id).toBe(SMEARGLE_ID);
  });

  it("reports cross-game availability for Ruby Move Tutor egg moves", () => {
    const ruby = getEggMoveBreeding(
      db,
      69,
      moveIdByName("Swords Dance"),
      "ruby",
    )!;
    expect(ruby.impossible).toBe(true);
    expect(ruby.otherGames).toEqual(["emerald", "firered", "leafgreen"]);

    const emerald = getEggMoveBreeding(
      db,
      69,
      moveIdByName("Swords Dance"),
      "emerald",
    )!;
    expect(emerald.impossible).toBe(false);
    expect(emerald.directFathers.length).toBeGreaterThan(0);
  });

  it("returns null when a move is not an egg move of that line", () => {
    expect(
      getEggMoveBreeding(db, 25, moveIdByName("Thunderbolt"), "emerald"),
    ).toBeNull();
  });

  it(
    "produces valid compatible steps for every single egg move in Emerald",
    { timeout: 15000 },
    () => {
      const rows = db
        .select({
          pokemonId: schema.learnset.pokemonId,
          moveId: schema.learnset.moveId,
        })
        .from(schema.learnset)
        .where(
          and(
            eq(schema.learnset.method, "egg"),
            eq(schema.learnset.game, "emerald"),
          ),
        )
        .all();

      for (const r of rows) {
        const plan = getEggMoveBreeding(db, r.pokemonId, r.moveId, "emerald")!;
        expect(plan).not.toBeNull();
        for (const chain of plan.chains) {
          for (const step of chain.steps) {
            expect(sharesEggGroup(step.father, step.mother)).toBe(true);
          }
          expect(chain.steps.at(-1)!.hatches.id).toBe(
            plan.mother.eggSpecies.id,
          );
        }
      }
      expect(rows.length).toBeGreaterThan(900);
    },
  );

  it("lists egg move species including evolved forms and all 15 egg groups", () => {
    const emeraldEggMoves = listEggMoveSpecies(db, "emerald");
    // Salamence (#373) inherits Bagon's Dragon Dance egg move.
    const salamence = emeraldEggMoves.find((e) => e.id === 373);
    expect(salamence).toBeDefined();
    expect(salamence!.moves.some((m) => m.name === "Dragon Dance")).toBe(true);

    const catalog = listEggGroupCatalog(db);
    expect(catalog).toHaveLength(15);
    const dragon = catalog.find((c) => c.group === "dragon")!;
    expect(dragon.members.some((m) => m.name === "Salamence")).toBe(true);
    expect(dragon.bridgeCount).toBeGreaterThan(0);
  });

  it("resolves breeding goal metadata for Frontier sweepers, baby incense, genderless, and legendaries", () => {
    const salamence = getBreedingGoalMeta(db, 373, "emerald")!;
    expect(salamence.canBreed).toBe(true);
    expect(salamence.dittoOnly).toBe(false);
    expect(salamence.eggSpecies.name).toBe("Bagon");
    expect(salamence.lineIds).toEqual(expect.arrayContaining([371, 372, 373]));
    expect(salamence.eggGroups).toEqual(["dragon"]);
    expect(salamence.incense).toBeNull();
    expect(salamence.eggMoves.some((m) => m.name === "Dragon Dance")).toBe(
      true,
    );
    expect(salamence.partners[0]?.name).toBe("Ditto");
    expect(salamence.partners.some((p) => p.name === "Gyarados")).toBe(true);

    const azurill = getBreedingGoalMeta(db, 298, "emerald")!;
    expect(azurill.canBreed).toBe(true);
    expect(azurill.eggSpecies.name).toBe("Azurill");
    expect(azurill.incense).toBe("Sea Incense");

    const azumarill = getBreedingGoalMeta(db, 184, "emerald")!;
    expect(azumarill.eggSpecies.name).toBe("Marill");
    expect(azumarill.incense).toBeNull();

    const metagross = getBreedingGoalMeta(db, 376, "emerald")!;
    expect(metagross.canBreed).toBe(true);
    expect(metagross.dittoOnly).toBe(true);
    expect(metagross.eggSpecies.name).toBe("Beldum");
    expect(metagross.partners.map((p) => p.name)).toEqual(["Ditto"]);

    const rayquaza = getBreedingGoalMeta(db, 384, "emerald")!;
    expect(rayquaza.canBreed).toBe(false);
    expect(rayquaza.partners).toEqual([]);

    // Nidorina/Nidoqueen are Undiscovered themselves, but breed via Nidoran♀.
    const nidoqueen = getBreedingGoalMeta(db, 31, "emerald")!;
    expect(nidoqueen.canBreed).toBe(true);
    expect(nidoqueen.dittoOnly).toBe(false);
    expect(nidoqueen.eggSpecies.name).toBe("Nidoran♀");
    expect(nidoqueen.eggGroups).toEqual(["monster", "field"]);
    expect(nidoqueen.parentNote).toContain("Nidoran♀");

    // Nidoking can breed via Nidoran♀ (Monster/Field) as well as Ditto.
    const nidoking = getBreedingGoalMeta(db, 34, "emerald")!;
    expect(nidoking.canBreed).toBe(true);
    expect(nidoking.dittoOnly).toBe(false);
    expect(nidoking.eggSpecies.name).toBe("Nidoran♂");
    expect(nidoking.partners.length).toBeGreaterThan(1);

    // Shedinja comes from breeding Nincada (Bug group, not Mineral Ditto-only).
    const shedinja = getBreedingGoalMeta(db, 292, "emerald")!;
    expect(shedinja.canBreed).toBe(true);
    expect(shedinja.dittoOnly).toBe(false);
    expect(shedinja.eggSpecies.name).toBe("Nincada");
    expect(shedinja.eggGroups).toEqual(["bug"]);

    const breedable = getBreedableGoalIds(db);
    expect(breedable.has(31)).toBe(true); // Nidoqueen
    expect(breedable.has(292)).toBe(true); // Shedinja
    expect(breedable.has(132)).toBe(false); // Ditto
    expect(breedable.has(201)).toBe(false); // Unown
    expect(breedable.has(384)).toBe(false); // Rayquaza
  });
});

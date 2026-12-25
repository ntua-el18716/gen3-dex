import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { existsSync } from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import { listOrreTeams } from "./orre-queries";
import * as schema from "./schema";

const DB_PATH = path.resolve("assets/db/gen3.db");

describe.skipIf(!existsSync(DB_PATH))("GameCube teams", () => {
  const sqlite = new Database(DB_PATH, { readonly: true });
  const db = drizzle(sqlite, { schema });
  afterAll(() => sqlite.close());

  const colosseum = listOrreTeams(db, "colosseum");
  const xd = listOrreTeams(db, "xd");
  const line = (t: (typeof xd)[number] | undefined) =>
    t?.team.map((m) => `${m.name} ${m.level}`);

  it("has every Mt. Battle, led by an Area Leader every tenth battle", () => {
    for (const teams of [colosseum, xd]) {
      const mt = teams.filter((t) => t.section === "mt-battle");
      expect(mt.map((t) => t.battle)).toEqual(
        Array.from({ length: 100 }, (_, i) => i + 1),
      );
      const leaders = mt.filter((t) => t.trainerClass === "Area Leader");
      expect(leaders.map((t) => t.battle)).toEqual([
        10, 20, 30, 40, 50, 60, 70, 80, 90,
      ]);
      expect(mt.at(-1)?.trainerClass).toBe("Mt. Btlmaster");
    }
  });

  it("reads a boss's team in full", () => {
    const venus = colosseum.find((t) => t.trainerName === "Venus")!;
    expect(venus).toMatchObject({ section: "story", place: "The Under" });
    expect(line(venus)).toEqual([
      "Suicune 40",
      "Delcatty 45",
      "Vileplume 44",
      "Banette 45",
      "Steelix 45",
    ]);
    expect(venus.team[0]?.shadow?.moves).toEqual(["Shadow Rush"]);
    expect(venus.team[1]?.shadow).toBeNull();
    expect(venus.team[1]?.moves).toHaveLength(4);
  });

  it("swaps a snagged Shadow Pokémon for another", () => {
    const [before, after] = colosseum.filter(
      (t) => t.trainerName === "Nascour",
    );
    expect([before?.variant, after?.variant]).toEqual([
      "Not snagged yet",
      "Once snagged",
    ]);
    expect(before?.team[0]).toMatchObject({ name: "Metagross" });
    expect(before?.team[0]?.shadow).not.toBeNull();
    expect(after?.team[0]).toMatchObject({ name: "Alakazam", shadow: null });
  });

  it("only calls a team snagged when no Shadow Pokémon is left in it", () => {
    for (const t of [...colosseum, ...xd]) {
      const shadows = t.team.filter((m) => m.shadow).length;
      if (t.variant === "Once snagged" || t.variant === "All snagged")
        expect(shadows, t.trainerName).toBe(0);
      if (t.variant === "Not snagged yet")
        expect(shadows, t.trainerName).toBe(1);
      if (t.section === "mt-battle") expect(shadows).toBe(0);
    }
  });

  it("gives XD's Shadow Pokémon their level in battle and once caught", () => {
    const greevil = xd.filter((t) => t.trainerName === "Greevil");
    expect(greevil.map((t) => t.team.length)).toEqual([1, 6, 6]);
    expect(greevil[0]?.team[0]).toMatchObject({
      name: "Lugia",
      level: 53,
      shadow: { level: 50 },
    });
    expect(greevil[1]?.team.every((m) => m.shadow)).toBe(true);
  });
});

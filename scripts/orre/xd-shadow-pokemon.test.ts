import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { XD_PLACES } from "./places";
import { readDeck, readXdFolder, type XdShadowFile } from "./xd-shadow-pokemon";

const facts = JSON.parse(
  readFileSync(path.resolve("scripts/orre/xd-us.json"), "utf8"),
) as XdShadowFile;

describe("readDeck", () => {
  const deck = (size: number) => {
    const data = Buffer.alloc(16 + 20);
    data.write("DECK", 0, "latin1");
    data.write("DDPK", 16, "latin1");
    data.writeUInt32BE(size, 20);
    data.writeUInt32BE(1, 24);
    data.writeUInt32BE(0xcafe, 32);
    return data;
  };

  it("finds a section by its tag", () => {
    const { count, data } = readDeck(deck(20))("DDPK");
    expect(count).toBe(1);
    expect(data.readUInt32BE(0)).toBe(0xcafe);
    expect(() => readDeck(deck(20))("DTNR")).toThrow("DTNR");
  });

  it("rejects other files and sections that run past the end", () => {
    expect(() => readDeck(Buffer.alloc(32))).toThrow("Not a deck");
    expect(() => readDeck(deck(400))).toThrow("Bad deck section");
    expect(() => readDeck(deck(0))).toThrow("Bad deck section");
  });
});

describe("the committed XD facts", () => {
  it("have 83 different Pokémon, each with a trainer and a place", () => {
    const keys = facts.shadows.map((s) => s.pokemon);
    expect(new Set(keys).size).toBe(83);
    expect(Object.keys(XD_PLACES).sort()).toEqual([...keys].sort());
    for (const s of facts.shadows)
      expect(s.battles.length, s.pokemon).toBeGreaterThan(0);
  });

  it("get Shadow Lugia right", () => {
    expect(
      facts.shadows.find((s) => s.pokemon === "SPECIES_LUGIA"),
    ).toMatchObject({
      level: 50,
      heartGauge: 12000,
      catchRate: 3,
      shadowMoves: [
        "Shadow Blast",
        "Shadow Shed",
        "Shadow Down",
        "Shadow Storm",
      ],
    });
  });
});

// The game files are never committed; this runs only where they've been extracted.
const FOLDER = path.resolve("data-src/orre/xd-us");
describe.skipIf(!existsSync(path.join(FOLDER, "deck_archive.fsys")))(
  "the US disc",
  () => {
    it("still gives the committed facts", () => {
      expect(readXdFolder(FOLDER)).toEqual(facts);
    });
  },
);

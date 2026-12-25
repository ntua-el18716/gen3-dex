import { describe, expect, it } from "vitest";

import { PARTY_SIZE, TRAINER_SIZE, US_LAYOUT } from "./shadow-pokemon";
import {
  decodeColosseumTeams,
  decodeXdDeck,
  decodePokeSpots,
  formatTeams,
  missingShadows,
} from "./teams";

const keys = {
  species: new Map([
    [1, "SPECIES_BULBASAUR"],
    [4, "SPECIES_CHARMANDER"],
  ]),
  moves: new Map([[33, "MOVE_TACKLE"]]),
  items: new Map([[139, "ITEM_ORAN_BERRY"]]),
};

describe("decodeColosseumTeams", () => {
  const at = US_LAYOUT;
  const rel = Buffer.alloc(at.relSize);
  const trainer = (id: number, first: number) =>
    rel.writeUInt16BE(first, at.trainers + id * TRAINER_SIZE + 4);
  const mon = (slot: number, species: number, shadow = 0) => {
    const start = at.party + slot * PARTY_SIZE;
    rel.writeUInt8(shadow, start + 3);
    rel.writeUInt8(20 + slot, start + 4);
    rel.writeUInt16BE(species, start + 0x0a);
    rel.writeUInt16BE(slot === 1 ? 139 : 0, start + 0x12);
    rel.writeUInt16BE(33, start + 0x36);
  };
  // Trainer 0's empty party ends where trainer 1's starts.
  for (let id = 2; id < at.trainerCount; id++) trainer(id, 100);
  trainer(1, 1);
  trainer(2, 3);
  mon(1, 1);
  mon(2, 4, 7);
  mon(3, 9);

  it("reads each party up to the next trainer's", () => {
    const { trainers } = decodeColosseumTeams(rel, keys);
    expect(trainers.map((t) => t.id)).toEqual([1, 2]);
    expect(trainers[0]?.team).toEqual([
      {
        pokemon: "SPECIES_BULBASAUR",
        level: 21,
        item: "ITEM_ORAN_BERRY",
        moves: ["MOVE_TACKLE"],
      },
      {
        pokemon: "SPECIES_CHARMANDER",
        level: 22,
        item: null,
        moves: ["MOVE_TACKLE"],
        shadow: 7,
      },
    ]);
    expect(trainers[1]?.team[0]?.pokemon).toBe("unknown 9");
  });

  it("refuses another version's file", () => {
    expect(() => decodeColosseumTeams(Buffer.alloc(10), keys)).toThrow("US");
  });
});

describe("decodeXdDeck", () => {
  const section = (tag: string, count: number, data: Buffer) => {
    const head = Buffer.alloc(16);
    head.write(tag, "latin1");
    head.writeUInt32BE(16 + data.length, 4);
    head.writeUInt32BE(count, 8);
    return Buffer.concat([head, data]);
  };
  const deck = (...sections: Buffer[]) => {
    const head = Buffer.alloc(16);
    head.write("DECK", "latin1");
    return Buffer.concat([head, ...sections]);
  };
  const members = (species: number) => {
    const data = Buffer.alloc(64);
    data.writeUInt16BE(species, 32);
    data.writeUInt8(40, 34);
    data.writeUInt16BE(33, 32 + 0x14);
    return section("DPKM", 2, data);
  };
  const row = Buffer.alloc(56);
  row.writeUInt8(0b10, 4); // the second slot is a Shadow Pokémon
  row.writeUInt8(6, 5);
  row.writeUInt16BE(12, 6);
  row.writeUInt16BE(1, 0x1c);
  row.writeUInt16BE(1, 0x1e);
  const own = deck(
    section("DTNR", 1, row),
    members(1),
    section("DSTR", 1, Buffer.from("M1_boss\0")),
  );
  const shadowRows = Buffer.alloc(48);
  shadowRows.writeUInt16BE(1, 24 + 6);

  it("takes Shadow Pokémon from the story deck, the rest from its own", () => {
    const [trainer] = decodeXdDeck(
      "Test",
      own,
      deck(members(4)),
      deck(section("DDPK", 2, shadowRows)),
      new Map([[12, "LOVRINA"]]),
      keys,
    );
    expect(trainer).toMatchObject({
      deck: "Test",
      battle: "M1_boss",
      trainerClass: "Cipher Admin",
      trainerName: "Lovrina",
    });
    expect(trainer?.team.map((m) => [m.pokemon, m.level, m.shadow])).toEqual([
      ["SPECIES_BULBASAUR", 40, undefined],
      ["SPECIES_CHARMANDER", 40, 1],
    ]);
  });
});

describe("the checks before writing", () => {
  const team = [
    { pokemon: "A", level: 5, item: null, moves: ["X", "Y"], shadow: 1 },
  ];
  const trainers = [
    { id: 3, classId: 0, trainerClass: null, trainerName: null, team },
  ];
  const known = {
    trainerId: 3,
    pokemon: "A",
    level: 5,
    item: null,
    moves: ["X", "Y"],
  };

  it("notice a known Shadow Pokémon that doesn't match", () => {
    expect(missingShadows(trainers, [known])).toEqual([]);
    expect(missingShadows(trainers, [{ ...known, level: 6 }])).toHaveLength(1);
    expect(missingShadows(trainers, [{ ...known, trainerId: 4 }])).toEqual([
      "A of trainer 4",
    ]);
  });

  it("write JSON that reads back the same", () => {
    const file = { version: "v", trainers };
    expect(JSON.parse(formatTeams(file))).toEqual(file);
  });
});

describe("decodePokeSpots", () => {
  const keys = new Map([[27, "A"]]);
  const spots = (rates: number[]) => {
    const rel = Buffer.alloc(4 + 9 * 12);
    rates.forEach((rate, i) => {
      const at = 4 + i * 12;
      rel.writeUInt8(10, at);
      rel.writeUInt8(23, at + 1);
      rel.writeUInt16BE(27, at + 2);
      rel.writeUInt8(rate, at + 7);
    });
    return rel;
  };
  const rates = [50, 35, 15, 50, 35, 15, 50, 35, 15];

  it("reads three Pokémon for each spot", () => {
    const found = decodePokeSpots(spots(rates), keys, 4);
    expect(found.map((s) => s.spot)).toEqual(["Rock", "Oasis", "Cave"]);
    expect(found[0]?.wild[1]).toEqual({
      pokemon: "A",
      minLevel: 10,
      maxLevel: 23,
      rate: 35,
    });
  });

  it("refuses odds that don't add up", () => {
    expect(() => decodePokeSpots(spots(rates.with(4, 30)), keys, 4)).toThrow(
      "Oasis Poké Spot's odds add up to 95",
    );
  });
});

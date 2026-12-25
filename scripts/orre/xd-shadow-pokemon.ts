/**
 * Reads the Shadow Pokémon of Pokémon XD from two of a disc's files.
 *
 *   npm run xd-shadow-pokemon data-src/orre/xd-us
 *
 * The folder holds `common.fsys` (names and the move and species tables) and
 * `deck_archive.fsys` (the trainers' "decks"). Writes the facts to
 * scripts/orre/xd-us.json. As with Colosseum, the files are only read as
 * bytes, and are never needed (or committed) after that.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import {
  displayName,
  must,
  readFsys,
  readKeys,
  readStrings,
} from "./shadow-pokemon";

/** Where the tables sit in the US version's common_rel. */
export const US_LAYOUT = {
  version: "GXXE01 (US)",
  relSize: 704448,
  strings: [0x4e274],
  /** Name id of move 1. The Shadow moves' names aren't in move order. */
  moveNames: 0xa276a,
};
const MOVE_SIZE = 0x38;
export const SHADOW_SIZE = 24;
export const TRAINER_SIZE = 56;
export const MEMBER_SIZE = 32;

/**
 * Trainer classes by number, from Bulbapedia: the files read here only have
 * the numbers. (European versions use other numbers for some trainers.)
 * Bulbapedia's names for all 100 Mt. Battle trainers fit these numbers
 * without exception, so 30 is Researcher for Hordel too.
 */
export const CLASS_NAMES: Record<number, string> = {
  4: "Grand Master",
  6: "Cipher Admin",
  7: "Thug",
  9: "Snagem Head",
  11: "Wanderer",
  12: "Myth Trainer",
  13: "PreGymLeader",
  16: "Cipher Peon",
  17: "Cipher Peon",
  18: "Supertrainer",
  19: "Area Leader",
  20: "Cooltrainer",
  21: "Fun Old Man",
  22: "Curmudgeon",
  23: "Matron",
  24: "Casual Guy",
  26: "Chaser",
  27: "Hunter",
  28: "Rider",
  29: "Worker",
  30: "Researcher",
  31: "Navigator",
  32: "Sailor",
  33: "Casual Dude",
  34: "Beauty",
  35: "Bodybuilder",
  37: "Mt. Btlmaster",
  38: "Newscaster",
  40: "Cipher Cmdr",
  41: "Cipher R&D",
};

export type XdShadowEntry = {
  /** Its number in the disc's Shadow table. */
  index: number;
  pokemon: string;
  /** Once caught. */
  level: number;
  /** In the trainer's party; usually a few levels higher. */
  battleLevel: number;
  heartGauge: number;
  catchRate: number;
  item: string | null;
  /** Once purified. */
  moves: string[];
  /** These take the place of the first of `moves` until it's purified. */
  shadowMoves: string[];
  /** `battle` is the game's own name for it, starting with the map's code. */
  battles: {
    trainerId: number;
    trainerClass: string;
    trainerName: string;
    battle: string;
  }[];
};

export type XdShadowFile = {
  source: {
    version: string;
    commonRelSha256: string;
    storyDeckSha256: string;
    shadowDeckSha256: string;
  };
  shadows: XdShadowEntry[];
};

/** A deck's sections by tag; each has a 16-byte header with size and count. */
export function readDeck(deck: Buffer) {
  if (deck.toString("latin1", 0, 4) !== "DECK") throw new Error("Not a deck");
  const sections = new Map<string, { count: number; data: Buffer }>();
  for (let at = 16; at + 16 <= deck.length;) {
    const size = deck.readUInt32BE(at + 4);
    if (size < 16 || at + size > deck.length)
      throw new Error("Bad deck section size");
    sections.set(deck.toString("latin1", at, at + 4), {
      count: deck.readUInt32BE(at + 8),
      data: deck.subarray(at + 16, at + size),
    });
    at += size;
  }
  return (tag: string) => must(sections.get(tag), `deck section ${tag}`);
}

export function decodeXdShadows(
  rel: Buffer,
  storyDeck: Buffer,
  shadowDeck: Buffer,
): XdShadowFile {
  const at = US_LAYOUT;
  if (rel.length !== at.relSize)
    throw new Error("Not the US common_rel: its layout is unknown");
  const { species, moves, items } = readKeys();
  const strings = readStrings(rel, at.strings);
  const story = readDeck(storyDeck);
  const trainers = story("DTNR");
  const members = story("DPKM").data;
  const battleNames = story("DSTR").data;
  const shadowTable = readDeck(shadowDeck)("DDPK");

  /** Whose party has Shadow Pokémon `index`: a flag per slot says it's one. */
  const battlesWith = (index: number) =>
    Array.from({ length: trainers.count }, (_, id) => id).flatMap((id) => {
      const start = id * TRAINER_SIZE;
      const row = trainers.data.subarray(start, start + TRAINER_SIZE);
      const flags = row.readUInt8(4);
      const has = [0, 1, 2, 3, 4, 5].some(
        (slot) =>
          (flags >> slot) & 1 && row.readUInt16BE(0x1c + slot * 2) === index,
      );
      if (!has) return [];
      const nameAt = row.readUInt16BE(0);
      const classId = row.readUInt8(5);
      return [
        {
          trainerId: id,
          trainerClass: must(CLASS_NAMES[classId], `class ${classId}`),
          trainerName: displayName(
            must(strings.get(row.readUInt16BE(6)), `name of trainer ${id}`),
          ),
          battle: battleNames.toString(
            "latin1",
            nameAt,
            battleNames.indexOf(0, nameAt),
          ),
        },
      ];
    });

  const shadowMoveName = (move: number) => {
    const id = rel.readUInt16BE(at.moveNames + (move - 1) * MOVE_SIZE);
    return displayName(must(strings.get(id), `Shadow move ${move}`));
  };

  const shadows: XdShadowEntry[] = [];
  for (let index = 0; index < shadowTable.count; index++) {
    const row = shadowTable.data.subarray(index * SHADOW_SIZE);
    const memberId = row.readUInt16BE(6);
    if (memberId === 0) continue; // unused slot
    const member = members.subarray(memberId * MEMBER_SIZE);
    const number = member.readUInt16BE(0);
    const item = member.readUInt16BE(4);
    const four = [0, 1, 2, 3];
    shadows.push({
      index,
      pokemon: must(species.get(number), `species ${number}`),
      level: row.readUInt8(2),
      battleLevel: member.readUInt8(2),
      heartGauge: row.readUInt16BE(8),
      catchRate: row.readUInt8(1),
      item: item === 0 ? null : must(items.get(item), `item ${item}`),
      moves: four.map((i) => {
        const move = member.readUInt16BE(0x14 + i * 2);
        return must(moves.get(move), `move ${move}`);
      }),
      shadowMoves: four
        .map((i) => row.readUInt16BE(0x0c + i * 2))
        .filter((move) => move !== 0)
        .map(shadowMoveName),
      battles: battlesWith(index),
    });
  }
  const sha256 = (data: Buffer) =>
    createHash("sha256").update(data).digest("hex");
  return {
    source: {
      version: at.version,
      commonRelSha256: sha256(rel),
      storyDeckSha256: sha256(storyDeck),
      shadowDeckSha256: sha256(shadowDeck),
    },
    shadows,
  };
}

/** Decodes from a folder with the disc's two files. */
export function readXdFolder(folder: string): XdShadowFile {
  const decks = readFileSync(path.join(folder, "deck_archive.fsys"));
  return decodeXdShadows(
    readFsys(readFileSync(path.join(folder, "common.fsys")), "common_rel"),
    readFsys(decks, "DeckData_Story.bin"),
    readFsys(decks, "DeckData_DarkPokemon.bin"),
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const folder = process.argv[2];
  if (!folder) throw new Error("Usage: npm run xd-shadow-pokemon <folder>");
  const result = readXdFolder(folder);
  const out = path.join(__dirname, "xd-us.json");
  writeFileSync(out, JSON.stringify(result, null, 2) + "\n");
  console.log(`✓ ${result.shadows.length} Shadow Pokémon → ${out}`);
}

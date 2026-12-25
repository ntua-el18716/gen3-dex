/**
 * Reads the Shadow Pokémon of Pokémon Colosseum from a disc's `common.fsys`.
 *
 *   npm run shadow-pokemon data-src/orre/colosseum-us/common.fsys
 *
 * Writes the facts to scripts/orre/colosseum-us.json, which `npm run import`
 * puts in the database, so the game file itself is never needed (or
 * committed). The input is treated as untrusted: it is only read as bytes,
 * and anything out of range throws.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import Database from "better-sqlite3";

const ROOT = path.resolve(__dirname, "../..");

/** Where the tables sit in the US version's common_rel. Other regions differ. */
export const US_LAYOUT = {
  version: "GC6E01 (US)",
  relSize: 1369520,
  strings: [0x59890, 0x66000, 0x784e0],
  /** Trainer class names: 0x0C each, the name's string id at +0x02. */
  classes: 0x90f74,
  classCount: 41,
  trainers: 0x92ed0,
  trainerCount: 1020,
  party: 0x9fe28,
  shadows: 0x14525c,
  shadowCount: 71,
};
export const TRAINER_SIZE = 0x34;
export const PARTY_SIZE = 0x50;
const SHADOW_SIZE = 0x38;
export const CLASS_SIZE = 0x0c;

/**
 * The disc names this trainer with a placeholder that the game fills in; the
 * name is from Bulbapedia ("FEIN" is also among the disc's strings).
 */
const PLACEHOLDER_NAMES: Record<number, string> = { 472: "Fein" };

/** One time a trainer brings the Shadow Pokémon (they return until it's caught). */
export type ShadowBattle = {
  trainerId: number;
  trainerClass: string;
  trainerName: string;
  item: string | null;
  moves: string[];
};

export type ShadowEntry = {
  /** Its number in the disc's Shadow table (roughly the story's order). */
  index: number;
  pokemon: string;
  level: number;
  heartGauge: number;
  catchRate: number;
  battles: ShadowBattle[];
};

export type ShadowFile = {
  source: { version: string; commonRelSha256: string };
  shadows: ShadowEntry[];
};

/** The files in an FSYS archive: name and where its entry is. */
function fsysEntries(archive: Buffer): { name: string; entry: number }[] {
  if (archive.toString("latin1", 0, 4) !== "FSYS")
    throw new Error("Not an FSYS archive");
  const count = archive.readUInt32BE(0x0c);
  const table = archive.readUInt32BE(0x40);
  return Array.from({ length: count }, (_, i) => {
    const entry = archive.readUInt32BE(table + i * 4);
    const nameAt = archive.readUInt32BE(entry + 0x24);
    return {
      name: archive.toString("latin1", nameAt, archive.indexOf(0, nameAt)),
      entry,
    };
  });
}

export function listFsys(archive: Buffer): string[] {
  return fsysEntries(archive).map((f) => f.name);
}

/** Finds a file in an FSYS archive by name and decompresses it. */
export function readFsys(archive: Buffer, wanted: string): Buffer {
  const entry = fsysEntries(archive).find((f) => f.name === wanted)?.entry;
  if (entry === undefined) throw new Error(`${wanted} is not in the archive`);
  const start = archive.readUInt32BE(entry + 0x04);
  const size = archive.readUInt32BE(entry + 0x08);
  const packed = archive.readUInt32BE(entry + 0x14);
  return unpackLzss(archive.subarray(start, start + packed), size);
}

/** LZSS with a 4 KB window: a flag bit per item, literal byte or (offset, length). */
export function unpackLzss(packed: Buffer, size: number): Buffer {
  if (packed.toString("latin1", 0, 4) !== "LZSS")
    throw new Error("Not LZSS data");
  if (packed.readUInt32BE(4) !== size || size > 64 * 1024 * 1024)
    throw new Error("Bad LZSS size");
  const out = Buffer.alloc(size);
  const window = new Uint8Array(4096);
  let at = 0xfee;
  let read = 16;
  let written = 0;
  const put = (byte: number) => {
    if (written < size) out[written++] = byte;
    window[at] = byte;
    at = (at + 1) & 0xfff;
  };
  while (written < size) {
    const flags = packed.readUInt8(read++);
    for (let bit = 0; bit < 8 && written < size; bit++) {
      if ((flags >> bit) & 1) {
        put(packed.readUInt8(read++));
      } else {
        const low = packed.readUInt8(read++);
        const high = packed.readUInt8(read++);
        const from = low | ((high & 0xf0) << 4);
        for (let k = 0; k < (high & 0x0f) + 3; k++)
          put(window[(from + k) & 0xfff] ?? 0);
      }
    }
  }
  return out;
}

/** String tables: id → UTF-16 text; 0xFFFF starts a control code. */
export function readStrings(
  rel: Buffer,
  tables: number[],
): Map<number, string> {
  const strings = new Map<number, string>();
  for (const table of tables) {
    const count = rel.readUInt16BE(table + 4);
    for (let i = 0; i < count; i++) {
      const id = rel.readUInt32BE(table + 0x10 + i * 8);
      let at = table + rel.readUInt32BE(table + 0x14 + i * 8);
      let text = "";
      for (let c = rel.readUInt16BE(at); c !== 0; c = rel.readUInt16BE(at)) {
        at += 2;
        if (c === 0xffff) at += 1;
        else text += String.fromCharCode(c);
      }
      if (!strings.has(id)) strings.set(id, text);
    }
  }
  return strings;
}

/** Keys from gen3.db by the numbers the games use. */
export function readKeys() {
  const db = new Database(path.join(ROOT, "assets/db/gen3.db"), {
    readonly: true,
  });
  const all = (table: "pokemon" | "move" | "item") =>
    db.prepare(`select id, key from ${table}`).all() as {
      id: number;
      key: string;
    }[];
  const known = new Set(all("pokemon").map((p) => p.key));
  const moves = new Map(all("move").map((m) => [m.id, m.key]));
  const items = new Map(all("item").map((i) => [i.id, i.key]));
  db.close();

  // Colosseum numbers species like the GBA games do, not by National Dex.
  const header = readFileSync(
    path.join(ROOT, "data-src/pokeemerald/include/constants/species.h"),
    "utf8",
  );
  const species = new Map<number, string>();
  for (const [, key = "", number] of header.matchAll(
    /#define (SPECIES_\w+)\s+(\d+)\b/g,
  )) {
    if (known.has(key) && !species.has(Number(number)))
      species.set(Number(number), key);
  }
  return { species, moves, items };
}

export function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`Unknown ${what}`);
  return value;
}

/** "MIROR B.PEON" → "Miror B. Peon". */
export function displayName(text: string): string {
  return text
    .toLowerCase()
    .replace(/\.(?=\S)/g, ". ")
    .replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase());
}

export function decodeShadows(rel: Buffer): ShadowFile {
  const at = US_LAYOUT;
  if (rel.length !== at.relSize)
    throw new Error("Not the US common_rel: its layout is unknown");
  const { species, moves, items } = readKeys();
  const strings = readStrings(rel, at.strings);

  const trainers = Array.from({ length: at.trainerCount }, (_, id) => {
    const start = at.trainers + id * TRAINER_SIZE;
    const classId = rel.readUInt8(start + 3);
    const className =
      classId < at.classCount
        ? strings.get(rel.readUInt16BE(at.classes + classId * CLASS_SIZE + 2))
        : undefined;
    return {
      id,
      className: displayName(className ?? ""),
      name:
        PLACEHOLDER_NAMES[id] ??
        displayName(strings.get(rel.readUInt32BE(start + 8)) ?? ""),
      firstMember: rel.readUInt16BE(start + 4),
    };
  });

  /** The trainer's party member that is this Shadow Pokémon, if any. */
  const findMember = (firstMember: number, shadow: number, number: number) => {
    for (let slot = 0; slot < 6; slot++) {
      const start = at.party + (firstMember + slot) * PARTY_SIZE;
      if (start + PARTY_SIZE > at.shadows) return null;
      if (rel.readUInt8(start + 3) !== shadow) continue;
      if (rel.readUInt16BE(start + 0x0a) !== number) continue;
      const item = rel.readUInt16BE(start + 0x12);
      return {
        level: rel.readUInt8(start + 4),
        item: item === 0 ? null : must(items.get(item), `item ${item}`),
        moves: [0, 1, 2, 3].flatMap((i) => {
          const move = rel.readUInt16BE(start + 0x36 + i * 8);
          return move === 0 ? [] : [must(moves.get(move), `move ${move}`)];
        }),
      };
    }
    return null;
  };

  const shadows: ShadowEntry[] = [];
  for (let i = 0; i < at.shadowCount; i++) {
    const start = at.shadows + i * SHADOW_SIZE;
    const index = i + 1;
    const number = rel.readUInt16BE(start + 2);
    if (number === 0) continue; // unused slot
    const pokemon = must(species.get(number), `species ${number}`);

    // The table names the trainer of the first battle; later battles are
    // further trainer records with the same name.
    const first = must(
      trainers[rel.readUInt16BE(start + 4)],
      `trainer of ${pokemon}`,
    );
    const member = findMember(first.firstMember, index, number);
    if (!member) throw new Error(`${first.name} has no ${pokemon}`);
    const battles = trainers.flatMap((t): ShadowBattle[] => {
      if (t.id < first.id || t.name !== first.name) return [];
      const found = findMember(t.firstMember, index, number);
      // Fewer than four moves is a leftover test record (one of Skrub's).
      if (!found || found.moves.length < 4) return [];
      if (found.level !== member.level)
        throw new Error(`${pokemon}'s level differs between battles`);
      return [
        {
          trainerId: t.id,
          trainerClass: t.className,
          trainerName: t.name,
          item: found.item,
          moves: found.moves,
        },
      ];
    });
    shadows.push({
      index,
      pokemon,
      level: member.level,
      heartGauge: rel.readUInt16BE(start + 8) * 100,
      catchRate: rel.readUInt8(start),
      battles,
    });
  }
  return {
    source: {
      version: at.version,
      commonRelSha256: createHash("sha256").update(rel).digest("hex"),
    },
    shadows,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const file = process.argv[2];
  if (!file) throw new Error("Usage: npm run shadow-pokemon <common.fsys>");
  const result = decodeShadows(readFsys(readFileSync(file), "common_rel"));
  const out = path.join(__dirname, "colosseum-us.json");
  writeFileSync(out, JSON.stringify(result, null, 2) + "\n");
  console.log(
    `✓ ${result.shadows.length} Shadow Pokémon → ${path.relative(ROOT, out)}`,
  );
}

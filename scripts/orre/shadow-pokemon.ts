/**
 * Reads the Shadow Pokémon of Pokémon Colosseum from a disc's `common.fsys`.
 *
 *   npx tsx scripts/orre/shadow-pokemon.ts data-src/orre/colosseum-us/common.fsys
 *
 * First test only: prints JSON, writes nothing. The input is treated as
 * untrusted: it is only read as bytes, and anything out of range throws.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import Database from "better-sqlite3";

const ROOT = path.resolve(__dirname, "../..");

/** Where the tables sit in the US version's common_rel. Other regions differ. */
const US_LAYOUT = {
  relSize: 1369520,
  strings: [0x59890, 0x66000, 0x784e0],
  trainers: 0x92ed0,
  party: 0x9fe28,
  shadows: 0x14525c,
  shadowCount: 71,
};
const TRAINER_SIZE = 0x34;
const PARTY_SIZE = 0x50;
const SHADOW_SIZE = 0x38;

/** Finds a file in an FSYS archive by name and decompresses it. */
export function readFsys(archive: Buffer, wanted: string): Buffer {
  if (archive.toString("latin1", 0, 4) !== "FSYS")
    throw new Error("Not an FSYS archive");
  const count = archive.readUInt32BE(0x0c);
  const table = archive.readUInt32BE(0x40);
  for (let i = 0; i < count; i++) {
    const entry = archive.readUInt32BE(table + i * 4);
    const nameAt = archive.readUInt32BE(entry + 0x24);
    const name = archive.toString("latin1", nameAt, archive.indexOf(0, nameAt));
    if (name !== wanted) continue;
    const start = archive.readUInt32BE(entry + 0x04);
    const size = archive.readUInt32BE(entry + 0x08);
    const packed = archive.readUInt32BE(entry + 0x14);
    return unpackLzss(archive.subarray(start, start + packed), size);
  }
  throw new Error(`${wanted} is not in the archive`);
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
function readStrings(rel: Buffer, tables: number[]): Map<number, string> {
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

/** Names from gen3.db, keyed by the numbers the games use. */
function readNames() {
  const db = new Database(path.join(ROOT, "assets/db/gen3.db"), {
    readonly: true,
  });
  const all = (table: string) =>
    db.prepare(`select id, key, name from ${table}`).all() as {
      id: number;
      key: string;
      name: string;
    }[];
  const byKey = new Map(all("pokemon").map((p) => [p.key, p]));
  // Colosseum numbers species like the GBA games do, not by National Dex.
  const header = readFileSync(
    path.join(ROOT, "data-src/pokeemerald/include/constants/species.h"),
    "utf8",
  );
  const species = new Map<number, { id: number; name: string }>();
  for (const [, key, number] of header.matchAll(
    /#define (SPECIES_\w+)\s+(\d+)\b/g,
  )) {
    const pokemon = byKey.get(key ?? "");
    if (pokemon && !species.has(Number(number)))
      species.set(Number(number), pokemon);
  }
  const moves = new Map(all("move").map((m) => [m.id, m.name]));
  const items = new Map(all("item").map((i) => [i.id, i.name]));
  db.close();
  return { species, moves, items };
}

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`Unknown ${what}`);
  return value;
}

export function decodeShadows(rel: Buffer) {
  const at = US_LAYOUT;
  if (rel.length !== at.relSize)
    throw new Error("Not the US common_rel: its layout is unknown");
  const { species, moves, items } = readNames();
  const strings = readStrings(rel, at.strings);

  const trainer = (id: number) => {
    const start = at.trainers + id * TRAINER_SIZE;
    return {
      id,
      class: rel.readUInt8(start + 3),
      name: strings.get(rel.readUInt32BE(start + 8)) ?? "",
      first: rel.readUInt16BE(start + 4),
    };
  };
  const partyMember = (index: number) => {
    const start = at.party + index * PARTY_SIZE;
    const item = rel.readUInt16BE(start + 0x12);
    return {
      shadow: rel.readUInt8(start + 3),
      level: rel.readUInt8(start + 4),
      species: rel.readUInt16BE(start + 0x0a),
      item: item === 0 ? null : must(items.get(item), `item ${item}`),
      moves: [0, 1, 2, 3].flatMap((slot) => {
        const move = rel.readUInt16BE(start + 0x36 + slot * 8);
        return move === 0 ? [] : [must(moves.get(move), `move ${move}`)];
      }),
    };
  };

  const shadows = [];
  for (let i = 0; i < at.shadowCount; i++) {
    const start = at.shadows + i * SHADOW_SIZE;
    const number = rel.readUInt16BE(start + 2);
    if (number === 0) continue; // unused slot
    const pokemon = must(species.get(number), `species ${number}`);
    const find = (trainerId: number) => {
      const t = trainer(trainerId);
      for (let slot = 0; slot < 6; slot++) {
        const mon = partyMember(t.first + slot);
        if (mon.shadow === i + 1 && mon.species === number)
          return { t, slot, mon };
      }
      throw new Error(`Trainer ${trainerId} has no ${pokemon.name}`);
    };
    const { t, slot, mon } = find(rel.readUInt16BE(start + 4));
    const second = rel.readUInt16BE(start + 6);
    shadows.push({
      index: i + 1,
      dex: pokemon.id,
      name: pokemon.name,
      level: mon.level,
      heartGauge: rel.readUInt16BE(start + 8) * 100,
      catchRate: rel.readUInt8(start),
      item: mon.item,
      moves: mon.moves,
      trainer: { id: t.id, class: t.class, name: t.name, slot: slot + 1 },
      secondTrainer: second === 0 ? null : trainer(second).name,
    });
  }
  return shadows;
}

if (require.main === module) {
  const file = process.argv[2];
  if (!file) throw new Error("Usage: shadow-pokemon.ts <common.fsys>");
  console.log(
    JSON.stringify(
      decodeShadows(readFsys(readFileSync(file), "common_rel")),
      null,
      1,
    ),
  );
}

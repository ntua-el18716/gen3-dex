/**
 * Builds Gen 3 item icons from pokeemerald's graphics/items/:
 *
 *   npm run item-icons   (after npm run fetch-sources and npm run import)
 *
 * Reads item_icon_table.h + graphics/items.h, applies each item's JASC palette
 * with palette index 0 transparent, upscales 4× (24×24 → 96×96, crisp on
 * Android), deduplicates shared (icon, palette) pairs (e.g. same-type TMs),
 * and writes assets/items/*.png + src/generated/item-icons.ts.
 */
import Database from "better-sqlite3";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import { parseConstants } from "../import/lib/c-parse";
import { DATA_SRC_DIR } from "../import/sources";
import {
  chunk,
  parseJascPalette,
  SPRITE_SCALE,
  upscale,
  withPalette,
} from "./build-sprites";

const EMERALD = path.resolve(DATA_SRC_DIR, "pokeemerald");
const OUT = path.resolve("assets/items");
const GENERATED = path.resolve("src/generated/item-icons.ts");

/** Ensures palette index 0 is transparent (GBA backdrop colour). */
function withTransparentZero(png: Buffer): Buffer {
  const parts: Buffer[] = [png.subarray(0, 8)];
  let offset = 8;
  let hasTrns = false;
  while (offset < png.length) {
    const length = png.readUInt32BE(offset);
    const type = png.toString("ascii", offset + 4, offset + 8);
    if (type === "tRNS") hasTrns = true;
    offset += 12 + length;
  }
  if (hasTrns) return png;

  offset = 8;
  while (offset < png.length) {
    const length = png.readUInt32BE(offset);
    const type = png.toString("ascii", offset + 4, offset + 8);
    const end = offset + 12 + length;
    parts.push(png.subarray(offset, end));
    if (type === "PLTE") parts.push(chunk("tRNS", Buffer.from([0])));
    offset = end;
  }
  return Buffer.concat(parts);
}

/** Parses `const u32 sym[] = INCGFX_U32("path", ...);` entries from graphics/items.h. */
export function parseItemGraphics(source: string): Map<string, string> {
  const map = new Map<string, string>();
  const re = /const\s+\w+\s+(gItemIcon\w*)\[\]\s*=\s*INCGFX_\w+\(\s*"([^"]+)"/g;
  for (const m of source.matchAll(re)) {
    map.set(m[1]!, m[2]!);
  }
  return map;
}

/** Parses `[ITEM_FOO] = {gItemIcon_..., gItemIconPalette_...}` from item_icon_table.h. */
export function parseItemIconTable(
  source: string,
): Map<string, { icon: string; palette: string }> {
  const map = new Map<string, { icon: string; palette: string }>();
  const re =
    /\[\s*(ITEM_\w+)\s*\]\s*=\s*\{\s*(gItemIcon\w*)\s*,\s*(gItemIcon\w*)\s*\}/g;
  for (const m of source.matchAll(re)) {
    map.set(m[1]!, { icon: m[2]!, palette: m[3]! });
  }
  return map;
}

function main() {
  const graphics = parseItemGraphics(
    readFileSync(path.join(EMERALD, "src/data/graphics/items.h"), "utf8"),
  );
  const rawTable = parseItemIconTable(
    readFileSync(path.join(EMERALD, "src/data/item_icon_table.h"), "utf8"),
  );
  const constants = parseConstants([
    readFileSync(path.join(EMERALD, "include/constants/items.h"), "utf8"),
  ]);

  // Key by numeric item ID so aliases like ITEM_TM01 vs ITEM_TM_FOCUS_PUNCH match cleanly.
  const tableById = new Map<number, { icon: string; palette: string }>();
  for (const [key, entry] of rawTable) {
    const num = constants.get(key);
    if (num !== undefined) tableById.set(num, entry);
  }

  const db = new Database(path.resolve("assets/db/gen3.db"), {
    readonly: true,
  });
  const items = db.prepare("SELECT id, key FROM item ORDER BY id").all() as {
    id: number;
    key: string;
  }[];
  db.close();

  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });

  const written = new Map<string, string>(); // "iconPath|palPath" -> filename
  const idToFile: [number, string][] = [];
  const missing: string[] = [];

  for (const { id, key } of items) {
    const entry = tableById.get(id);
    if (!entry) {
      missing.push(`${id}:${key}`);
      continue;
    }
    const iconRel = graphics.get(entry.icon);
    const palRel = graphics.get(entry.palette);
    if (!iconRel || !palRel) {
      missing.push(`${key} (${entry.icon}, ${entry.palette})`);
      continue;
    }

    const pairKey = `${iconRel}|${palRel}`;
    let file = written.get(pairKey);
    if (!file) {
      const iconStem = path.basename(iconRel, ".png");
      const palStem = path.basename(palRel, ".pal");
      file =
        iconStem === palStem ? `${iconStem}.png` : `${iconStem}-${palStem}.png`;
      const png = readFileSync(path.join(EMERALD, iconRel));
      const pal = parseJascPalette(
        readFileSync(path.join(EMERALD, palRel), "utf8"),
      );
      writeFileSync(
        path.join(OUT, file),
        upscale(withTransparentZero(withPalette(png, pal)), SPRITE_SCALE),
      );
      written.set(pairKey, file);
    }
    idToFile.push([id, file]);
  }

  if (missing.length > 0) {
    throw new Error(`Missing item icons for: ${missing.join(", ")}`);
  }

  const lines = idToFile
    .map(([id, file]) => `  ${id}: require("../../assets/items/${file}"),`)
    .join("\n");

  const source = `// Generated by scripts/sprites/build-item-icons.ts. Do not edit.
import type { ImageSourcePropType } from "react-native";

/** Gen 3 item icons by item.id, stored at ${SPRITE_SCALE}× (96×96). */
export const itemIcons: Record<number, ImageSourcePropType> = {
${lines}
};
`;
  mkdirSync(path.dirname(GENERATED), { recursive: true });
  writeFileSync(GENERATED, source);
  console.log(
    `✓ Wrote ${written.size} unique item icons for ${idToFile.length} items to ${path.relative(process.cwd(), OUT)}`,
  );
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename)
) {
  main();
}

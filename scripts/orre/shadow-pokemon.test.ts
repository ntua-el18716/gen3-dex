import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  decodeShadows,
  displayName,
  readFsys,
  unpackLzss,
} from "./shadow-pokemon";

/** LZSS data: 16-byte header, then `body`. */
function lzss(size: number, body: number[]): Buffer {
  const header = Buffer.alloc(16);
  header.write("LZSS", "latin1");
  header.writeUInt32BE(size, 4);
  header.writeUInt32BE(16 + body.length, 8);
  return Buffer.concat([header, Buffer.from(body)]);
}

describe("unpackLzss", () => {
  it("copies literals and repeats earlier bytes", () => {
    // Flags 0b111: "a", "b", "c", then a copy from the window's start 0xFEE.
    const body = [0b0111, 0x61, 0x62, 0x63, 0xee, 0xf3];
    expect(unpackLzss(lzss(9, body), 9).toString()).toBe("abcabcabc");
  });

  it("rejects data that isn't LZSS, lies about its size or ends early", () => {
    expect(() => unpackLzss(Buffer.alloc(32), 4)).toThrow("Not LZSS");
    expect(() => unpackLzss(lzss(9, []), 8)).toThrow("Bad LZSS size");
    expect(() => unpackLzss(lzss(9, [0xff, 0x61]), 9)).toThrow();
  });
});

describe("displayName", () => {
  it("turns the game's capitals into names", () => {
    expect(displayName("TRUDLY")).toBe("Trudly");
    expect(displayName("MIROR B.PEON")).toBe("Miror B. Peon");
    expect(displayName("ST.PERFORMER")).toBe("St. Performer");
  });
});

// The game file is never committed; this runs only where it's been extracted.
const COMMON = path.resolve("data-src/orre/colosseum-us/common.fsys");
describe.skipIf(!existsSync(COMMON))("the US disc", () => {
  it("still gives the committed facts", () => {
    const facts = JSON.parse(
      readFileSync(path.resolve("scripts/orre/colosseum-us.json"), "utf8"),
    ) as unknown;
    expect(decodeShadows(readFsys(readFileSync(COMMON), "common_rel"))).toEqual(
      facts,
    );
  });
});

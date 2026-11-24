import { describe, expect, it } from "vitest";

import { FACILITIES } from "./frontier-facilities";
import {
  FRONTIER_MAP_LANDMARKS,
  FRONTIER_MAP_SIZE,
  landmarkLabelAlign,
  nearestFrontierLandmark,
} from "./frontier-map";

describe("frontier-map", () => {
  it("has an in-bounds landmark for every Battle Frontier facility", () => {
    expect(FRONTIER_MAP_LANDMARKS).toHaveLength(FACILITIES.length);
    for (const facility of FACILITIES) {
      const landmark = FRONTIER_MAP_LANDMARKS.find(
        (l) => l.key === facility.key,
      );
      expect(landmark).toBeDefined();
      expect(landmark!.x).toBeGreaterThanOrEqual(0);
      expect(landmark!.x).toBeLessThan(FRONTIER_MAP_SIZE.width);
      expect(landmark!.y).toBeGreaterThanOrEqual(0);
      expect(landmark!.y).toBeLessThan(FRONTIER_MAP_SIZE.height);
    }
  });

  it("finds the nearest facility to a tap and ignores empty sea", () => {
    for (const landmark of FRONTIER_MAP_LANDMARKS) {
      expect(nearestFrontierLandmark(landmark.x, landmark.y)?.key).toBe(
        landmark.key,
      );
      expect(nearestFrontierLandmark(landmark.x + 4, landmark.y - 3)?.key).toBe(
        landmark.key,
      );
    }
    // Bottom-left open ocean is far from every facility.
    expect(nearestFrontierLandmark(10, 68)).toBeNull();
  });

  it("aligns edge facility labels inside the map frame", () => {
    const byKey = new Map(FRONTIER_MAP_LANDMARKS.map((l) => [l.key, l]));
    expect(landmarkLabelAlign(byKey.get("factory")!)).toBe("left");
    expect(landmarkLabelAlign(byKey.get("pyramid")!)).toBe("right");
    expect(landmarkLabelAlign(byKey.get("tower")!)).toBe("center");
    expect(landmarkLabelAlign(byKey.get("pike")!)).toBe("center");
  });
});

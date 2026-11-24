import {
  FRONTIER_MAP_LANDMARKS,
  FRONTIER_MAP_SIZE,
  type FrontierMapLandmark,
} from "@/generated/frontier-map";

export { FRONTIER_MAP_LANDMARKS, FRONTIER_MAP_SIZE, type FrontierMapLandmark };

/**
 * Finds the facility closest to a tap at `(px, py)` in GBA map pixel
 * coordinates (`0..128`, `0..72`). Returns null if nothing is within
 * `maxDistance` pixels (default 16, well under the 26 px minimum spacing
 * between any two facilities).
 */
export function nearestFrontierLandmark(
  px: number,
  py: number,
  maxDistance = 16,
): FrontierMapLandmark | null {
  let best: FrontierMapLandmark | null = null;
  let bestDistSq = maxDistance * maxDistance;
  for (const landmark of FRONTIER_MAP_LANDMARKS) {
    const dx = landmark.x - px;
    const dy = landmark.y - py;
    const distSq = dx * dx + dy * dy;
    if (distSq <= bestDistSq) {
      bestDistSq = distSq;
      best = landmark;
    }
  }
  return best;
}

/**
 * Label anchor alignment so pins near the left or right edge of the island
 * map (Battle Factory at x=9, Battle Pyramid at x=118) stay inside the frame.
 */
export function landmarkLabelAlign(
  landmark: FrontierMapLandmark,
): "left" | "center" | "right" {
  const ratio = landmark.x / FRONTIER_MAP_SIZE.width;
  if (ratio < 0.16) return "left";
  if (ratio > 0.84) return "right";
  return "center";
}

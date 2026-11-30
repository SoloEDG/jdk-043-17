import type { FurnitureItem, FurnitureKind, LightState } from '@/shared/types';
import type { Point, ProjectionPatch } from './projectionGeometry';

export const FURNITURE_LABELS: Record<FurnitureKind, string> = { table: '桌面', chair: '椅背', vase: '花瓶' };
export const FURNITURE_COLORS: Record<FurnitureKind, string> = { table: '#8f6f54', chair: '#7c6a56', vase: '#6d8b96' };

// Scene bounds of the SVG viewBox and the floor band (the receiving surface).
export const SCENE_WIDTH = 340;
export const SCENE_HEIGHT = 235;
export const FLOOR_TOP = 137;

const ellipse = (cx: number, cy: number, rx: number, ry: number, steps = 18): Point[] =>
  Array.from({ length: steps }, (_, i) => { const t = (i / steps) * Math.PI * 2; return { x: cx + Math.cos(t) * rx, y: cy + Math.sin(t) * ry }; });
const rect = (x1: number, y1: number, x2: number, y2: number): Point[] => [{ x: x1, y: y1 }, { x: x2, y: y1 }, { x: x2, y: y2 }, { x: x1, y: y2 }];

// Local silhouettes, base resting at y = 0, body extending upward (negative y).
const KIND_OUTLINES: Record<FurnitureKind, Point[][]> = {
  table: [ellipse(0, -26, 46, 11), rect(-38, -19, -31, 0), rect(31, -19, 38, 0)],
  chair: [
    [{ x: -14, y: -40 }, { x: 14, y: -40 }, { x: 17, y: -37 }, { x: 17, y: -17 }, { x: 14, y: -14 }, { x: -14, y: -14 }, { x: -17, y: -17 }, { x: -17, y: -37 }],
    ellipse(0, -12, 20, 6),
    rect(-15, -14, -10, 0), rect(10, -14, 15, 0),
  ],
  vase: [[
    { x: -8, y: -38 }, { x: 8, y: -38 }, { x: 6, y: -33 }, { x: 10, y: -27 }, { x: 13, y: -16 },
    { x: 11, y: -6 }, { x: 8, y: 0 }, { x: -8, y: 0 }, { x: -11, y: -6 }, { x: -13, y: -16 },
    { x: -10, y: -27 }, { x: -6, y: -33 },
  ]],
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Body silhouette of one furniture item in scene coordinates. */
export function furnitureBodyPolygons(item: FurnitureItem): Point[][] {
  return KIND_OUTLINES[item.kind].map(poly => poly.map(p => ({ x: item.x + p.x * item.scaleX, y: item.y + p.y * item.scaleY })));
}

/**
 * Shadow cast on the floor: the silhouette sheared away from the window along
 * the light direction. Each point travels from the object's base line (item.y)
 * downward into the room, taller points travelling further. Clamped to the
 * floor band so shadows never climb the wall.
 */
export function furnitureShadowPolygons(item: FurnitureItem, light: LightState): Point[][] {
  const azimuth = light.azimuth * Math.PI / 180;
  const length = (88 - light.elevation) / 55;
  const dx = Math.cos(azimuth) * .85 * length;
  const dy = (.5 + Math.sin(azimuth) * .3) * length;
  return furnitureBodyPolygons(item).map(poly => poly.map(p => {
    const height = Math.max(0, item.y - p.y);
    return { x: clamp(p.x + height * dx, 0, SCENE_WIDTH), y: clamp(item.y + height * dy, FLOOR_TOP, SCENE_HEIGHT) };
  }));
}

export function pointInPolygon(point: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if ((a.y > point.y) !== (b.y > point.y) && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

type BoxedPoly = { pts: Point[]; x1: number; y1: number; x2: number; y2: number };
const boxed = (polys: Point[][]): BoxedPoly[] => polys.map(pts => {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const p of pts) { if (p.x < x1) x1 = p.x; if (p.x > x2) x2 = p.x; if (p.y < y1) y1 = p.y; if (p.y > y2) y2 = p.y; }
  return { pts, x1, y1, x2, y2 };
});
const hitAny = (point: Point, polys: BoxedPoly[]) =>
  polys.some(poly => point.x >= poly.x1 && point.x <= poly.x2 && point.y >= poly.y1 && point.y <= poly.y2 && pointInPolygon(point, poly.pts));

export type OcclusionReport = {
  total: number;
  kept: number;
  blocked: number;
  items: { id: string; caught: number; blocked: number }[];
};

/**
 * Samples the receiving surface and measures, in units of light energy:
 * - total:    all coloured light reaching the surface before occlusion;
 * - blocked:  light removed by the UNION of all object shadows and bodies
 *             (counted once, even where several colours or objects overlap);
 * - caught:   light landing on each object's own surface;
 * - blocked per item: light that object removes from the surface.
 */
export function measureOcclusion(patches: ProjectionPatch[], furniture: FurnitureItem[], light: LightState): OcclusionReport {
  const patchPolys = patches.map(patch => ({ opacity: Math.min(1, patch.opacity), polys: boxed([patch.floorPoints]) }));
  const bodies = furniture.map(item => boxed(furnitureBodyPolygons(item)));
  const shadows = furniture.map(item => boxed(furnitureShadowPolygons(item, light)));
  const items = furniture.map(item => ({ id: item.id, caught: 0, blocked: 0 }));
  let total = 0, blockedTotal = 0;
  for (let y = 108; y <= SCENE_HEIGHT; y += 2.5) {
    for (let x = 0; x <= SCENE_WIDTH; x += 2.5) {
      const point = { x, y };
      let uncovered = 1;
      for (const patch of patchPolys) if (hitAny(point, patch.polys)) uncovered *= 1 - patch.opacity;
      const energy = 1 - uncovered;
      if (energy <= 0.001) continue;
      total += energy;
      const bodyHit = bodies.map(polys => hitAny(point, polys));
      const shadowHit = shadows.map(polys => hitAny(point, polys));
      const anyShadow = shadowHit.some(Boolean);
      bodyHit.forEach((hit, i) => {
        if (hit && !anyShadow) items[i].caught += energy;
        if (hit || shadowHit[i]) items[i].blocked += energy;
      });
      if (anyShadow || bodyHit.some(Boolean)) blockedTotal += energy;
    }
  }
  return { total, kept: total - blockedTotal, blocked: blockedTotal, items };
}

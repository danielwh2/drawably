import { mulberry32 } from "./prng.js";

export interface RoughOptions {
  seed: number;
  roughness: number;
  boil?: number;
  boilSeed?: number;
}

export type Pt = [number, number];

// Small details like checkmarks need twice as many samples per pixel as outlines.
const SAMPLE_STEP = 8;
const DETAIL_STEP = SAMPLE_STEP / 2;
const CORNER_SEGMENTS = 4;
const MIN_ELLIPSE_SEGMENTS = 8;
const PATH_DECIMALS = 2;
// The second outline pass wanders farther. Fine details use a single, tighter pass.
const OUTLINE_JITTER = 1.5;
const SECOND_PASS_SCALE = 1.4;
const DETAIL_JITTER = 1.2;
const BOIL_SEED_STEP = 7919;

export function sampleLine(x1: number, y1: number, x2: number, y2: number, step = SAMPLE_STEP): Pt[] {
  const n = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / step));
  return Array.from({ length: n + 1 }, (_, i) => [
    x1 + ((x2 - x1) * i) / n,
    y1 + ((y2 - y1) * i) / n,
  ]);
}

function arcPoints(cx: number, cy: number, r: number, a0: number, a1: number): Pt[] {
  return ellipsePoints(cx, cy, r, r, a0, a1, CORNER_SEGMENTS);
}

export function ellipsePoints(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  a0: number,
  a1: number,
  n: number,
): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  });
}

function roundedRectPoints(x: number, y: number, w: number, h: number, r: number): Pt[] {
  r = Math.min(r, w / 2, h / 2);
  return [
    ...sampleLine(x + r, y, x + w - r, y),
    ...arcPoints(x + w - r, y + r, r, -Math.PI / 2, 0),
    ...sampleLine(x + w, y + r, x + w, y + h - r),
    ...arcPoints(x + w - r, y + h - r, r, 0, Math.PI / 2),
    ...sampleLine(x + w - r, y + h, x + r, y + h),
    ...arcPoints(x + r, y + h - r, r, Math.PI / 2, Math.PI),
    ...sampleLine(x, y + h - r, x, y + r),
    ...arcPoints(x + r, y + r, r, Math.PI, Math.PI * 1.5),
  ];
}

export function jitter(points: Pt[], rand: () => number, amp: number): Pt[] {
  return points.map(([x, y]) => [x + (rand() * 2 - 1) * amp, y + (rand() * 2 - 1) * amp]);
}

function coords(x: number, y: number): string {
  return `${x.toFixed(PATH_DECIMALS)} ${y.toFixed(PATH_DECIMALS)}`;
}

function toPath(points: Pt[], close: boolean): string {
  let d = `M${coords(...points[0])}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [cx, cy] = points[i];
    const mx = (cx + points[i + 1][0]) / 2;
    const my = (cy + points[i + 1][1]) / 2;
    d += `Q${coords(cx, cy)} ${coords(mx, my)}`;
  }
  d += `L${coords(...points[points.length - 1])}`;
  return close ? d + "Z" : d;
}

function boilPass(points: Pt[], o: RoughOptions): Pt[] {
  if (!o.boil || o.boilSeed === undefined) return points;
  return jitter(points, mulberry32(o.boilSeed), o.boil);
}

function doubleStroke(points: Pt[], o: RoughOptions, close: boolean): string {
  const rand = mulberry32(o.seed);
  const stroke = (amplitude: number) => toPath(boilPass(jitter(points, rand, amplitude), o), close);
  const amp = OUTLINE_JITTER * o.roughness;
  return stroke(amp) + stroke(amp * SECOND_PASS_SCALE);
}

function detailStroke(points: Pt[], o: RoughOptions, rand = mulberry32(o.seed)): string {
  return toPath(boilPass(jitter(points, rand, DETAIL_JITTER * o.roughness), o), false);
}

export function roughLine(x1: number, y1: number, x2: number, y2: number, o: RoughOptions): string {
  return doubleStroke(sampleLine(x1, y1, x2, y2), o, false);
}

export function roughCircle(cx: number, cy: number, r: number, o: RoughOptions): string {
  return roughEllipse(cx, cy, r, r, o);
}

export function roughEllipse(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  o: RoughOptions,
): string {
  // A control can shrink to its inset. Ramanujan's formula then divides by zero.
  if (rx === 0 && ry === 0) return "";
  const h = ((rx - ry) / (rx + ry)) ** 2;
  const perimeter = Math.PI * (rx + ry) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
  const n = Math.max(MIN_ELLIPSE_SEGMENTS, Math.ceil(perimeter / SAMPLE_STEP));
  return doubleStroke(ellipsePoints(cx, cy, rx, ry, 0, Math.PI * 2, n).slice(0, -1), o, true);
}

const ARROW_HEAD = 12;
const ARROW_HEAD_ANGLE = Math.PI / 6;

export function roughArrow(x1: number, y1: number, x2: number, y2: number, o: RoughOptions): string {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const wing = (da: number): Pt => [
    x2 - ARROW_HEAD * Math.cos(a + da),
    y2 - ARROW_HEAD * Math.sin(a + da),
  ];
  const [lx, ly] = wing(ARROW_HEAD_ANGLE);
  const [rx, ry] = wing(-ARROW_HEAD_ANGLE);
  const rand = mulberry32(o.seed);
  const head = (px: number, py: number) =>
    detailStroke(sampleLine(x2, y2, px, py, DETAIL_STEP), o, rand);
  return roughLine(x1, y1, x2, y2, o) + head(lx, ly) + head(rx, ry);
}

export function roughRoundedRect(
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  o: RoughOptions,
): string {
  return doubleStroke(roundedRectPoints(x, y, w, h, r), o, true);
}

export function roughCheckmark(x: number, y: number, w: number, h: number, o: RoughOptions): string {
  const cornerX = x + w * 0.35;
  const pts: Pt[] = [
    ...sampleLine(x, y + h * 0.6, cornerX, y + h, DETAIL_STEP),
    // ponytail: duplicate vertex keeps the corner sharp under midpoint smoothing
    ...sampleLine(cornerX, y + h, x + w, y, DETAIL_STEP),
  ];
  return detailStroke(pts, o);
}

export function scribbleFill(x: number, y: number, w: number, h: number, o: RoughOptions): string {
  const gap = 6;
  const pts: Pt[] = [];
  let flip = false;
  for (let t = gap; t < w + h; t += gap) {
    const a: Pt = [x + Math.max(0, t - h), y + Math.min(t, h)];
    const b: Pt = [x + Math.min(t, w), y + Math.max(0, t - w)];
    pts.push(...(flip ? [b, a] : [a, b]));
    flip = !flip;
  }
  if (pts.length < 2) return "";
  return detailStroke(pts, o);
}

export function variants(
  gen: (o: RoughOptions) => string,
  o: RoughOptions,
  n = 3,
): string[] {
  return Array.from({ length: n }, (_, i) => gen({ ...o, boilSeed: o.seed + (i + 1) * BOIL_SEED_STEP }));
}

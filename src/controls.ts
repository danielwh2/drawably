import { SketchLifetime } from "./lifecycle.js";
import { randomSeed } from "./prng.js";
import {
  type RoughOptions,
  roughCheckmark,
  roughArrow,
  roughCircle,
  roughEllipse,
  roughLine,
  roughRoundedRect,
  scribbleFill,
  variants,
} from "./rough.js";

export interface DrawablyOptions {
  seed?: number;
  roughness?: number;
  boil?: number;
  stroke?: string;
  fill?: string;
  paper?: string;
  width?: number;
}

export interface Sketch {
  resketch(seed?: number): void;
  destroy(): void;
}

interface Layer {
  className: string;
  pathLength?: boolean;
  gen(w: number, h: number, o: RoughOptions): string;
}

const SVG_NS = "http://www.w3.org/2000/svg";
// The frame counter in style.css cycles through indices 0, 1 and 2.
const BOIL_FRAMES = 3;
const INSET = 3;
const BUTTON_RADIUS = 8;
const FIELD_RADIUS = 6;
const CHECKBOX_RADIUS = 5;
const FOCUS_RADIUS_INCREASE = 2;
const FALLBACK_WIDTH = 120;
const FALLBACK_HEIGHT = 36;

function roughOptions(opts: DrawablyOptions): RoughOptions {
  return { seed: opts.seed ?? randomSeed(), roughness: opts.roughness ?? 1, boil: opts.boil ?? 0.3 };
}

function overrideStyle(style: CSSStyleDeclaration, name: string, value: string) {
  const previous = style.getPropertyValue(name);
  const priority = style.getPropertyPriority(name);
  style.setProperty(name, value);
  const applied = style.getPropertyValue(name);
  return () => {
    // A consumer may have replaced the override since it was applied.
    if (style.getPropertyValue(name) === applied && !style.getPropertyPriority(name)) {
      style.setProperty(name, previous, priority);
    }
  };
}

function applyTheme({ style }: HTMLElement | SVGElement, opts: DrawablyOptions) {
  const restore: (() => void)[] = [];
  if (opts.stroke) restore.push(overrideStyle(style, "--drawably-stroke", opts.stroke));
  if (opts.fill) restore.push(overrideStyle(style, "--drawably-fill", opts.fill));
  if (opts.paper) restore.push(overrideStyle(style, "--drawably-paper", opts.paper));
  if (opts.width !== undefined) restore.push(overrideStyle(style, "--drawably-width", String(opts.width)));
  return () => restore.forEach((undo) => undo());
}

function createSvg(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "drawably-svg");
  svg.setAttribute("aria-hidden", "true");
  return svg;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

// each layer is drawn once per box; a control has one, an inline decoration
// has one per line it wraps onto
function paint(svg: SVGSVGElement, layers: Layer[], boxes: Box[], o: RoughOptions) {
  const w = Math.max(...boxes.map((b) => b.x + b.w));
  const h = Math.max(...boxes.map((b) => b.y + b.h));
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.textContent = "";
  for (const layer of layers) {
    boxes.forEach((box, k) => {
      const ds = variants((lo) => layer.gen(box.w, box.h, lo), { ...o, seed: o.seed + k }, o.boil ? BOIL_FRAMES : 1);
      ds.forEach((d, i) => {
        const p = document.createElementNS(SVG_NS, "path");
        p.setAttribute("d", d);
        p.setAttribute("class", ds.length > 1 ? `drawably-boil ${layer.className}` : layer.className);
        p.dataset.i = String(i);
        if (layer.pathLength) p.setAttribute("pathLength", "1");
        if (box.x || box.y) p.setAttribute("transform", `translate(${box.x} ${box.y})`);
        svg.append(p);
      });
    });
  }
}

function elementBox(el: HTMLElement): Box[] {
  return [{ x: 0, y: 0, w: el.offsetWidth || FALLBACK_WIDTH, h: el.offsetHeight || FALLBACK_HEIGHT }];
}

// an inline element that wraps is several boxes; its absolutely positioned
// svg lands on the first one's corner, so the svg is offset and sized to
// cover them all and each line gets its own drawing
function lineBoxes(el: HTMLElement, svg: SVGSVGElement): Box[] {
  const rects = [...el.getClientRects()];
  if (rects.length < 2) {
    svg.style.cssText = "";
    return elementBox(el);
  }
  const [first] = rects;
  const left = Math.min(...rects.map((r) => r.left));
  const top = Math.min(...rects.map((r) => r.top));
  const right = Math.max(...rects.map((r) => r.right));
  const bottom = Math.max(...rects.map((r) => r.bottom));
  svg.style.cssText = `left:${left - first.left}px;top:${top - first.top}px;width:${right - left}px;height:${bottom - top}px`;
  return rects.map((r) => ({ x: r.left - left, y: r.top - top, w: r.width, h: r.height }));
}

// ResizeObserver ignores inline boxes, so a wrapping decoration watches the
// block that lays it out
function blockAncestor(el: HTMLElement): Element | null {
  let p = el.parentElement;
  while (p && getComputedStyle(p).display === "inline") p = p.parentElement;
  return p;
}

function observeResize(draw: () => void, ...targets: (Element | null)[]) {
  if (typeof ResizeObserver === "undefined") return;
  const observer = new ResizeObserver(draw);
  for (const target of targets) if (target) observer.observe(target);
  return observer;
}

function attachChrome(
  el: HTMLElement,
  layers: Layer[],
  opts: DrawablyOptions,
  { classes = [], interactive, inline }: { classes?: string[]; interactive?: boolean; inline?: boolean } = {},
): Sketch {
  if (!(el instanceof HTMLElement)) throw new Error("drawably: expected an HTMLElement");
  const life = new SketchLifetime();
  const added = ["drawably-host", ...classes].filter((cls) => !el.classList.contains(cls));
  // Measuring an unstyled button during reattachment restarts its hover transition.
  el.classList.add("drawably-host", ...classes);
  const restoreTheme = applyTheme(el, opts);

  const svg = createSvg();
  el.prepend(svg);

  const rough = roughOptions(opts);
  const draw = () => paint(svg, layers, inline ? lineBoxes(el, svg) : elementBox(el), rough);
  draw();
  const ro = observeResize(draw, el, inline ? blockAncestor(el) : null);

  const resketch = (s?: number) => {
    if (life.destroyed) return;
    rough.seed = s ?? randomSeed();
    draw();
  };

  const reducedMotion =
    interactive && typeof matchMedia !== "undefined" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
  const onPointer = () => {
    if (!reducedMotion?.matches) resketch();
  };
  if (interactive) {
    el.addEventListener("pointerenter", onPointer);
    el.addEventListener("pointerdown", onPointer);
  }

  return {
    resketch,
    destroy: life.onDestroy(() => {
      ro?.disconnect();
      el.removeEventListener("pointerenter", onPointer);
      el.removeEventListener("pointerdown", onPointer);
      svg.remove();
      el.classList.remove(...added);
      restoreTheme();
    }),
  };
}

const outlineRect =
  (r: number): Layer["gen"] =>
  (w, h, o) =>
    roughRoundedRect(INSET, INSET, w - 2 * INSET, h - 2 * INSET, r, o);

const focusRect =
  (r: number): Layer["gen"] =>
  (w, h, o) =>
    roughRoundedRect(-1, -1, w + 2, h + 2, r, o);

function scribbleLayer(inset: number): Layer {
  return {
    className: "drawably-scribble",
    gen: (w, h, o) => scribbleFill(inset, inset, w - 2 * inset, h - 2 * inset, o),
  };
}

export type DrawablyButtonState = "idle" | "loading" | "error" | "success";

export interface DrawablyButtonOptions extends DrawablyOptions {
  variant?: "outline" | "solid" | "scribble";
  state?: DrawablyButtonState;
  tone?: "neutral" | "danger";
}

export interface ButtonSketch extends Sketch {
  setState(state: DrawablyButtonState): void;
}

export function drawablyButton(el: HTMLElement, opts: DrawablyButtonOptions = {}): ButtonSketch {
  const variant = opts.variant ?? "outline";
  const layers: Layer[] = [];
  if (variant === "solid") layers.push({ className: "drawably-blob", gen: outlineRect(BUTTON_RADIUS) });
  if (variant === "scribble") layers.push(scribbleLayer(INSET + 2));
  layers.push({ className: "drawably-outline", gen: outlineRect(BUTTON_RADIUS) });
  layers.push({ className: "drawably-focus", gen: focusRect(BUTTON_RADIUS + FOCUS_RADIUS_INCREASE) });
  const classes = ["drawably-button", `drawably-button--${variant}`];
  if (opts.tone) classes.push(`drawably-button--${opts.tone}`);
  const sketch = attachChrome(el, layers, opts, { classes, interactive: true });
  const life = new SketchLifetime();
  const setState = (state: DrawablyButtonState) => {
    if (life.destroyed) return;
    if (state === "idle") delete el.dataset.state;
    else el.dataset.state = state;
  };
  if (opts.state) setState(opts.state);
  return {
    resketch: sketch.resketch,
    setState,
    destroy: life.onDestroy(() => {
      sketch.destroy();
      delete el.dataset.state;
    }),
  };
}

export function drawablyCard(el: HTMLElement, opts: DrawablyOptions = {}): Sketch {
  return attachChrome(el, [{ className: "drawably-outline", gen: outlineRect(10) }], opts, { classes: ["drawably-card"] });
}

function syncedControl(
  el: HTMLElement,
  type: "checkbox" | "radio",
  layers: Layer[],
  opts: DrawablyOptions,
  cls: string,
): Sketch {
  const input = el?.querySelector?.<HTMLInputElement>(`input[type="${type}"]`);
  if (!input) throw new Error(`drawably: ${cls} wrapper needs an <input type="${type}">`);
  const sync = () => el.toggleAttribute("data-checked", input.checked);
  sync();
  // ponytail: a radio unchecks silently when a sibling is picked — one document
  // listener re-reads state on any change instead of tracking the group
  const target = type === "radio" ? document : input;
  target.addEventListener("change", sync);
  // Reset applies the defaults after the event and fires no change event.
  const form = input.form;
  let resetTimer: number | undefined;
  const onReset = () => {
    window.clearTimeout(resetTimer);
    resetTimer = window.setTimeout(sync);
  };
  form?.addEventListener("reset", onReset);
  const sketch = attachChrome(el, layers, opts, { classes: [cls], interactive: true });
  const life = new SketchLifetime();
  return {
    resketch: sketch.resketch,
    destroy: life.onDestroy(() => {
      target.removeEventListener("change", sync);
      form?.removeEventListener("reset", onReset);
      window.clearTimeout(resetTimer);
      sketch.destroy();
      delete el.dataset.checked;
    }),
  };
}

export function drawablyCheckbox(el: HTMLElement, opts: DrawablyOptions = {}): Sketch {
  return syncedControl(
    el,
    "checkbox",
    [
      { className: "drawably-outline", gen: outlineRect(CHECKBOX_RADIUS) },
      {
        className: "drawably-check",
        pathLength: true,
        gen: (w, h, o) => roughCheckmark(w * 0.24, h * 0.2, w * 0.52, h * 0.5, o),
      },
      { className: "drawably-focus", gen: focusRect(CHECKBOX_RADIUS + FOCUS_RADIUS_INCREASE) },
    ],
    opts,
    "drawably-checkbox",
  );
}

export function drawablyRadio(el: HTMLElement, opts: DrawablyOptions = {}): Sketch {
  return syncedControl(
    el,
    "radio",
    [
      {
        className: "drawably-outline",
        gen: (w, h, o) => roughCircle(w / 2, h / 2, Math.min(w, h) / 2 - INSET, o),
      },
      {
        className: "drawably-dot",
        gen: (w, h, o) => roughCircle(w / 2, h / 2, Math.min(w, h) * 0.18, o),
      },
      {
        className: "drawably-focus",
        gen: (w, h, o) => roughCircle(w / 2, h / 2, Math.min(w, h) / 2 + 1, o),
      },
    ],
    opts,
    "drawably-radio",
  );
}

export function drawablyToggle(el: HTMLElement, opts: DrawablyOptions = {}): Sketch {
  return syncedControl(
    el,
    "checkbox",
    [
      { className: "drawably-outline", gen: (w, h, o) => outlineRect((h - 2 * INSET) / 2)(w, h, o) },
      {
        className: "drawably-blob drawably-knob",
        gen: (_w, h, o) => roughCircle(h / 2, h / 2, h / 2 - INSET - 3, o),
      },
      { className: "drawably-focus", gen: focusRect(12) },
    ],
    opts,
    "drawably-toggle",
  );
}

export function drawablyDivider(el: HTMLElement, opts: DrawablyOptions = {}): Sketch {
  return attachChrome(
    el,
    [{ className: "drawably-outline", gen: (w, h, o) => roughLine(INSET, h / 2, w - INSET, h / 2, o) }],
    opts,
    { classes: ["drawably-divider"] },
  );
}

function fieldBox(el: HTMLElement, field: string, cls: string, extra: Layer[], opts: DrawablyOptions): Sketch {
  if (!el?.querySelector?.(field)) throw new Error(`drawably: ${cls} wrapper needs a <${field}>`);
  return attachChrome(
    el,
    [
      { className: "drawably-outline", gen: outlineRect(FIELD_RADIUS) },
      ...extra,
      { className: "drawably-focus", gen: focusRect(FIELD_RADIUS + FOCUS_RADIUS_INCREASE) },
    ],
    opts,
    { classes: [cls], inline: true },
  );
}

export function drawablyInput(el: HTMLElement, opts: DrawablyOptions = {}): Sketch {
  return fieldBox(el, "input", "drawably-inputbox", [], opts);
}

export function drawablyTextarea(el: HTMLElement, opts: DrawablyOptions = {}): Sketch {
  return fieldBox(el, "textarea", "drawably-textarea", [], opts);
}

// chevron sits in the right-hand gutter the select's CSS padding reserves;
// at this size full roughness turns the V into noise, so it takes a fraction
const CHEVRON_W = 12;
const CHEVRON_H = 6;
const CHEVRON_RIGHT = 12;
const CHEVRON_ROUGHNESS = 0.4;

// ponytail: options are measured once at attach; re-attach if they change
function reserveWidestOption(select: HTMLSelectElement) {
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return;
  const cs = getComputedStyle(select);
  ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const widest = Math.max(0, ...[...select.options].map((o) => ctx.measureText(o.text).width));
  const pad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
  return overrideStyle(select.style, "min-width", `${Math.ceil(widest + pad)}px`);
}

// Chromium's base-select renders the select's children inside the picker, so
// a real SVG can sit in there like any other chrome. It has no size until the
// picker opens; the observer draws it at the size it gets. Other engines keep
// the OS popup and ignore the element.
function pickerFrame(select: HTMLSelectElement, rough: RoughOptions) {
  const frame = createSvg();
  frame.classList.add("drawably-picker");
  select.append(frame);
  const draw = () => {
    const w = frame.clientWidth;
    const h = frame.clientHeight;
    if (w && h) paint(frame, [{ className: "drawably-outline", gen: outlineRect(FIELD_RADIUS) }], [{ x: 0, y: 0, w, h }], rough);
  };
  const ro = observeResize(draw, frame);
  return {
    draw,
    destroy() {
      ro?.disconnect();
      frame.remove();
    },
  };
}

// the picker's check fills its 0.875em (14px) box bar a 2px inset for the
// stroke and jitter, landing at the checkbox's ~11px check size. A data URI
// can't read custom properties, so it is a mask and the CSS supplies the colour
const CHECK_BOX = 14;
const CHECK_INSET = 2;
function checkMask(o: RoughOptions): string {
  const side = CHECK_BOX - CHECK_INSET * 2;
  const d = roughCheckmark(CHECK_INSET, CHECK_INSET, side, side, o);
  const svg = `<svg xmlns='${SVG_NS}' viewBox='0 0 ${CHECK_BOX} ${CHECK_BOX}'><path d='${d}' fill='none' stroke='#000' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export function drawablySelect(el: HTMLElement, opts: DrawablyOptions = {}): Sketch {
  const chevron: Layer = {
    className: "drawably-chevron",
    gen: (w, h, o) => {
      const x = w - CHEVRON_RIGHT - CHEVRON_W;
      const y = h / 2 - CHEVRON_H / 2;
      const co = { ...o, roughness: o.roughness * CHEVRON_ROUGHNESS };
      return (
        roughLine(x, y, x + CHEVRON_W / 2, y + CHEVRON_H, co) +
        roughLine(x + CHEVRON_W / 2, y + CHEVRON_H, x + CHEVRON_W, y, { ...co, seed: o.seed + 1 })
      );
    },
  };
  const rough = roughOptions(opts);
  const sketch = fieldBox(el, "select", "drawably-select", [chevron], { ...opts, ...rough });
  const select = el.querySelector("select")!;
  const restoreWidth = reserveWidestOption(select);
  const frame = pickerFrame(select, rough);
  const mark = () => overrideStyle(select.style, "--drawably-check", checkMask(rough));
  let restoreMark = mark();
  const life = new SketchLifetime();
  return {
    resketch(s?: number) {
      if (life.destroyed) return;
      rough.seed = s ?? randomSeed();
      sketch.resketch(rough.seed);
      frame.draw();
      restoreMark();
      restoreMark = mark();
    },
    destroy: life.onDestroy(() => {
      sketch.destroy();
      frame.destroy();
      restoreWidth?.();
      restoreMark();
    }),
  };
}

export interface DrawablyBadgeOptions extends DrawablyOptions {
  variant?: "outline" | "scribble";
}

export function drawablyBadge(el: HTMLElement, opts: DrawablyBadgeOptions = {}): Sketch {
  const variant = opts.variant ?? "outline";
  const layers: Layer[] = [];
  if (variant === "scribble") layers.push(scribbleLayer(INSET + 1));
  layers.push({ className: "drawably-outline", gen: outlineRect(2) });
  return attachChrome(el, layers, opts, { classes: ["drawably-badge", `drawably-badge--${variant}`], inline: true });
}

export interface DrawablyListOptions extends DrawablyOptions {
  marker?: "dash" | "check";
}

// marker geometry in the list's left padding (see .drawably-list); y follows
// the li's line-height so it sits on the first line
const MARKER_LEFT = -18;
const MARKER_W = 10;
const MARKER_LINE = 22;

// ponytail: only the <li> present at attach time are sketched — a
// MutationObserver would cover dynamic lists if anyone needs it
export function drawablyList(el: HTMLElement, opts: DrawablyListOptions = {}): Sketch {
  if (!(el instanceof HTMLElement)) throw new Error("drawably: expected an HTMLElement");
  const marker = opts.marker ?? "dash";
  const seed = opts.seed ?? randomSeed();
  const items = [...el.querySelectorAll<HTMLLIElement>(":scope > li")];
  const sketches = items.map((li, i) => {
    const layer: Layer = {
      className: "drawably-marker",
      gen: (_w, _h, o) => {
        const y = (parseFloat(getComputedStyle(li).lineHeight) || MARKER_LINE) / 2;
        return marker === "check"
          ? roughCheckmark(MARKER_LEFT, y - MARKER_W / 2, MARKER_W, MARKER_W, o)
          : roughLine(MARKER_LEFT, y, MARKER_LEFT + MARKER_W, y, o);
      },
    };
    return attachChrome(li, [layer], { ...opts, seed: seed + i });
  });
  el.classList.add("drawably-list");
  const life = new SketchLifetime();
  return {
    resketch(s?: number) {
      if (life.destroyed) return;
      const base = s ?? randomSeed();
      sketches.forEach((sk, i) => sk.resketch(base + i));
    },
    destroy: life.onDestroy(() => {
      for (const sk of sketches) sk.destroy();
      el.classList.remove("drawably-list");
    }),
  };
}

// underline sits just under the text box; circle overshoots it the way a hand
// loops around a word rather than tracing its edges (tuned on 16–48px Inter)
const UNDERLINE_GAP = 2;
const CIRCLE_PAD_X = 1.15;
const CIRCLE_PAD_Y = 1.4;
const CIRCLE_PAD = 4;

export function drawablyUnderline(el: HTMLElement, opts: DrawablyOptions = {}): Sketch {
  return attachChrome(
    el,
    [{ className: "drawably-outline", gen: (w, h, o) => roughLine(0, h + UNDERLINE_GAP, w, h + UNDERLINE_GAP, o) }],
    opts,
    { classes: ["drawably-underline"], inline: true, interactive: true },
  );
}

export function drawablyHighlight(el: HTMLElement, opts: DrawablyOptions = {}): Sketch {
  return attachChrome(
    el,
    [{ className: "drawably-wash", gen: (w, h, o) => scribbleFill(0, 0, w, h, o) }],
    opts,
    { classes: ["drawably-highlight"], inline: true },
  );
}

export function drawablyCircle(el: HTMLElement, opts: DrawablyOptions = {}): Sketch {
  return attachChrome(
    el,
    [
      {
        className: "drawably-outline",
        gen: (w, h, o) =>
          roughEllipse(w / 2, h / 2, (w / 2) * CIRCLE_PAD_X + CIRCLE_PAD, (h / 2) * CIRCLE_PAD_Y + CIRCLE_PAD, o),
      },
    ],
    opts,
    { classes: ["drawably-circle"], inline: true, interactive: true },
  );
}

// breathing room between an anchor's box edge and the arrow's end
const ARROW_GAP = 6;

// ponytail: the overlay lives on <body> in document coordinates, so anchors
// inside a scrolling container drift on scroll — re-parent to the nearest
// common ancestor if that ever matters
export function drawablyArrow(from: HTMLElement, to: HTMLElement, opts: DrawablyOptions = {}): Sketch {
  if (!(from instanceof HTMLElement) || !(to instanceof HTMLElement))
    throw new Error("drawably: arrow needs two anchor elements");

  const svg = createSvg();
  svg.classList.add("drawably-arrow");
  applyTheme(svg, opts);
  document.body.append(svg);

  const rough = roughOptions(opts);

  function draw() {
    const a = from.getBoundingClientRect();
    const b = to.getBoundingClientRect();
    const left = Math.min(a.left, b.left);
    const top = Math.min(a.top, b.top);
    const w = Math.max(a.right, b.right) - left;
    const h = Math.max(a.bottom, b.bottom) - top;
    svg.style.left = `${left + scrollX}px`;
    svg.style.top = `${top + scrollY}px`;
    svg.style.width = `${w}px`;
    svg.style.height = `${h}px`;

    const ax = a.left - left + a.width / 2;
    const ay = a.top - top + a.height / 2;
    const bx = b.left - left + b.width / 2;
    const by = b.top - top + b.height / 2;
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    // distance along the centre line from a box's centre to its edge; `|| 0`
    // turns the 0/0 of a zero-size box into "no inset"
    const exit = (r: DOMRect) => Math.min(r.width / 2 / Math.abs(ux) || 0, r.height / 2 / Math.abs(uy) || 0);
    const t0 = Math.min(exit(a) + ARROW_GAP, len / 2);
    const t1 = Math.min(exit(b) + ARROW_GAP, len / 2);
    const x1 = ax + ux * t0;
    const y1 = ay + uy * t0;
    const x2 = bx - ux * t1;
    const y2 = by - uy * t1;
    paint(
      svg,
      [{ className: "drawably-outline", gen: (_w, _h, o) => roughArrow(x1, y1, x2, y2, o) }],
      [{ x: 0, y: 0, w, h }],
      rough,
    );
  }
  draw();

  const ro = observeResize(draw, from, to);
  addEventListener("resize", draw);

  const life = new SketchLifetime();
  return {
    resketch(s?: number) {
      if (life.destroyed) return;
      rough.seed = s ?? randomSeed();
      draw();
    },
    destroy: life.onDestroy(() => {
      ro?.disconnect();
      removeEventListener("resize", draw);
      svg.remove();
    }),
  };
}

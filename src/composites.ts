import {
  type DrawablyBadgeOptions,
  type DrawablyOptions,
  drawablyArrow,
  drawablyBadge,
  drawablyButton,
  drawablyCard,
  drawablyCheckbox,
  drawablyDivider,
  drawablyHighlight,
  drawablyList,
  drawablyUnderline,
  type Sketch,
} from "./controls.js";
import { SketchLifetime } from "./lifecycle.js";
import { randomSeed } from "./prng.js";

// composites: several pen strokes on one piece, seeded from one base so a
// chosen seed reproduces the whole thing, torn down together

function group(el: HTMLElement, cls: string, parts: Sketch[], life = new SketchLifetime()): Sketch {
  el.classList.add(cls);
  return {
    resketch(s?: number) {
      if (life.destroyed) return;
      const base = s ?? randomSeed();
      parts.forEach((p, i) => p.resketch(base + i));
    },
    destroy: life.onDestroy(() => {
      for (const p of parts) p.destroy();
      el.classList.remove(cls);
    }),
  };
}

const seeded = (opts: DrawablyOptions, offset = 0) => ({ ...opts, seed: (opts.seed ?? randomSeed()) + offset });

function clampIndex(index: number, length: number) {
  return Math.max(0, Math.min(length - 1, Math.trunc(index) || 0));
}

function need(el: HTMLElement, cls: string): void {
  if (!(el instanceof HTMLElement)) throw new Error(`drawably: ${cls} expected an HTMLElement`);
}

// badge around the whole chip, checkbox on the input's own wrapper
export function drawablyChip(el: HTMLElement, opts: DrawablyOptions = {}): Sketch {
  need(el, "chip");
  const box = el.querySelector<HTMLInputElement>('input[type="checkbox"]')?.parentElement;
  if (!box || box === el) throw new Error('drawably: chip needs <input type="checkbox"> inside its own wrapper element');
  const base = seeded(opts);
  return group(el, "drawably-chip", [drawablyBadge(el, base), drawablyCheckbox(box, seeded(base, 1))]);
}

export interface DrawablyTabsOptions extends DrawablyOptions {
  active?: number;
}

export interface TabsSketch extends Sketch {
  setActive(index: number): void;
}

// underline follows the active tab: the index given, else the child with
// aria-selected="true", else the first
export function drawablyTabs(el: HTMLElement, opts: DrawablyTabsOptions = {}): TabsSketch {
  need(el, "tabs");
  const tabs = [...el.children].filter((c): c is HTMLElement => c instanceof HTMLElement);
  if (!tabs.length) throw new Error("drawably: tabs needs child elements");
  const base = seeded(opts);
  let line: Sketch | null = null;
  const life = new SketchLifetime();
  const setActive = (index: number) => {
    if (life.destroyed) return;
    line?.destroy();
    const tab = tabs[clampIndex(index, tabs.length)];
    for (const t of tabs) t.setAttribute("aria-selected", String(t === tab));
    line = drawablyUnderline(tab, base);
  };
  setActive(opts.active ?? tabs.findIndex((t) => t.getAttribute("aria-selected") === "true"));
  el.classList.add("drawably-tabs");
  return {
    setActive,
    resketch(s?: number) {
      if (life.destroyed) return;
      base.seed = s ?? randomSeed();
      line?.resketch(base.seed);
    },
    destroy: life.onDestroy(() => {
      line?.destroy();
      el.classList.remove("drawably-tabs");
    }),
  };
}

// card around the tip, arrow from it to the target
export function drawablyTooltip(tip: HTMLElement, target: HTMLElement, opts: DrawablyOptions = {}): Sketch {
  need(tip, "tooltip");
  need(target, "tooltip");
  const base = seeded(opts);
  return group(tip, "drawably-tooltip", [drawablyCard(tip, base), drawablyArrow(tip, target, seeded(base, 1))]);
}

// card around the alert, badge on an optional [data-tag] child
export function drawablyAlert(el: HTMLElement, opts: DrawablyOptions = {}): Sketch {
  need(el, "alert");
  const base = seeded(opts);
  const parts = [drawablyCard(el, base)];
  const tag = el.querySelector<HTMLElement>(":scope > [data-tag]");
  if (tag) parts.push(drawablyBadge(tag, seeded(base, 1)));
  return group(el, "drawably-alert", parts);
}

export function drawablySteps(el: HTMLElement, opts: DrawablyOptions = {}): Sketch {
  need(el, "steps");
  return group(el, "drawably-steps", [drawablyList(el, { ...opts, marker: "check" })]);
}

// keys are drawn with a steadier hand than prose
const KBD_ROUGHNESS = 0.6;

export function drawablyKbd(el: HTMLElement, opts: DrawablyBadgeOptions = {}): Sketch {
  need(el, "kbd");
  return group(el, "drawably-kbd", [drawablyBadge(el, { ...opts, roughness: (opts.roughness ?? 1) * KBD_ROUGHNESS })]);
}

// highlight on the first element child, divider on an optional <footer>
export function drawablyQuote(el: HTMLElement, opts: DrawablyOptions = {}): Sketch {
  need(el, "quote");
  const line = el.firstElementChild;
  if (!(line instanceof HTMLElement)) throw new Error("drawably: quote needs an element child to highlight");
  const base = seeded(opts);
  const parts = [drawablyHighlight(line, base)];
  const foot = el.querySelector<HTMLElement>(":scope > footer");
  if (foot) parts.push(drawablyDivider(foot, seeded(base, 1)));
  return group(el, "drawably-quote", parts);
}

export interface DrawablyPagerOptions extends DrawablyOptions {
  active?: number;
}

export interface PagerSketch extends Sketch {
  setPage(index: number): void;
}

// every child button is outlined; the current page is solid. changing page
// redraws only the two buttons that swap
export function drawablyPager(el: HTMLElement, opts: DrawablyPagerOptions = {}): PagerSketch {
  need(el, "pager");
  const buttons = [...el.querySelectorAll<HTMLElement>(":scope > button")];
  if (!buttons.length) throw new Error("drawably: pager needs child <button>s");
  const base = seeded(opts);
  const initial = opts.active ?? buttons.findIndex((b) => b.matches('[aria-current]:not([aria-current="false"])'));
  let current = clampIndex(initial, buttons.length);
  const draw = (i: number) => {
    const button = buttons[i];
    const active = i === current;
    // The pager owns the variant even when the initial markup already sets one.
    button.classList.remove("drawably-button--solid", "drawably-button--outline");
    const sketch = drawablyButton(button, { ...base, seed: base.seed + i, variant: active ? "solid" : "outline" });
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
    return sketch;
  };
  const parts = buttons.map((_, i) => draw(i));
  const life = new SketchLifetime();
  const pager = group(el, "drawably-pager", parts, life);
  const setPage = (index: number) => {
    if (life.destroyed) return;
    const next = clampIndex(index, buttons.length);
    if (next === current) return;
    const prev = current;
    current = next;
    for (const i of [prev, next]) {
      parts[i].destroy();
      parts[i] = draw(i);
    }
  };
  return {
    setPage,
    resketch(s?: number) {
      if (life.destroyed) return;
      base.seed = s ?? randomSeed();
      pager.resketch(base.seed);
    },
    destroy: pager.destroy,
  };
}

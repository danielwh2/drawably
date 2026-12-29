import { describe, expect, it } from "vitest";
import { drawablyBadge, drawablyList } from "../src/controls.js";
import {
  drawablyAlert,
  drawablyChip,
  drawablyKbd,
  drawablyPager,
  drawablyQuote,
  drawablySteps,
  drawablyTabs,
  drawablyTooltip,
} from "../src/composites.js";

function mount(html: string) {
  document.body.innerHTML = html;
  return document.body.firstElementChild as HTMLElement;
}

const svgs = (el: Element) => el.querySelectorAll("svg.drawably-svg").length;
const paths = (el: Element) => [...el.querySelectorAll("path")].map((path) => path.getAttribute("d"));

it.each([
  ["tabs", drawablyTabs],
  ["pager", drawablyPager],
] as const)("a second destroy and late updates leave the replacement %s intact", (_, attach) => {
  const el = mount(`<div><button>1</button><button>2</button></div>`);
  const previous = attach(el, { seed: 1 });
  previous.destroy();
  const current = attach(el, { seed: 2 });
  const before = el.outerHTML;
  previous.destroy();
  expect(el.outerHTML).toBe(before);
  if ("setPage" in previous) previous.setPage(1);
  else previous.setActive(1);
  expect(el.outerHTML).toBe(before);
  current.destroy();
});

describe("drawablyChip", () => {
  it("badges the chip and boxes the checkbox wrapper", () => {
    const el = mount(`<label><span><input type="checkbox" checked /></span> pen</label>`);
    const sketch = drawablyChip(el, { seed: 1 });
    expect(el.classList.contains("drawably-chip")).toBe(true);
    expect(el.classList.contains("drawably-badge")).toBe(true);
    expect(el.querySelector("span")?.classList.contains("drawably-checkbox")).toBe(true);
    expect(el.querySelector("span")?.dataset.checked).toBe("");
    const initial = paths(el);
    sketch.resketch(0);
    expect(paths(el)).not.toEqual(initial);
    sketch.resketch(1);
    expect(paths(el)).toEqual(initial);
    sketch.destroy();
    expect(svgs(el)).toBe(0);
    expect(el.className).toBe("");
  });

  it("throws when the checkbox has no wrapper of its own", () => {
    const el = mount(`<label><input type="checkbox" /> pen</label>`);
    expect(() => drawablyChip(el)).toThrow(/wrapper/);
  });
});

describe("drawablyTabs", () => {
  it("keeps one active tab when a computed index is fractional or missing", () => {
    const el = mount(`<div><span>a</span><span>b</span><span>c</span></div>`);
    const sketch = drawablyTabs(el, { active: 1.5, seed: 1 });
    expect(el.querySelector('[aria-selected="true"]')?.textContent).toBe("b");
    sketch.setActive(NaN);
    expect(el.querySelector('[aria-selected="true"]')?.textContent).toBe("a");
    expect(svgs(el)).toBe(1);
    sketch.destroy();
  });

  it("underlines the aria-selected tab and moves on setActive", () => {
    const el = mount(`<div><span>a</span><span aria-selected="true">b</span><span>c</span></div>`);
    const tabs = [...el.children] as HTMLElement[];
    const sketch = drawablyTabs(el, { seed: 1 });
    expect(tabs[1].classList.contains("drawably-underline")).toBe(true);
    sketch.setActive(2);
    expect(tabs[1].classList.contains("drawably-underline")).toBe(false);
    expect(tabs[2].classList.contains("drawably-underline")).toBe(true);
    expect(tabs[2].getAttribute("aria-selected")).toBe("true");
    sketch.destroy();
    expect(svgs(el)).toBe(0);
  });
});

describe("drawablyTooltip", () => {
  it("cards the tip and draws an arrow to the target", () => {
    mount(`<div><span id="tip">undo</span><button id="t">Done</button></div>`);
    const tip = document.getElementById("tip")!;
    const sketch = drawablyTooltip(tip, document.getElementById("t")!, { seed: 1 });
    expect(tip.classList.contains("drawably-card")).toBe(true);
    expect(document.body.querySelector("svg.drawably-arrow")).not.toBeNull();
    sketch.destroy();
    expect(document.body.querySelector("svg.drawably-arrow")).toBeNull();
  });
});

describe("drawablyAlert", () => {
  it("cards the box and badges a data-tag child when present", () => {
    const el = mount(`<div><span data-tag>new</span> hello</div>`);
    const sketch = drawablyAlert(el, { seed: 1 });
    expect(el.classList.contains("drawably-card")).toBe(true);
    expect(el.querySelector("[data-tag]")?.classList.contains("drawably-badge")).toBe(true);
    sketch.destroy();
    expect(svgs(el)).toBe(0);
  });

  it("works without a tag", () => {
    const el = mount(`<div>hello</div>`);
    drawablyAlert(el, { seed: 1 });
    expect(svgs(el)).toBe(1);
  });
});

describe("drawablySteps / drawablyKbd / drawablyQuote", () => {
  it("steps is a check-marked list", () => {
    const el = mount(`<ol><li>a</li><li>b</li></ol>`);
    const list = el.cloneNode(true) as HTMLElement;
    drawablyList(list, { seed: 1, marker: "check" });
    drawablySteps(el, { seed: 1 });
    expect(el.classList.contains("drawably-list")).toBe(true);
    expect(el.querySelectorAll("path.drawably-marker").length).toBeGreaterThan(0);
    expect(paths(el)).toEqual(paths(list));
  });

  it("kbd is a badge with a steadier hand", () => {
    const el = mount(`<kbd>⌘K</kbd>`);
    const badge = el.cloneNode(true) as HTMLElement;
    drawablyBadge(badge, { seed: 1, roughness: 0.6 });
    drawablyKbd(el, { seed: 1 });
    expect(el.classList.contains("drawably-badge")).toBe(true);
    expect(el.classList.contains("drawably-kbd")).toBe(true);
    expect(paths(el)).toEqual(paths(badge));
  });

  it("quote highlights the first child and rules the footer", () => {
    const el = mount(`<blockquote><span>less</span><footer>me</footer></blockquote>`);
    const sketch = drawablyQuote(el, { seed: 1 });
    expect(el.querySelector("span")?.classList.contains("drawably-highlight")).toBe(true);
    expect(el.querySelector("footer")?.classList.contains("drawably-divider")).toBe(true);
    sketch.destroy();
    expect(svgs(el)).toBe(0);
  });
});

describe("drawablyPager", () => {
  it("applies the button and variant classes before measuring a page swap", () => {
    const el = mount(`<nav><button>1</button><button>2</button></nav>`);
    const page = el.querySelectorAll("button")[1];
    const pager = drawablyPager(el, { seed: 1 });
    const styledAtMeasurement: boolean[] = [];
    // A layout read while the button class is absent restarts the hover transition.
    Object.defineProperty(page, "offsetWidth", {
      get() {
        styledAtMeasurement.push(page.matches(".drawably-host.drawably-button.drawably-button--solid"));
        return 96;
      },
    });
    pager.setPage(1);
    expect(styledAtMeasurement.length).toBeGreaterThan(0);
    expect(styledAtMeasurement).not.toContain(false);
    pager.destroy();
  });

  it("replaces server-rendered variants when changing the current page", () => {
    const el = mount(`<nav>
      <button class="page drawably-button--solid" aria-current="page">1</button>
      <button class="page drawably-button--outline">2</button>
    </nav>`);
    const pager = drawablyPager(el);
    const [first, second] = el.querySelectorAll("button");
    pager.setPage(1);
    expect(first.matches(".page.drawably-button--outline:not(.drawably-button--solid)")).toBe(true);
    expect(second.matches(".page.drawably-button--solid:not(.drawably-button--outline)")).toBe(true);
    expect(first.querySelector(".drawably-blob")).toBeNull();
    expect(second.querySelector(".drawably-blob")).not.toBeNull();
    pager.destroy();
  });

  it.each([[-1, "a"], [2, "b"], [0.5, "a"], [NaN, "a"]] as const)(
    "normalises index %s on mount and page change",
    (active, expected) => {
      const el = mount(`<nav><button>a</button><button>b</button></nav>`);
      const sketch = drawablyPager(el, { active, seed: 1 });
      const current = () => el.querySelector('.drawably-button--solid[aria-current="page"]')?.textContent;
      expect(current()).toBe(expected);
      sketch.setPage(expected === "a" ? 1 : 0);
      expect(current()).toBe(expected === "a" ? "b" : "a");
      sketch.setPage(active);
      expect(current()).toBe(expected);
      expect(svgs(el)).toBe(2);
      sketch.destroy();
    },
  );

  it("skips an explicit aria-current=false when finding the current page", () => {
    const el = mount(`<nav><button aria-current="false">a</button><button aria-current="page">b</button></nav>`);
    const sketch = drawablyPager(el);
    expect(el.querySelector(".drawably-button--solid")?.textContent).toBe("b");
    sketch.destroy();
  });

  it("makes the current page solid and swaps on setPage", () => {
    const el = mount(`<nav><button>‹</button><button aria-current="page">1</button><button>›</button></nav>`);
    const [a, b, c] = [...el.children] as HTMLElement[];
    const sketch = drawablyPager(el, { seed: 1 });
    const first = a.querySelector("svg");
    expect(b.classList.contains("drawably-button--solid")).toBe(true);
    expect(a.classList.contains("drawably-button--outline")).toBe(true);
    sketch.setPage(2);
    expect(a.querySelector("svg")).toBe(first);
    expect(b.classList.contains("drawably-button--solid")).toBe(false);
    expect(c.classList.contains("drawably-button--solid")).toBe(true);
    expect(c.getAttribute("aria-current")).toBe("page");
    expect(b.hasAttribute("aria-current")).toBe(false);
    sketch.destroy();
    expect(svgs(el)).toBe(0);
    expect(el.querySelector(".drawably-button")).toBeNull();
  });

  it("resketch is deterministic per seed", () => {
    const el = mount(`<nav><button>1</button><button>2</button></nav>`);
    const sketch = drawablyPager(el, { seed: 7 });
    const first = paths(el);
    sketch.resketch(9);
    expect(paths(el)).not.toEqual(first);
    sketch.setPage(1);
    sketch.resketch(7);
    sketch.setPage(0);
    expect(paths(el)).toEqual(first);
    sketch.destroy();
  });
});

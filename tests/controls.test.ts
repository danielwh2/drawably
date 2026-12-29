import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  type DrawablyButtonOptions,
  drawablyArrow,
  drawablyBadge,
  drawablyButton,
  drawablyCard,
  drawablyCheckbox,
  drawablyCircle,
  drawablyDivider,
  drawablyHighlight,
  drawablyInput,
  drawablyList,
  drawablyRadio,
  drawablySelect,
  drawablyTextarea,
  drawablyToggle,
  drawablyUnderline,
} from "../src/controls.js";

beforeEach(() => {
  document.body.innerHTML = "";
});

function mountButton(opts: DrawablyButtonOptions = {}) {
  const el = document.createElement("button");
  el.textContent = "Done";
  document.body.append(el);
  return { el, sketch: drawablyButton(el, opts) };
}

it.each([
  ["button", "<button>Save</button>", drawablyButton],
  ["card", "<div></div>", drawablyCard],
  ["checkbox", '<span><input type="checkbox" checked></span>', drawablyCheckbox],
  ["select", "<span><select><option>Pen</option></select></span>", drawablySelect],
  ["list", "<ul><li>Pen</li></ul>", drawablyList],
] as const)("a second destroy leaves the replacement %s intact", (_, html, attach) => {
  document.body.innerHTML = html;
  const el = document.body.firstElementChild as HTMLElement;
  const opts = { seed: 1, stroke: "red", state: "success" } as const;
  const previous = attach(el, opts);
  previous.destroy();
  const current = attach(el, opts);
  const before = el.outerHTML;
  previous.destroy();
  expect(el.outerHTML).toBe(before);
  current.destroy();
});

describe("drawablyButton", () => {
  it("throws on a null element", () => {
    expect(() => drawablyButton(null as unknown as HTMLElement)).toThrow();
  });

  it("injects an aria-hidden svg with 3 boil variants per layer", () => {
    const { el } = mountButton({ seed: 1 });
    const svg = el.querySelector("svg.drawably-svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    const paths = el.querySelectorAll<SVGPathElement>("path.drawably-boil.drawably-outline");
    expect(paths).toHaveLength(3);
    expect(paths[0].dataset.i).toBe("0");
    expect(paths[2].dataset.i).toBe("2");
    expect(new Set([...paths].map((p) => p.getAttribute("d"))).size).toBe(3);
  });

  it("boil 0 draws a single static path per layer", () => {
    const { el } = mountButton({ seed: 1, boil: 0 });
    expect(el.querySelectorAll("path.drawably-outline")).toHaveLength(1);
    expect(el.querySelectorAll("path.drawably-boil")).toHaveLength(0);
  });

  it("draws a hand-drawn focus ring layer", () => {
    const { el } = mountButton({ seed: 1 });
    expect(el.querySelectorAll("path.drawably-focus")).toHaveLength(3);
  });

  it("sets paper and width custom properties from options", () => {
    const { el } = mountButton({ paper: "#fff", width: 3 });
    expect(el.style.getPropertyValue("--drawably-paper")).toBe("#fff");
    expect(el.style.getPropertyValue("--drawably-width")).toBe("3");
  });

  it("adds host and variant classes", () => {
    const { el } = mountButton({ seed: 1, variant: "solid" });
    expect(el.classList.contains("drawably-host")).toBe(true);
    expect(el.classList.contains("drawably-button")).toBe(true);
    expect(el.classList.contains("drawably-button--solid")).toBe(true);
  });

  it("solid variant adds a blob layer under the outline", () => {
    const { el } = mountButton({ seed: 1, variant: "solid" });
    expect(el.querySelectorAll("path")).toHaveLength(9);
    expect(el.querySelectorAll("path.drawably-blob")).toHaveLength(3);
    expect(el.querySelectorAll("path.drawably-outline")).toHaveLength(3);
  });

  it("scribble variant adds a scribble layer", () => {
    const { el } = mountButton({ seed: 1, variant: "scribble" });
    expect(el.querySelectorAll("path.drawably-scribble")).toHaveLength(3);
  });

  it("sets colour custom properties from options", () => {
    const { el } = mountButton({ stroke: "red", fill: "blue" });
    expect(el.style.getPropertyValue("--drawably-stroke")).toBe("red");
    expect(el.style.getPropertyValue("--drawably-fill")).toBe("blue");
  });

  it("resketch is deterministic per seed and changes the drawing", () => {
    const { el, sketch } = mountButton({ seed: 1 });
    const d = () => el.querySelector("path")?.getAttribute("d");
    const d1 = d();
    sketch.resketch(2);
    const d2 = d();
    expect(d2).not.toBe(d1);
    sketch.resketch(1);
    expect(d()).toBe(d1);
  });

  it("re-sketches on pointerenter and pointerdown", () => {
    const { el } = mountButton({ seed: 1 });
    const d = () => el.querySelector("path")?.getAttribute("d");
    const d1 = d();
    el.dispatchEvent(new Event("pointerenter"));
    const d2 = d();
    expect(d2).not.toBe(d1);
    el.dispatchEvent(new Event("pointerdown"));
    expect(d()).not.toBe(d2);
  });

  it("follows reduced motion changes for pointer redraws but still allows resketch", () => {
    let reduce = true;
    vi.stubGlobal("matchMedia", (query: string) => ({
      get matches() {
        return reduce && query === "(prefers-reduced-motion: reduce)";
      },
    }));
    try {
      const { el, sketch } = mountButton({ seed: 1 });
      const path = el.querySelector("path");
      el.dispatchEvent(new Event("pointerenter"));
      el.dispatchEvent(new Event("pointerdown"));
      expect(el.querySelector("path")).toBe(path);
      sketch.resketch(2);
      expect(el.querySelector("path")?.getAttribute("d")).not.toBe(path?.getAttribute("d"));
      const manual = el.querySelector("path");
      reduce = false;
      el.dispatchEvent(new Event("pointerenter"));
      expect(el.querySelector("path")).not.toBe(manual);
      const hover = el.querySelector("path");
      reduce = true;
      el.dispatchEvent(new Event("pointerdown"));
      expect(el.querySelector("path")).toBe(hover);
      sketch.destroy();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("tone adds a tone class", () => {
    const { el } = mountButton({ seed: 1, tone: "neutral" });
    expect(el.classList.contains("drawably-button--neutral")).toBe(true);
  });

  it("state option and setState drive data-state", () => {
    const { el, sketch } = mountButton({ seed: 1, state: "loading" });
    expect(el.dataset.state).toBe("loading");
    sketch.setState("error");
    expect(el.dataset.state).toBe("error");
    sketch.setState("success");
    expect(el.dataset.state).toBe("success");
    sketch.setState("idle");
    expect(el.dataset.state).toBeUndefined();
  });

  it("destroy clears data-state", () => {
    const { el, sketch } = mountButton({ seed: 1, state: "error" });
    sketch.destroy();
    expect(el.dataset.state).toBeUndefined();
  });

  it("ignores a late state update from a destroyed button", () => {
    const { el, sketch } = mountButton();
    sketch.destroy();
    const current = drawablyButton(el, { state: "success" });
    sketch.setState("error");
    expect(el.dataset.state).toBe("success");
    current.destroy();
  });

  it("destroy removes the svg, classes and listeners", () => {
    const { el, sketch } = mountButton({ seed: 1, variant: "solid", tone: "danger" });
    el.classList.add("save");
    const svg = el.querySelector("svg")!;
    const path = svg.firstElementChild;
    sketch.destroy();
    expect(el.querySelector("svg")).toBeNull();
    expect(el.className).toBe("save");
    el.dispatchEvent(new Event("pointerenter"));
    el.dispatchEvent(new Event("pointerdown"));
    expect(svg.firstElementChild).toBe(path);
  });

  it("restores inline theme overrides without undoing later consumer edits", () => {
    const el = document.createElement("button");
    el.style.setProperty("--drawably-paper", "white", "important");
    const sketch = drawablyButton(el, { paper: "gray", stroke: "blue", width: 0 });
    expect(el.style.getPropertyValue("--drawably-paper")).toBe("gray");
    expect(el.style.getPropertyValue("--drawably-width")).toBe("0");
    el.style.setProperty("--drawably-stroke", "green");
    sketch.destroy();
    expect(el.style.getPropertyValue("--drawably-paper")).toBe("white");
    expect(el.style.getPropertyPriority("--drawably-paper")).toBe("important");
    expect(el.style.getPropertyValue("--drawably-width")).toBe("");
    expect(el.style.getPropertyValue("--drawably-stroke")).toBe("green");
  });
});

describe("drawablyCard", () => {
  it("draws a single outline layer and ignores pointer events", () => {
    const el = document.createElement("div");
    document.body.append(el);
    const sketch = drawablyCard(el, { seed: 1 });
    expect(el.querySelectorAll("path")).toHaveLength(3);
    const d1 = el.querySelector("path")?.getAttribute("d");
    el.dispatchEvent(new Event("pointerenter"));
    expect(el.querySelector("path")?.getAttribute("d")).toBe(d1);
    sketch.destroy();
    expect(el.className).toBe("");
  });
});

describe("drawablyCheckbox", () => {
  function mountCheckbox(checked = false) {
    const wrap = document.createElement("span");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = checked;
    wrap.append(input);
    document.body.append(wrap);
    return { wrap, input, sketch: drawablyCheckbox(wrap, { seed: 1 }) };
  }

  it("throws without an inner checkbox input", () => {
    const wrap = document.createElement("span");
    document.body.append(wrap);
    expect(() => drawablyCheckbox(wrap)).toThrow();
  });

  it("draws box outline plus a pathLength-normalised check layer", () => {
    const { wrap } = mountCheckbox();
    expect(wrap.querySelectorAll("path.drawably-outline")).toHaveLength(3);
    const checks = wrap.querySelectorAll("path.drawably-check");
    expect(checks).toHaveLength(3);
    for (const p of checks) expect(p.getAttribute("pathLength")).toBe("1");
  });

  it("mirrors checked state to data-checked", () => {
    const { wrap, input } = mountCheckbox();
    expect(wrap.hasAttribute("data-checked")).toBe(false);
    input.checked = true;
    input.dispatchEvent(new Event("change"));
    expect(wrap.hasAttribute("data-checked")).toBe(true);
    input.checked = false;
    input.dispatchEvent(new Event("change"));
    expect(wrap.hasAttribute("data-checked")).toBe(false);
  });

  it("reflects an initially checked input", () => {
    const { wrap } = mountCheckbox(true);
    expect(wrap.hasAttribute("data-checked")).toBe(true);
  });

  it("destroy detaches the change listener", () => {
    const { wrap, input, sketch } = mountCheckbox();
    sketch.destroy();
    input.checked = true;
    input.dispatchEvent(new Event("change"));
    expect(wrap.hasAttribute("data-checked")).toBe(false);
  });

  it("destroy removes a stale data-checked attribute", () => {
    const { wrap, sketch } = mountCheckbox(true);
    expect(wrap.hasAttribute("data-checked")).toBe(true);
    sketch.destroy();
    expect(wrap.hasAttribute("data-checked")).toBe(false);
  });
});

it("syncs checked controls after a form reset unless destroyed first", () => {
  vi.useFakeTimers();
  try {
    document.body.innerHTML = `<form>
      <span><input type="checkbox" checked></span>
      <span><input type="radio" checked></span>
      <span><input type="checkbox" checked></span>
    </form>`;
    const form = document.querySelector("form")!;
    const wrappers = [...form.querySelectorAll("span")];
    const sketches = [drawablyCheckbox, drawablyRadio, drawablyToggle].map((attach, i) => attach(wrappers[i]));
    for (const input of form.querySelectorAll("input")) {
      input.checked = false;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }
    expect(form.querySelector("[data-checked]")).toBeNull();
    form.reset();
    sketches[2].destroy();
    vi.runAllTimers();
    expect(wrappers.map((el) => el.hasAttribute("data-checked"))).toEqual([true, true, false]);
    sketches[0].destroy();
    sketches[1].destroy();
    form.reset();
    vi.runAllTimers();
    expect(form.querySelector("[data-checked]")).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

describe("drawablyRadio", () => {
  function mountRadio(name = "g") {
    const wrap = document.createElement("span");
    const input = document.createElement("input");
    input.type = "radio";
    input.name = name;
    wrap.append(input);
    document.body.append(wrap);
    return { wrap, input, sketch: drawablyRadio(wrap, { seed: 1 }) };
  }

  it("throws without an inner radio input", () => {
    const wrap = document.createElement("span");
    document.body.append(wrap);
    expect(() => drawablyRadio(wrap)).toThrow();
  });

  it("draws circle outline, dot and focus layers", () => {
    const { wrap, sketch } = mountRadio();
    expect(wrap.classList.contains("drawably-radio")).toBe(true);
    expect(wrap.querySelectorAll("path.drawably-outline")).toHaveLength(3);
    expect(wrap.querySelectorAll("path.drawably-dot")).toHaveLength(3);
    expect(wrap.querySelectorAll("path.drawably-focus")).toHaveLength(3);
    sketch.destroy();
  });

  it("syncs data-checked across a group via document change events", () => {
    const a = mountRadio();
    const b = mountRadio();
    a.input.checked = true;
    a.input.dispatchEvent(new Event("change", { bubbles: true }));
    expect(a.wrap.hasAttribute("data-checked")).toBe(true);
    b.input.checked = true;
    b.input.dispatchEvent(new Event("change", { bubbles: true }));
    expect(a.wrap.hasAttribute("data-checked")).toBe(false);
    expect(b.wrap.hasAttribute("data-checked")).toBe(true);
    a.sketch.destroy();
    b.sketch.destroy();
  });

  it("destroy detaches the document listener", () => {
    const { wrap, input, sketch } = mountRadio();
    sketch.destroy();
    input.checked = true;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    expect(wrap.hasAttribute("data-checked")).toBe(false);
  });
});

describe("drawablyToggle", () => {
  function mountToggle(checked = false) {
    const wrap = document.createElement("span");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = checked;
    wrap.append(input);
    document.body.append(wrap);
    return { wrap, input, sketch: drawablyToggle(wrap, { seed: 1 }) };
  }

  it("draws pill outline, knob blob and focus layers", () => {
    const { wrap } = mountToggle();
    expect(wrap.classList.contains("drawably-toggle")).toBe(true);
    expect(wrap.querySelectorAll("path.drawably-outline")).toHaveLength(3);
    expect(wrap.querySelectorAll("path.drawably-knob.drawably-blob")).toHaveLength(3);
    expect(wrap.querySelectorAll("path.drawably-focus")).toHaveLength(3);
  });

  it("mirrors checked state to data-checked", () => {
    const { wrap, input } = mountToggle();
    input.checked = true;
    input.dispatchEvent(new Event("change"));
    expect(wrap.hasAttribute("data-checked")).toBe(true);
    input.checked = false;
    input.dispatchEvent(new Event("change"));
    expect(wrap.hasAttribute("data-checked")).toBe(false);
  });
});

describe("drawablyDivider", () => {
  it("draws a single line layer", () => {
    const el = document.createElement("hr");
    document.body.append(el);
    const sketch = drawablyDivider(el, { seed: 1 });
    expect(el.classList.contains("drawably-divider")).toBe(true);
    expect(el.querySelectorAll("path.drawably-boil.drawably-outline")).toHaveLength(3);
    sketch.destroy();
    expect(el.className).toBe("");
  });
});

describe("drawablyInput", () => {
  it("throws without an inner input and draws one outline layer with one", () => {
    const bare = document.createElement("span");
    document.body.append(bare);
    expect(() => drawablyInput(bare)).toThrow();
    const wrap = document.createElement("span");
    wrap.append(document.createElement("input"));
    document.body.append(wrap);
    drawablyInput(wrap, { seed: 1 });
    expect(wrap.classList.contains("drawably-inputbox")).toBe(true);
    expect(wrap.querySelectorAll("path.drawably-outline")).toHaveLength(3);
    expect(wrap.querySelectorAll("path.drawably-focus")).toHaveLength(3);
  });
});

function mountWord() {
  const el = document.createElement("span");
  el.textContent = "price";
  document.body.append(el);
  return el;
}

describe("inline decorations", () => {
  it("underline throws on a missing element and draws one hover-resketching line layer", () => {
    expect(() => drawablyUnderline(null as unknown as HTMLElement)).toThrow();
    const el = mountWord();
    drawablyUnderline(el, { seed: 1 });
    expect(el.classList.contains("drawably-underline")).toBe(true);
    expect(el.querySelectorAll("path.drawably-boil.drawably-outline")).toHaveLength(3);
    const d1 = el.querySelector("path")?.getAttribute("d");
    el.dispatchEvent(new Event("pointerenter"));
    expect(el.querySelector("path")?.getAttribute("d")).not.toBe(d1);
  });

  it("highlight draws a scribble wash and ignores hover", () => {
    expect(() => drawablyHighlight(null as unknown as HTMLElement)).toThrow();
    const el = mountWord();
    drawablyHighlight(el, { seed: 1 });
    expect(el.classList.contains("drawably-highlight")).toBe(true);
    expect(el.querySelectorAll("path.drawably-boil.drawably-wash")).toHaveLength(3);
    const d1 = el.querySelector("path")?.getAttribute("d");
    el.dispatchEvent(new Event("pointerenter"));
    expect(el.querySelector("path")?.getAttribute("d")).toBe(d1);
  });

  it("a wrapped highlight gets one wash per line box and an svg covering them all", () => {
    const el = mountWord();
    const rect = (left: number, top: number, w: number, h: number) =>
      ({ left, top, right: left + w, bottom: top + h, width: w, height: h }) as DOMRect;
    // "Fresh pen" ends line 1 at x=200, "sketch" starts line 2 at x=0
    el.getClientRects = () => [rect(120, 0, 80, 20), rect(0, 24, 60, 20)] as unknown as DOMRectList;
    drawablyHighlight(el, { seed: 1 });
    const svg = el.querySelector("svg")!;
    expect(svg.style.left).toBe("-120px");
    expect(svg.style.width).toBe("200px");
    expect(svg.style.height).toBe("44px");
    expect(svg.getAttribute("viewBox")).toBe("0 0 200 44");
    const washes = el.querySelectorAll("path.drawably-wash");
    expect(washes).toHaveLength(6);
    expect(washes[0].getAttribute("transform")).toBe("translate(120 0)");
    expect(washes[3].getAttribute("transform")).toBe("translate(0 24)");
  });

  it("observes a wrapped highlight and its block only until destroy", () => {
    const el = mountWord();
    const observe = vi.spyOn(ResizeObserver.prototype, "observe");
    const disconnect = vi.spyOn(ResizeObserver.prototype, "disconnect");
    try {
      const sketch = drawablyHighlight(el);
      expect(observe).toHaveBeenCalledWith(el);
      expect(observe).toHaveBeenCalledWith(el.parentElement);
      sketch.destroy();
      expect(disconnect.mock.contexts).toContain(observe.mock.contexts[0]);
    } finally {
      observe.mockRestore();
      disconnect.mockRestore();
    }
  });

  it("circle draws a closed ellipse layer and re-sketches on hover", () => {
    expect(() => drawablyCircle(null as unknown as HTMLElement)).toThrow();
    const el = mountWord();
    drawablyCircle(el, { seed: 1 });
    expect(el.classList.contains("drawably-circle")).toBe(true);
    const paths = el.querySelectorAll("path.drawably-boil.drawably-outline");
    expect(paths).toHaveLength(3);
    expect(paths[0].getAttribute("d")?.match(/Z/g)).toHaveLength(2);
    const d1 = paths[0].getAttribute("d");
    el.dispatchEvent(new Event("pointerenter"));
    expect(el.querySelector("path")?.getAttribute("d")).not.toBe(d1);
  });

  it("decorations are deterministic per seed", () => {
    const a = mountWord();
    const b = mountWord();
    drawablyUnderline(a, { seed: 7 });
    drawablyUnderline(b, { seed: 7 });
    expect(a.querySelector("path")?.getAttribute("d")).toBe(b.querySelector("path")?.getAttribute("d"));
  });

  it("destroy removes svg, class and hover listener", () => {
    const el = mountWord();
    const sketch = drawablyCircle(el, { seed: 1 });
    sketch.destroy();
    expect(el.querySelector("svg")).toBeNull();
    expect(el.classList.contains("drawably-circle")).toBe(false);
    expect(el.classList.contains("drawably-host")).toBe(false);
  });
});

describe("drawablyArrow", () => {
  function anchors() {
    const from = mountWord();
    const to = mountWord();
    return { from, to };
  }

  it("throws when either anchor is missing", () => {
    const { from } = anchors();
    expect(() => drawablyArrow(from, null as unknown as HTMLElement)).toThrow("anchor");
    expect(() => drawablyArrow(null as unknown as HTMLElement, from)).toThrow("anchor");
  });

  it("appends a body-level svg with a boiling arrow layer", () => {
    const { from, to } = anchors();
    const sketch = drawablyArrow(from, to, { seed: 1 });
    const svg = document.body.querySelector(":scope > svg.drawably-svg.drawably-arrow");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.querySelectorAll("path.drawably-boil.drawably-outline")).toHaveLength(3);
    expect(from.querySelector("svg")).toBeNull();
    sketch.destroy();
  });

  it("is deterministic per seed and resketch changes it", () => {
    const { from, to } = anchors();
    const a = drawablyArrow(from, to, { seed: 3 });
    const d = () => document.body.querySelector("svg.drawably-arrow path")?.getAttribute("d");
    const d1 = d();
    a.resketch(4);
    expect(d()).not.toBe(d1);
    a.resketch(3);
    expect(d()).toBe(d1);
    a.destroy();
  });

  it("tracks both anchors on resize until destroy removes the svg and listener", () => {
    const { from, to } = anchors();
    from.getBoundingClientRect = () => new DOMRect(10, 20, 30, 20);
    let x = 140;
    to.getBoundingClientRect = () => new DOMRect(x, 20, 20, 20);
    const a = drawablyArrow(from, to, { seed: 1 });
    const svg = document.body.querySelector("svg.drawably-arrow")!;
    expect(svg.getAttribute("viewBox")).toBe("0 0 150 20");
    x = 200;
    window.dispatchEvent(new Event("resize"));
    expect(svg.getAttribute("viewBox")).toBe("0 0 210 20");
    a.destroy();
    expect(document.body.querySelector("svg.drawably-arrow")).toBeNull();
    x = 300;
    window.dispatchEvent(new Event("resize"));
    expect(svg.getAttribute("viewBox")).toBe("0 0 210 20");
  });
});

function wrapWith(tag: string) {
  const wrap = document.createElement("span");
  wrap.append(document.createElement(tag));
  document.body.append(wrap);
  return wrap;
}

describe("drawablyTextarea", () => {
  it("throws without an inner textarea", () => {
    expect(() => drawablyTextarea(wrapWith("input"))).toThrow("textarea");
  });

  it("draws outline and focus layers", () => {
    const wrap = wrapWith("textarea");
    drawablyTextarea(wrap, { seed: 1 });
    expect(wrap.classList.contains("drawably-textarea")).toBe(true);
    expect(wrap.querySelectorAll("path.drawably-outline")).toHaveLength(3);
    expect(wrap.querySelectorAll("path.drawably-focus")).toHaveLength(3);
  });
});

describe("drawablySelect", () => {
  it("throws without an inner select", () => {
    expect(() => drawablySelect(wrapWith("input"))).toThrow("select");
  });

  it("draws outline, chevron and focus layers", () => {
    const wrap = wrapWith("select");
    drawablySelect(wrap, { seed: 1 });
    expect(wrap.classList.contains("drawably-select")).toBe(true);
    expect(wrap.querySelectorAll("path.drawably-outline")).toHaveLength(3);
    expect(wrap.querySelectorAll("path.drawably-chevron")).toHaveLength(3);
    expect(wrap.querySelectorAll("path.drawably-focus")).toHaveLength(3);
  });
});

describe("drawablyBadge", () => {
  it("throws on a missing element", () => {
    expect(() => drawablyBadge(null as unknown as HTMLElement)).toThrow("HTMLElement");
  });

  it("outline by default, scribble variant adds a scribble layer", () => {
    const a = mountWord();
    drawablyBadge(a, { seed: 1 });
    expect(a.classList.contains("drawably-badge")).toBe(true);
    expect(a.querySelectorAll("path.drawably-outline")).toHaveLength(3);
    expect(a.querySelectorAll("path.drawably-scribble")).toHaveLength(0);
    const b = mountWord();
    drawablyBadge(b, { seed: 1, variant: "scribble" });
    expect(b.classList.contains("drawably-badge--scribble")).toBe(true);
    expect(b.querySelectorAll("path.drawably-scribble")).toHaveLength(3);
  });

  it("ignores hover", () => {
    const el = mountWord();
    drawablyBadge(el, { seed: 1 });
    const d1 = el.querySelector("path")?.getAttribute("d");
    el.dispatchEvent(new Event("pointerenter"));
    expect(el.querySelector("path")?.getAttribute("d")).toBe(d1);
  });
});

describe("drawablyList", () => {
  function mountList(n = 3) {
    const ul = document.createElement("ul");
    for (let i = 0; i < n; i++) {
      const li = document.createElement("li");
      li.textContent = `item ${i}`;
      ul.append(li);
    }
    document.body.append(ul);
    return ul;
  }

  it("throws on a missing element", () => {
    expect(() => drawablyList(null as unknown as HTMLElement)).toThrow("HTMLElement");
  });

  it("draws a dash marker per li by default, check with marker: check", () => {
    const ul = mountList();
    drawablyList(ul, { seed: 1 });
    expect(ul.classList.contains("drawably-list")).toBe(true);
    expect(ul.querySelectorAll("li > svg.drawably-svg")).toHaveLength(3);
    expect(ul.querySelectorAll("path.drawably-marker")).toHaveLength(9);
    expect(ul.querySelector(":scope > svg")).toBeNull();
    const ol = mountList(2);
    drawablyList(ol, { seed: 1, marker: "check" });
    const check = ol.querySelector("path.drawably-marker")?.getAttribute("d");
    const dash = ul.querySelector("path.drawably-marker")?.getAttribute("d");
    expect(check?.match(/M/g)).toHaveLength(1);
    expect(dash?.match(/M/g)).toHaveLength(2);
  });

  it("gives each li a different sketch, deterministic per seed", () => {
    const a = mountList(2);
    const b = mountList(2);
    drawablyList(a, { seed: 5 });
    drawablyList(b, { seed: 5 });
    const ds = (ul: HTMLElement) => [...ul.querySelectorAll("li")].map((li) => li.querySelector("path")?.getAttribute("d"));
    expect(ds(a)).toEqual(ds(b));
    expect(ds(a)[0]).not.toBe(ds(a)[1]);
  });

  it("resketch redraws every li and destroy removes everything", () => {
    const ul = mountList(2);
    const sketch = drawablyList(ul, { seed: 1 });
    const d = () => [...ul.querySelectorAll("li")].map((li) => li.querySelector("path")?.getAttribute("d"));
    const before = d();
    sketch.resketch(2);
    const after = d();
    expect(after[0]).not.toBe(before[0]);
    expect(after[1]).not.toBe(before[1]);
    sketch.destroy();
    expect(ul.querySelector("svg")).toBeNull();
    expect(ul.classList.contains("drawably-list")).toBe(false);
    expect(ul.querySelector("li.drawably-host")).toBeNull();
  });
});

describe("drawablySelect sizing and picker", () => {
  function mountSelect(labels = ["Pen", "Pencil", "Marker"]) {
    const wrap = document.createElement("span");
    const select = document.createElement("select");
    for (const l of labels) {
      const o = document.createElement("option");
      o.textContent = l;
      select.append(o);
    }
    wrap.append(select);
    document.body.append(wrap);
    return { wrap, select };
  }

  it("reserves the widest option's width so choosing another never shifts layout", () => {
    const orig = HTMLCanvasElement.prototype.getContext;
    // ponytail: happy-dom has no canvas; 7px per character stands in for a font
    HTMLCanvasElement.prototype.getContext = (() => ({
      measureText: (t: string) => ({ width: t.length * 7 }),
    })) as unknown as typeof orig;
    try {
      const { select } = mountSelect();
      select.style.minWidth = "24px";
      const sketch = drawablySelect(select.parentElement!, { seed: 1 });
      expect(select.style.minWidth).toBe("42px");
      sketch.destroy();
      expect(select.style.minWidth).toBe("24px");
    } finally {
      HTMLCanvasElement.prototype.getContext = orig;
    }
  });

  it("puts a sketched frame inside the select for Chromium's picker, removed on destroy", () => {
    const { select } = mountSelect();
    const sketch = drawablySelect(select.parentElement!, { seed: 1 });
    const frame = select.querySelector("svg.drawably-svg.drawably-picker");
    expect(frame).not.toBeNull();
    expect([...select.options].map((o) => o.text)).toEqual(["Pen", "Pencil", "Marker"]);
    sketch.destroy();
    expect(select.querySelector("svg")).toBeNull();
  });

  it("hands the picker a seeded check mask for the chosen option, removed on destroy", () => {
    const { select } = mountSelect();
    const sketch = drawablySelect(select.parentElement!, { seed: 1 });
    const mask = select.style.getPropertyValue("--drawably-check");
    expect(mask).toMatch(/^url\("data:image\/svg\+xml,/);
    const { select: other } = mountSelect();
    drawablySelect(other.parentElement!, { seed: 1 });
    expect(other.style.getPropertyValue("--drawably-check")).toBe(mask);
    sketch.resketch(2);
    expect(select.style.getPropertyValue("--drawably-check")).not.toBe(mask);
    sketch.resketch(1);
    expect(select.style.getPropertyValue("--drawably-check")).toBe(mask);
    sketch.destroy();
    expect(select.style.getPropertyValue("--drawably-check")).toBe("");
  });

  it("ignores a late resketch from a destroyed select", () => {
    const { wrap, select } = mountSelect();
    const previous = drawablySelect(wrap, { seed: 1 });
    previous.destroy();
    const current = drawablySelect(wrap, { seed: 2 });
    const mask = select.style.getPropertyValue("--drawably-check");
    previous.resketch(3);
    expect(select.style.getPropertyValue("--drawably-check")).toBe(mask);
    current.destroy();
  });
});

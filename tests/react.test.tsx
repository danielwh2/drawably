import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import {
  DrawablyAlert,
  DrawablyArrow,
  DrawablyBadge,
  DrawablyButton,
  DrawablyCard,
  DrawablyCheckbox,
  DrawablyChip,
  DrawablyCircle,
  DrawablyHighlight,
  DrawablyInput,
  DrawablyKbd,
  DrawablyList,
  DrawablyPager,
  DrawablyQuote,
  DrawablyRadio,
  DrawablySelect,
  DrawablySteps,
  DrawablyTabs,
  DrawablyTextarea,
  DrawablyToggle,
  DrawablyTooltip,
  DrawablyUnderline,
} from "../src/react.js";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("DrawablyButton renders a button and attaches chrome on mount", () => {
  act(() => root.render(<DrawablyButton seed={1}>Done</DrawablyButton>));
  const button = host.querySelector("button");
  expect(button?.textContent).toBe("Done");
  expect(button?.querySelectorAll("path.drawably-boil.drawably-outline")).toHaveLength(3);
});

it("DrawablyButton detaches on unmount", () => {
  act(() => root.render(<DrawablyButton seed={1}>Done</DrawablyButton>));
  const button = host.querySelector("button")!;
  act(() => root.render(<span />));
  expect(button.querySelector("svg")).toBeNull();
  expect(button.className).toBe("");
});

it.each([
  ["checkbox", DrawablyCheckbox],
  ["radio", DrawablyRadio],
  ["toggle", DrawablyToggle],
  ["chip", DrawablyChip],
] as const)(
  "%s mirrors controlled checked updates without redrawing",
  (_, Control) => {
    const render = (checked: boolean) => act(() => root.render(<Control checked={checked} readOnly />));
    render(false);
    const input = host.querySelector("input")!;
    const wrap = input.parentElement!;
    const path = wrap.querySelector("path");
    expect(path).toBeTruthy();
    for (const checked of [true, false]) {
      render(checked);
      expect(input.checked).toBe(checked);
      expect(wrap.hasAttribute("data-checked")).toBe(checked);
      expect(wrap.querySelector("path")).toBe(path);
    }
  },
);

it("DrawablyCheckbox wires the inner input", () => {
  act(() => root.render(<DrawablyCheckbox seed={1} defaultChecked />));
  const wrap = host.querySelector("span.drawably-checkbox");
  expect(wrap?.querySelector('input[type="checkbox"]')).toBeTruthy();
  expect(wrap?.hasAttribute("data-checked")).toBe(true);
});

it("DrawablyButton reflects the state prop as data-state", () => {
  act(() => root.render(<DrawablyButton seed={1} state="loading">Done</DrawablyButton>));
  expect(host.querySelector("button")?.dataset.state).toBe("loading");
  act(() => root.render(<DrawablyButton seed={1} state="success">Done</DrawablyButton>));
  expect(host.querySelector("button")?.dataset.state).toBe("success");
  act(() => root.render(<DrawablyButton seed={1}>Done</DrawablyButton>));
  expect(host.querySelector("button")?.dataset.state).toBeUndefined();
});

it("DrawablyButton keeps its sketch across state changes", () => {
  act(() => root.render(<DrawablyButton>Done</DrawablyButton>));
  const d = host.querySelector("path")?.getAttribute("d");
  act(() => root.render(<DrawablyButton state="loading">Done</DrawablyButton>));
  expect(host.querySelector("button")?.dataset.state).toBe("loading");
  expect(host.querySelector("path")?.getAttribute("d")).toBe(d);
});

it("keeps the original sketches when React replaces plain text", () => {
  const render = (label: string) => act(() => root.render(
    <>
      <DrawablyButton state={label === "Save" ? "idle" : "loading"}>{label}</DrawablyButton>
      <DrawablyCard>{label}</DrawablyCard>
      <DrawablyUnderline>{label}</DrawablyUnderline>
    </>,
  ));
  render("Save");
  const sketches = [...host.querySelectorAll("svg")];
  expect(sketches).toHaveLength(3);
  render("Saving");
  for (const [i, el] of [...host.children].entries()) {
    expect(el.textContent).toBe("Saving");
    expect(el.querySelector("svg")).toBe(sketches[i]);
  }
});

it("drops old variant, tone and theme overrides when props change", () => {
  act(() => root.render(<DrawablyButton seed={1} variant="solid" tone="danger" stroke="red" width={3} />));
  act(() => root.render(<DrawablyButton seed={1} variant="outline" />));
  const button = host.querySelector("button")!;
  expect(button.classList.contains("drawably-button--outline")).toBe(true);
  expect(button.classList.contains("drawably-button--solid")).toBe(false);
  expect(button.classList.contains("drawably-button--danger")).toBe(false);
  expect(button.style.getPropertyValue("--drawably-stroke")).toBe("");
  expect(button.style.getPropertyValue("--drawably-width")).toBe("");
});

it("keeps sketch options on the wrapper and native props on the input", () => {
  const render = (seed: number, name: string) => act(() => root.render(
    <DrawablyInput className="field" name={name} seed={seed} boil={0} width={3} stroke="red" />,
  ));
  render(0, "address");
  const input = host.querySelector("input")!;
  const wrap = input.parentElement!;
  const path = wrap.querySelector("path")!;
  expect(wrap.classList.contains("field")).toBe(true);
  expect(wrap.style.getPropertyValue("--drawably-width")).toBe("3");
  expect(wrap.style.getPropertyValue("--drawably-stroke")).toBe("red");
  expect(wrap.querySelectorAll(".drawably-outline")).toHaveLength(1);
  expect(input.matches("[class], [seed], [boil], [width], [stroke]")).toBe(false);
  render(0, "email");
  expect(input.name).toBe("email");
  expect(wrap.querySelector("path")).toBe(path);
  render(1, "email");
  expect(wrap.querySelector("path")?.getAttribute("d")).not.toBe(path.getAttribute("d"));
});

it("DrawablyButton survives a className change without losing its drawably classes", () => {
  act(() => root.render(<DrawablyButton seed={1} className="a">Done</DrawablyButton>));
  act(() => root.render(<DrawablyButton seed={1} className="b">Done</DrawablyButton>));
  const button = host.querySelector("button");
  expect(button?.classList.contains("b")).toBe(true);
  expect(button?.classList.contains("drawably-host")).toBe(true);
  expect(button?.classList.contains("drawably-button")).toBe(true);
  expect(button?.querySelector("svg")).toBeTruthy();
});

it("inline decorations render a span with the sketch", () => {
  act(() =>
    root.render(
      <p>
        <DrawablyUnderline seed={1}>a</DrawablyUnderline>
        <DrawablyHighlight seed={1}>b</DrawablyHighlight>
        <DrawablyCircle seed={1}>c</DrawablyCircle>
      </p>,
    ),
  );
  expect(host.querySelector("span.drawably-underline path.drawably-outline")).toBeTruthy();
  expect(host.querySelector("span.drawably-highlight path.drawably-wash")).toBeTruthy();
  expect(host.querySelector("span.drawably-circle path.drawably-outline")).toBeTruthy();
});

it("DrawablyArrow draws between two refs and cleans up on unmount", () => {
  function Demo() {
    const a = useRef<HTMLSpanElement>(null);
    const b = useRef<HTMLSpanElement>(null);
    return (
      <p>
        <span ref={a}>from</span>
        <span ref={b}>to</span>
        <DrawablyArrow from={a} to={b} seed={1} />
      </p>
    );
  }
  act(() => root.render(<Demo />));
  expect(document.body.querySelector("svg.drawably-arrow path")).toBeTruthy();
  act(() => root.render(<span />));
  expect(document.body.querySelector("svg.drawably-arrow")).toBeNull();
});

it("form set wrappers render native fields inside sketched wrappers", () => {
  act(() =>
    root.render(
      <form>
        <DrawablyTextarea seed={1} name="msg" />
        <DrawablySelect seed={1} name="pick">
          <option>a</option>
        </DrawablySelect>
        <DrawablyBadge seed={1} variant="scribble">new</DrawablyBadge>
        <DrawablyList seed={1} marker="check">
          <li>one</li>
          <li>two</li>
        </DrawablyList>
      </form>,
    ),
  );
  expect(host.querySelector("span.drawably-textarea textarea[name=msg]")).toBeTruthy();
  expect(host.querySelector("span.drawably-select select[name=pick] option")).toBeTruthy();
  expect(host.querySelector("span.drawably-badge--scribble path.drawably-scribble")).toBeTruthy();
  expect(host.querySelectorAll("ul.drawably-list li > svg")).toHaveLength(2);
});

it("composites mount, follow active changes and unmount through the React wrappers", () => {
  function Demo({ active }: { active: number }) {
    const target = useRef<HTMLButtonElement>(null);
    return (
      <>
        <DrawablyChip seed={1} defaultChecked>pen</DrawablyChip>
        <DrawablyTabs seed={1} active={active}><span>a</span><span>b</span></DrawablyTabs>
        <button ref={target}>t</button>
        <DrawablyTooltip seed={1} to={target}>tip</DrawablyTooltip>
        <DrawablyAlert seed={1}><span data-tag>new</span> hi</DrawablyAlert>
        <DrawablySteps seed={1}><li>a</li></DrawablySteps>
        <DrawablyKbd seed={1}>K</DrawablyKbd>
        <DrawablyQuote seed={1}><span>q</span><footer>f</footer></DrawablyQuote>
        <DrawablyPager seed={1} active={active}><button>1</button><button>2</button></DrawablyPager>
      </>
    );
  }
  act(() => root.render(<Demo active={1} />));
  for (const cls of ["drawably-chip", "drawably-tabs", "drawably-tooltip", "drawably-alert", "drawably-steps", "drawably-kbd", "drawably-quote", "drawably-pager"])
    expect(host.querySelector(`.${cls}`), cls).not.toBeNull();
  expect(host.querySelector(".drawably-tabs > :nth-child(2)")?.classList.contains("drawably-underline")).toBe(true);
  expect(host.querySelector(".drawably-pager [aria-current]")?.textContent).toBe("2");
  act(() => root.render(<Demo active={0} />));
  expect(host.querySelector(".drawably-tabs .drawably-underline")?.textContent).toBe("a");
  expect(host.querySelector(".drawably-pager [aria-current]")?.textContent).toBe("1");
  const sketches = [...host.querySelectorAll(".drawably-host")];
  act(() => root.render(null));
  for (const el of sketches) expect(el.querySelector("svg.drawably-svg")).toBeNull();
  expect(document.body.querySelector("svg.drawably-arrow")).toBeNull();
});

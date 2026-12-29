import {
  type ComponentProps,
  createElement,
  type ReactElement,
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
} from "react";
import {
  type ButtonSketch,
  type DrawablyBadgeOptions,
  type DrawablyButtonOptions,
  type DrawablyListOptions,
  type DrawablyOptions,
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
  type Sketch,
} from "./controls.js";
import {
  type DrawablyPagerOptions,
  type DrawablyTabsOptions,
  drawablyAlert,
  drawablyChip,
  drawablyKbd,
  drawablyPager,
  drawablyQuote,
  drawablySteps,
  drawablyTabs,
  drawablyTooltip,
  type PagerSketch,
  type TabsSketch,
} from "./composites.js";

type SketchProps = DrawablyOptions & { className?: string };

function splitProps<P extends SketchProps>({ seed, roughness, boil, stroke, fill, paper, width, className, ...native }: P) {
  const options = { seed, roughness, boil, stroke, fill, paper, width };
  // React replaces the entire class attribute when className changes.
  return { options, native, className, deps: [...Object.values(options), className] };
}

function useSketch<P extends SketchProps>(
  props: P,
  attach: (el: HTMLElement, options: DrawablyOptions) => Sketch | undefined,
  ...extraDeps: unknown[]
) {
  const { options, native, className, deps } = splitProps(props);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    return attach(ref.current, options)?.destroy;
  }, [...deps, ...extraDeps]);
  return { host: { className, ref }, native };
}

// A bare text child lets React replace the host's textContent, including the SVG.
// A one-item list gives the label its own text node without a wrapper.
function content(children: ReactNode) {
  return typeof children === "string" || typeof children === "number" || typeof children === "bigint"
    ? [children]
    : children;
}

type ButtonProps = DrawablyButtonOptions & ComponentProps<"button">;

export function DrawablyButton({ variant, state, tone, children, ...props }: ButtonProps): ReactElement {
  const sketchRef = useRef<ButtonSketch | null>(null);
  const { host, native } = useSketch(
    props,
    (el, opts) => (sketchRef.current = drawablyButton(el, { ...opts, variant, state, tone })),
    variant,
    tone,
  );
  useEffect(() => {
    sketchRef.current?.setState(state ?? "idle");
  }, [state]);
  return createElement("button", { type: "button", ...native, ...host }, content(children));
}

type InputProps = DrawablyOptions & ComponentProps<"input">;

// Controlled prop updates do not fire the native change event.
function checkable(input: ComponentProps<"input">, wrapper?: ComponentProps<"span">) {
  return createElement(
    "span",
    { ...wrapper, "data-checked": input.checked ? "" : undefined },
    createElement("input", input),
  );
}

export function DrawablyCheckbox(props: InputProps): ReactElement {
  const { host, native } = useSketch(props, drawablyCheckbox);
  return checkable({ ...native, type: "checkbox" }, host);
}

export function DrawablyInput(props: InputProps): ReactElement {
  const { host, native } = useSketch(props, drawablyInput);
  return createElement("span", host, createElement("input", native));
}

export function DrawablyRadio(props: InputProps): ReactElement {
  const { host, native } = useSketch(props, drawablyRadio);
  return checkable({ ...native, type: "radio" }, host);
}

export function DrawablyToggle(props: InputProps): ReactElement {
  const { host, native } = useSketch(props, drawablyToggle);
  return checkable({ ...native, type: "checkbox", role: "switch" }, host);
}

type DividerProps = DrawablyOptions & ComponentProps<"hr">;

export function DrawablyDivider(props: DividerProps): ReactElement {
  const { host, native } = useSketch(props, drawablyDivider);
  return createElement("hr", { ...native, ...host });
}

type CardProps = DrawablyOptions & ComponentProps<"div">;

export function DrawablyCard({ children, ...props }: CardProps): ReactElement {
  const { host, native } = useSketch(props, drawablyCard);
  return createElement("div", { ...native, ...host }, content(children));
}

type SpanProps = DrawablyOptions & ComponentProps<"span">;

function decoration(attach: (el: HTMLElement, opts: DrawablyOptions) => Sketch) {
  return function Decoration({ children, ...props }: SpanProps): ReactElement {
    const { host, native } = useSketch(props, attach);
    return createElement("span", { ...native, ...host }, content(children));
  };
}

export const DrawablyUnderline = decoration(drawablyUnderline);
export const DrawablyHighlight = decoration(drawablyHighlight);
export const DrawablyCircle = decoration(drawablyCircle);

type ArrowProps = DrawablyOptions & {
  from: RefObject<HTMLElement | null>;
  to: RefObject<HTMLElement | null>;
};

export function DrawablyArrow({ from, to, ...props }: ArrowProps): null {
  const { options, deps } = splitProps(props);
  useEffect(() => {
    if (!from.current || !to.current) return;
    return drawablyArrow(from.current, to.current, options).destroy;
  }, [from, to, ...deps]);
  return null;
}

type TextareaProps = DrawablyOptions & ComponentProps<"textarea">;

export function DrawablyTextarea(props: TextareaProps): ReactElement {
  const { host, native } = useSketch(props, drawablyTextarea);
  return createElement("span", host, createElement("textarea", native));
}

type SelectProps = DrawablyOptions & ComponentProps<"select">;

export function DrawablySelect(props: SelectProps): ReactElement {
  const { host, native } = useSketch(props, drawablySelect);
  return createElement("span", host, createElement("select", native));
}

type BadgeProps = DrawablyBadgeOptions & ComponentProps<"span">;

export function DrawablyBadge({ variant, children, ...props }: BadgeProps): ReactElement {
  const { host, native } = useSketch(props, (el, opts) => drawablyBadge(el, { ...opts, variant }), variant);
  return createElement("span", { ...native, ...host }, content(children));
}

type ListProps = DrawablyListOptions & ComponentProps<"ul">;

export function DrawablyList({ marker, ...props }: ListProps): ReactElement {
  const { host, native } = useSketch(props, (el, opts) => drawablyList(el, { ...opts, marker }), marker);
  return createElement("ul", { ...native, ...host });
}

// composites

type ChipProps = InputProps & { children?: ReactNode };

export function DrawablyChip({ children, ...props }: ChipProps): ReactElement {
  const { host, native } = useSketch(props, drawablyChip);
  return createElement("label", host, checkable({ ...native, type: "checkbox" }), children);
}

type TabsProps = DrawablyTabsOptions & ComponentProps<"div">;

export function DrawablyTabs({ active, ...props }: TabsProps): ReactElement {
  const sketchRef = useRef<TabsSketch | null>(null);
  const { host, native } = useSketch(props, (el, opts) => (sketchRef.current = drawablyTabs(el, { ...opts, active })));
  useEffect(() => {
    if (active !== undefined) sketchRef.current?.setActive(active);
  }, [active]);
  return createElement("div", { role: "tablist", ...native, ...host });
}

type TooltipProps = SpanProps & { to: RefObject<HTMLElement | null> };

export function DrawablyTooltip({ to, children, ...props }: TooltipProps): ReactElement {
  const { host, native } = useSketch(props, (el, opts) => to.current ? drawablyTooltip(el, to.current, opts) : undefined, to);
  return createElement("span", { role: "tooltip", ...native, ...host }, content(children));
}

export function DrawablyAlert({ children, ...props }: CardProps): ReactElement {
  const { host, native } = useSketch(props, drawablyAlert);
  return createElement("div", { role: "status", ...native, ...host }, content(children));
}

type StepsProps = DrawablyOptions & ComponentProps<"ol">;

export function DrawablySteps(props: StepsProps): ReactElement {
  const { host, native } = useSketch(props, drawablySteps);
  return createElement("ol", { ...native, ...host });
}

type KbdProps = DrawablyBadgeOptions & ComponentProps<"kbd">;

export function DrawablyKbd({ variant, children, ...props }: KbdProps): ReactElement {
  const { host, native } = useSketch(props, (el, opts) => drawablyKbd(el, { ...opts, variant }), variant);
  return createElement("kbd", { ...native, ...host }, content(children));
}

type QuoteProps = DrawablyOptions & ComponentProps<"blockquote">;

export function DrawablyQuote(props: QuoteProps): ReactElement {
  const { host, native } = useSketch(props, drawablyQuote);
  return createElement("blockquote", { ...native, ...host });
}

type PagerProps = DrawablyPagerOptions & ComponentProps<"nav">;

export function DrawablyPager({ active, ...props }: PagerProps): ReactElement {
  const sketchRef = useRef<PagerSketch | null>(null);
  const { host, native } = useSketch(props, (el, opts) => (sketchRef.current = drawablyPager(el, { ...opts, active })));
  useEffect(() => {
    if (active !== undefined) sketchRef.current?.setPage(active);
  }, [active]);
  return createElement("nav", { ...native, ...host });
}

import { expect, it } from "vitest";
import * as drawably from "../src/index.js";
import * as react from "../src/react.js";

const controls = [
  "Alert", "Arrow", "Badge", "Button", "Card", "Checkbox", "Chip", "Circle",
  "Divider", "Highlight", "Input", "Kbd", "List", "Pager", "Quote", "Radio",
  "Select", "Steps", "Tabs", "Textarea", "Toggle", "Tooltip", "Underline",
];

it("exports the public controls and drawing functions", () => {
  expect(Object.keys(drawably).sort()).toEqual([
    ...controls.map((name) => "drawably" + name),
    "mulberry32",
    "randomSeed",
    "roughArrow",
    "roughCheckmark",
    "roughCircle",
    "roughEllipse",
    "roughLine",
    "roughRoundedRect",
    "scribbleFill",
    "variants",
  ]);
});

it("exports every control from the React entry point", () => {
  expect(Object.keys(react).sort()).toEqual(controls.map((name) => "Drawably" + name));
});

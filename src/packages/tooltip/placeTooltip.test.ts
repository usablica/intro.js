import { placeTooltip, toPlacement, toPosition } from "./placeTooltip";
import { originOf } from "./floating";
import type { TooltipPosition } from "./tooltipPosition";

const setSize = (element: Element, prop: string, value: unknown) =>
  Object.defineProperty(element, prop, { value, configurable: true });

// jsdom has no layout: give the viewport, the reference layer and the
// tooltip their sizes by hand
const setup = (layer: { left: number; top: number }) => {
  setSize(document.documentElement, "clientWidth", 1000);
  setSize(document.documentElement, "clientHeight", 800);

  const reference = document.createElement("div");
  reference.style.position = "absolute";
  reference.style.left = `${layer.left}px`;
  reference.style.top = `${layer.top}px`;
  reference.style.width = "100px";
  reference.style.height = "40px";

  const tooltip = document.createElement("div");
  const arrow = document.createElement("div");
  tooltip.appendChild(arrow);
  reference.appendChild(tooltip);
  document.body.appendChild(reference);

  setSize(tooltip, "offsetParent", reference);
  setSize(tooltip, "offsetWidth", 300);
  setSize(tooltip, "offsetHeight", 150);
  setSize(arrow, "offsetWidth", 10);
  setSize(arrow, "offsetHeight", 10);

  return { reference, tooltip, arrow };
};

const precedence: TooltipPosition[] = ["bottom", "top", "right", "left"];

describe("placeTooltip", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  test("maps every position to a placement and back", () => {
    const positions: TooltipPosition[] = [
      "top",
      "bottom",
      "left",
      "right",
      "top-middle-aligned",
      "top-right-aligned",
      "bottom-middle-aligned",
      "bottom-right-aligned",
    ];

    positions.forEach((position) => {
      expect(toPosition(toPlacement(position))).toBe(position);
    });

    // left-aligned is the same as the plain side
    expect(toPosition(toPlacement("top-left-aligned"))).toBe("top");
    expect(toPosition(toPlacement("bottom-left-aligned"))).toBe("bottom");
  });

  test("places the tooltip below the reference with a 10px gap", async () => {
    const { reference, tooltip, arrow } = setup({ left: 300, top: 100 });

    const result = await placeTooltip(
      reference,
      tooltip,
      arrow,
      "bottom",
      true,
      precedence
    );

    expect(result.position).toBe("bottom");
    expect(result.x).toBe(0);
    expect(result.y).toBe(50);
    expect(result.arrowX).toBeUndefined();
  });

  test("flips to the top when there is no room below", async () => {
    const { reference, tooltip, arrow } = setup({ left: 300, top: 700 });

    const result = await placeTooltip(
      reference,
      tooltip,
      arrow,
      "bottom",
      true,
      precedence
    );

    expect(result.position).toBe("top");
    expect(result.y).toBe(-160);
  });

  test("keeps the side when autoPosition is false", async () => {
    const { reference, tooltip, arrow } = setup({ left: 300, top: 700 });

    const result = await placeTooltip(
      reference,
      tooltip,
      arrow,
      "bottom",
      false,
      precedence
    );

    expect(result.position).toBe("bottom");
  });

  test.each([
    // 220 - 10 gap - 10 padding: 200px of room on the left
    ["left", 220, "left"],
    // 1000 - 680 - 100 - 10 - 10: 200px of room on the right
    ["right", 680, "right"],
  ] as const)(
    "keeps the side %s with room on it when autoPosition is false",
    async (position, left, expected) => {
      const { reference, tooltip, arrow } = setup({ left, top: 300 });

      const result = await placeTooltip(
        reference,
        tooltip,
        arrow,
        position,
        false,
        precedence
      );

      expect(result.position).toBe(expected);
    }
  );

  test.each([
    // the target at the left edge: no room on its left at all
    ["left", 0],
    // only 100px of room on the left
    ["left", 120],
    // the target at the right edge
    ["right", 900],
  ] as const)(
    "leaves the side %s without room for a tooltip even when autoPosition is false",
    async (position, left) => {
      const { reference, tooltip, arrow } = setup({ left, top: 300 });

      const result = await placeTooltip(
        reference,
        tooltip,
        arrow,
        position,
        false,
        precedence
      );

      // the first side of the precedence with room
      expect(result.position).toBe("bottom");
    }
  );

  test("keeps the side below without room when autoPosition is false", async () => {
    // the page can scroll to a tooltip below the screen: no reason to move it
    const { reference, tooltip, arrow } = setup({ left: 300, top: 760 });

    const result = await placeTooltip(
      reference,
      tooltip,
      arrow,
      "bottom",
      false,
      precedence
    );

    expect(result.position).toBe("bottom");
  });

  test("shifts the tooltip into the viewport and moves the arrow to the target", async () => {
    // the reference ends 10px before the right edge of the viewport
    const { reference, tooltip, arrow } = setup({ left: 890, top: 100 });

    const result = await placeTooltip(
      reference,
      tooltip,
      arrow,
      "bottom",
      true,
      precedence
    );

    // stays below instead of flipping to another side
    expect(result.position).toBe("bottom");
    // 10px from the right edge: 890 + x + 300 = 990
    expect(result.x).toBe(-200);
    // the arrow points at the middle of the reference: 200 + 50 - 5
    expect(result.arrowX).toBe(245);
  });

  test("points the arrow at the target on a side it is centred on", async () => {
    const { reference, tooltip, arrow } = setup({ left: 300, top: 120 });
    // a phone on its side: no room for the tooltip above or below
    setSize(document.documentElement, "clientHeight", 300);

    const result = await placeTooltip(
      reference,
      tooltip,
      arrow,
      "bottom-middle-aligned",
      true,
      precedence
    );

    // to the right, centred on the reference (not aligned to its top, as
    // the CSS of a tooltip on the right puts the arrow)
    expect(result.position).toBe("right");
    expect(result.y).toBe(20 - 75);
    // the arrow points at the middle of the reference: 75 - 5
    expect(result.arrowY).toBe(70);
  });

  describe("a target taller than the screen of a phone", () => {
    // 320x568, with a 120px wide target from above the screen to below it:
    // 80px of room on either side
    const setupTall = (area: number) => {
      const { reference, tooltip, arrow } = setup({ left: 100, top: -100 });
      setSize(document.documentElement, "clientWidth", 320);
      setSize(document.documentElement, "clientHeight", 568);
      reference.style.width = "120px";
      reference.style.height = "1200px";

      // the text wraps: the narrower the tooltip, the taller it is
      const width = () =>
        Math.min(
          300,
          parseFloat(
            tooltip.style.getPropertyValue(
              "--introjs-tooltip-available-width"
            ) || "300"
          )
        );
      Object.defineProperty(tooltip, "offsetWidth", {
        get: width,
        configurable: true,
      });
      Object.defineProperty(tooltip, "offsetHeight", {
        get: () => area / width(),
        configurable: true,
      });

      return { reference, tooltip, arrow };
    };

    test("shows the tooltip over the target when it can't be read beside it", async () => {
      // 300x150 at full width, 80x562 beside the target
      const { reference, tooltip, arrow } = setupTall(45000);

      const result = await placeTooltip(
        reference,
        tooltip,
        arrow,
        "bottom",
        true,
        precedence
      );

      expect(result.position).toBe("floating");
      expect(result.arrowX).toBeUndefined();
      expect(result.arrowY).toBeUndefined();
      expect(result.availableWidth).toBe(300);
      // 10px from the left of the screen: 100 + x = 10
      expect(result.x).toBe(-90);
      // 10px above the bottom of the screen: -100 + y + 150 = 558
      expect(result.y).toBe(508);
    });

    test("shows it over the target with autoPosition off as well", async () => {
      const { reference, tooltip, arrow } = setupTall(45000);

      const result = await placeTooltip(
        reference,
        tooltip,
        arrow,
        "right",
        false,
        precedence
      );

      expect(result.position).toBe("floating");
    });

    test("keeps it beside the target when it doesn't fit over it either", async () => {
      // 300x600 at full width: taller than the screen anyway
      const { reference, tooltip, arrow } = setupTall(180000);

      const result = await placeTooltip(
        reference,
        tooltip,
        arrow,
        "right",
        true,
        precedence
      );

      expect(result.position).toBe("right");
      // the width of the side again, not the one tried over the target
      expect(result.availableWidth).toBe(80);
      expect(
        tooltip.style.getPropertyValue("--introjs-tooltip-available-width")
      ).toBe("80px");
    });
  });

  test("reports the width available on the side of the tooltip", async () => {
    const { reference, tooltip, arrow } = setup({ left: 300, top: 100 });

    const result = await placeTooltip(
      reference,
      tooltip,
      arrow,
      "bottom",
      true,
      precedence
    );

    // the viewport width minus the padding on both sides
    expect(result.availableWidth).toBe(980);
  });

  test("keeps the tooltip in the visual viewport of a panned mobile page", async () => {
    // a 393px wide screen panned 248px to the right on a wider page
    Object.defineProperty(window, "visualViewport", {
      value: { offsetLeft: 248, offsetTop: 0, width: 393, height: 800 },
      configurable: true,
    });

    try {
      // starts left of the visible part
      const { reference, tooltip, arrow } = setup({ left: 200, top: 100 });

      const result = await placeTooltip(
        reference,
        tooltip,
        arrow,
        "bottom",
        true,
        precedence
      );

      // 10px inside the visible part: 248 + 10 = 200 + x
      expect(result.x).toBe(58);
      expect(result.availableWidth).toBe(373);
    } finally {
      delete (window as { visualViewport?: unknown }).visualViewport;
    }
  });
});

describe("originOf", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  test("is the page origin for the document and a static body", () => {
    expect(originOf(document.documentElement)).toEqual({ x: 0, y: 0 });
    expect(originOf(document.body)).toEqual({ x: 0, y: 0 });
    expect(originOf(null)).toEqual({ x: 0, y: 0 });
  });

  test("uses the inline position an element is moving to", () => {
    const layer = document.createElement("div");
    layer.style.position = "absolute";
    layer.style.left = "120px";
    layer.style.top = "40px";
    document.body.appendChild(layer);
    // where a CSS transition currently has it
    layer.getBoundingClientRect = () => new DOMRect(10, 10, 100, 40);

    expect(originOf(layer)).toEqual({ x: 120, y: 40 });
  });

  test("is relative to the viewport for a fixed element", () => {
    const layer = document.createElement("div");
    layer.style.position = "fixed";
    layer.style.left = "5px";
    layer.style.top = "7px";
    document.body.appendChild(layer);

    expect(originOf(layer)).toEqual({ x: 5, y: 7 });
  });

  test("measures elements without an inline position", () => {
    const box = document.createElement("div");
    box.style.position = "relative";
    document.body.appendChild(box);
    box.getBoundingClientRect = () => new DOMRect(30, 60, 100, 40);

    expect(originOf(box)).toEqual({ x: 30, y: 60 });
  });
});

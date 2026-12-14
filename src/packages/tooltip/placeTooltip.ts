import {
  arrow,
  computePosition,
  detectOverflow,
  flip,
  offset,
  shift,
  size,
} from "./floating";
import type { Middleware } from "./floating";

type Side = "top" | "bottom" | "left" | "right";
type Placement = Side | `${Side}-start` | `${Side}-end`;
import type { TooltipPosition } from "./tooltipPosition";

// gap between the reference layer (target + helperElementPadding) and the
// tooltip; the 10px arrow fills it
const GAP = 10;
// keep the tooltip this far from the edges of the viewport
const VIEWPORT_PADDING = 10;
// the narrowest tooltip (with its padding) worth keeping on a side to the
// left or right of the target when autoPosition is off
const MIN_SIDE_WIDTH = 150;

/**
 * With autoPosition off the tooltip stays on the side it was given, except a
 * side to the left or right of the target without room for even a narrow
 * tooltip (the target at the edge of the screen, or as wide as it): there it
 * would be squeezed to nothing or end up off the screen, so it goes where
 * `fallback` (the flip() of autoPosition) puts it.
 */
const flipWhenNoRoom = (fallback: Middleware): Middleware => ({
  // flip() keeps its state under its name
  name: fallback.name,
  options: fallback.options,
  async fn(state) {
    // once flip() took over (it may also come back to this side, when no
    // side has room), it goes on as usual
    if (
      state.middlewareData[fallback.name] ||
      state.placement !== state.initialPlacement
    ) {
      return fallback.fn(state);
    }

    const side = state.placement.split("-")[0];
    if (side !== "left" && side !== "right") return {};

    // the room on the side: the tooltip as wide as it is now, minus what of
    // it is outside the viewport
    const overflow = await detectOverflow(state, { padding: VIEWPORT_PADDING });
    const room = state.rects.floating.width - Math.max(0, overflow[side]);

    return room >= MIN_SIDE_WIDTH ? {} : fallback.fn(state);
  },
});

export const toPlacement = (position: TooltipPosition): Placement => {
  switch (position) {
    case "top":
    case "top-left-aligned":
      return "top-start";
    case "top-middle-aligned":
      return "top";
    case "top-right-aligned":
      return "top-end";
    case "bottom-middle-aligned":
      return "bottom";
    case "bottom-right-aligned":
      return "bottom-end";
    case "left":
      return "left-start";
    case "right":
      return "right-start";
    default:
      return "bottom-start";
  }
};

export const toPosition = (placement: Placement): TooltipPosition => {
  const [side, alignment] = placement.split("-");

  if (side === "left" || side === "right") return side;
  if (alignment === "start") return side as TooltipPosition;

  return `${side}-${
    alignment === "end" ? "right" : "middle"
  }-aligned` as TooltipPosition;
};

export type PlaceTooltipResult = {
  x: number;
  y: number;
  position: TooltipPosition;
  // set when shift() moved the tooltip, so the arrow has to follow the target
  arrowX?: number;
  arrowY?: number;
  // room for the tooltip on its side, for the CSS max-width
  availableWidth?: number;
};

const AVAILABLE_WIDTH = "--introjs-tooltip-available-width";

/**
 * Tells the CSS how wide the tooltip can be where it is placed (the CSS
 * clamps its max-width to it), and calls `report` with that width
 */
const fitWidth = (report: (width: number) => void) =>
  size({
    padding: VIEWPORT_PADDING,
    apply({ availableWidth, elements }) {
      const floating = elements.floating as HTMLElement;
      // the CSS clamps the width of the content box: themes with
      // box-sizing: content-box add their padding and border to it
      const style = getComputedStyle(floating);
      const extra =
        style.boxSizing === "border-box"
          ? 0
          : [
              style.paddingLeft,
              style.paddingRight,
              style.borderLeftWidth,
              style.borderRightWidth,
            ].reduce((sum, value) => sum + (parseFloat(value) || 0), 0);

      const available = Math.max(0, availableWidth - extra);
      // set it right away, so the tooltip is measured and placed again
      // with its new size; the Tooltip keeps it in its style afterwards
      floating.style.setProperty(AVAILABLE_WIDTH, `${available}px`);
      report(available);
    },
  });

/**
 * How far the tooltip sticks out of the viewport where it ended up, as
 * middlewareData.overflow
 */
const measureOverflow: Middleware = {
  name: "overflow",
  async fn(state) {
    return {
      data: await detectOverflow(state, { padding: VIEWPORT_PADDING }),
    };
  },
};

type Overflow = { top: number; bottom: number };

const sticksOutVertically = (overflow?: Overflow) =>
  !!overflow && (overflow.top > 0.5 || overflow.bottom > 0.5);

/**
 * Computes where the tooltip goes next to its reference element. Our own
 * types only, so nothing from @floating-ui leaks into the published .d.ts
 */
export const placeTooltip = async (
  reference: HTMLElement,
  tooltip: HTMLElement,
  arrowElement: HTMLElement,
  position: TooltipPosition,
  autoPosition: boolean,
  positionPrecedence: TooltipPosition[]
): Promise<PlaceTooltipResult> => {
  const placement = toPlacement(position);
  const [, alignment] = placement.split("-");
  let available: number | undefined;

  const sideFlip = flip({
    padding: VIEWPORT_PADDING,
    // only change the side when the tooltip doesn't fit on it;
    // shift() handles overflow along the side
    crossAxis: false,
    // keep the requested alignment on the fallback sides
    fallbackPlacements: positionPrecedence
      .map((p) => p.split("-")[0])
      .map((side) => (alignment ? `${side}-${alignment}` : side) as Placement),
  });

  const {
    x,
    y,
    placement: finalPlacement,
    middlewareData,
  } = await computePosition(reference, tooltip, {
    placement,
    middleware: [
      offset(GAP),
      autoPosition ? sideFlip : flipWhenNoRoom(sideFlip),
      shift({ padding: VIEWPORT_PADDING }),
      fitWidth((width) => (available = width)),
      arrow({ element: arrowElement, padding: GAP }),
      measureOverflow,
    ],
  });

  const side = finalPlacement.split("-")[0];

  // No side has room when the target fills the screen (a target taller than
  // the screen with only a narrow strip beside it on a phone): squeezed into
  // that strip, the tooltip becomes a column of a word per line, taller than
  // the screen. Then show it over the target, at the bottom of the part of
  // the page on the screen, as long as it can be read in full there
  if (
    (side === "left" || side === "right") &&
    sticksOutVertically(middlewareData.overflow as Overflow | undefined)
  ) {
    let overAvailable: number | undefined;
    const over = await computePosition(reference, tooltip, {
      placement: "bottom",
      middleware: [
        offset(GAP),
        // across the side as well: into the screen, over the target
        shift({ padding: VIEWPORT_PADDING, crossAxis: true }),
        fitWidth((width) => (overAvailable = width)),
        measureOverflow,
      ],
    });

    if (!sticksOutVertically(over.middlewareData.overflow as Overflow)) {
      return {
        x: over.x,
        y: over.y,
        // not next to the target: no arrow
        position: "floating",
        availableWidth: overAvailable,
      };
    }

    // it doesn't fit there either: keep it beside the target
    if (available !== undefined) {
      tooltip.style.setProperty(AVAILABLE_WIDTH, `${available}px`);
    }
  }

  const shifted =
    !!middlewareData.shift &&
    (middlewareData.shift.x !== 0 || middlewareData.shift.y !== 0);
  const finalPosition = toPosition(finalPlacement as Placement);
  // a side of the precedence keeps the alignment that was asked for, but
  // left and right only come aligned to the top in intro.js: centred or
  // aligned to the bottom there, the CSS of the arrow would point at the
  // top of the target
  const ownArrow = shifted || toPlacement(finalPosition) !== finalPlacement;

  return {
    x,
    y,
    position: finalPosition,
    arrowX: ownArrow ? middlewareData.arrow?.x : undefined,
    arrowY: ownArrow ? middlewareData.arrow?.y : undefined,
    availableWidth: available,
  };
};

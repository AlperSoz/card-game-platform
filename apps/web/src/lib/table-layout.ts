export type SeatSlot =
  | "top-center"
  | "upper-left"
  | "upper-right"
  | "mid-left"
  | "mid-right"
  | "lower-left"
  | "lower-right";

export interface SeatCoordinate {
  slot: SeatSlot;
  xPct: number;
  yPct: number;
  align: "center" | "left" | "right";
}

const SLOT_COORDS: Record<SeatSlot, SeatCoordinate> = {
  "top-center": { slot: "top-center", xPct: 50, yPct: 0, align: "center" },
  "upper-left": { slot: "upper-left", xPct: 12, yPct: 2, align: "left" },
  "upper-right": { slot: "upper-right", xPct: 88, yPct: 2, align: "right" },
  "mid-left": { slot: "mid-left", xPct: 0, yPct: 50, align: "left" },
  "mid-right": { slot: "mid-right", xPct: 100, yPct: 50, align: "right" },
  "lower-left": { slot: "lower-left", xPct: 10, yPct: 80, align: "left" },
  "lower-right": { slot: "lower-right", xPct: 90, yPct: 80, align: "right" }
};

export function getOpponentSeatPositions(count: number): SeatCoordinate[] {
  if (count <= 0) return [];
  switch (count) {
    case 1:
      return [SLOT_COORDS["top-center"]];
    case 2:
      return [SLOT_COORDS["upper-left"], SLOT_COORDS["upper-right"]];
    case 3:
      return [
        SLOT_COORDS["mid-left"],
        SLOT_COORDS["top-center"],
        SLOT_COORDS["mid-right"]
      ];
    case 4:
      return [
        SLOT_COORDS["lower-left"],
        SLOT_COORDS["upper-left"],
        SLOT_COORDS["upper-right"],
        SLOT_COORDS["lower-right"]
      ];
    case 5:
      return [
        SLOT_COORDS["lower-left"],
        SLOT_COORDS["upper-left"],
        SLOT_COORDS["top-center"],
        SLOT_COORDS["upper-right"],
        SLOT_COORDS["lower-right"]
      ];
    default: {
      // Parametric elliptical arc from lower-left (205°) clockwise over the top to lower-right (-25°)
      const result: SeatCoordinate[] = [];
      const startDeg = 200;
      const endDeg = -20;
      for (let i = 0; i < count; i++) {
        const t = count > 1 ? i / (count - 1) : 0.5;
        const rad = ((startDeg + (endDeg - startDeg) * t) * Math.PI) / 180;
        const xPct = Math.round(50 + 48 * Math.cos(rad));
        const yPct = Math.round(48 - 46 * Math.sin(rad));
        const align: SeatCoordinate["align"] =
          xPct < 35 ? "left" : xPct > 65 ? "right" : "center";
        const slot: SeatSlot =
          xPct < 35
            ? yPct < 30
              ? "upper-left"
              : yPct < 65
                ? "mid-left"
                : "lower-left"
            : xPct > 65
              ? yPct < 30
                ? "upper-right"
                : yPct < 65
                  ? "mid-right"
                  : "lower-right"
              : "top-center";
        result.push({ slot, xPct, yPct, align });
      }
      return result;
    }
  }
}

/**
 * Reserves top-center for the House Dealer and places tablemates on left/right arcs.
 */
export function getBlackjackTablematePositions(
  count: number
): SeatCoordinate[] {
  if (count <= 0) return [];
  switch (count) {
    case 1:
      return [{ slot: "mid-left", xPct: 0, yPct: 48, align: "left" }];
    case 2:
      return [
        { slot: "mid-left", xPct: 0, yPct: 48, align: "left" },
        { slot: "mid-right", xPct: 100, yPct: 48, align: "right" }
      ];
    case 3:
      return [
        { slot: "lower-left", xPct: 4, yPct: 76, align: "left" },
        { slot: "upper-left", xPct: 8, yPct: 24, align: "left" },
        { slot: "mid-right", xPct: 100, yPct: 50, align: "right" }
      ];
    case 4:
      return [
        { slot: "lower-left", xPct: 4, yPct: 76, align: "left" },
        { slot: "upper-left", xPct: 6, yPct: 24, align: "left" },
        { slot: "upper-right", xPct: 94, yPct: 24, align: "right" },
        { slot: "lower-right", xPct: 96, yPct: 76, align: "right" }
      ];
    default: {
      const slots: SeatCoordinate[] = [
        { slot: "lower-left", xPct: 2, yPct: 80, align: "left" },
        { slot: "mid-left", xPct: 0, yPct: 48, align: "left" },
        { slot: "upper-left", xPct: 6, yPct: 18, align: "left" },
        { slot: "upper-right", xPct: 94, yPct: 18, align: "right" },
        { slot: "mid-right", xPct: 100, yPct: 48, align: "right" },
        { slot: "lower-right", xPct: 98, yPct: 80, align: "right" }
      ];
      return slots.slice(0, count);
    }
  }
}

export function getSeatAnchorStyle(coord: SeatCoordinate): {
  left: string;
  top: string;
  transform: string;
} {
  let tx = "-50%";
  let ty = "-50%";
  if (coord.slot === "top-center") {
    tx = "-50%";
    ty = "0%";
  } else if (coord.slot === "mid-left") {
    tx = "0%";
    ty = "-50%";
  } else if (coord.slot === "mid-right") {
    tx = "-100%";
    ty = "-50%";
  } else if (coord.slot === "upper-left") {
    tx = "-12%";
    ty = "0%";
  } else if (coord.slot === "upper-right") {
    tx = "-88%";
    ty = "0%";
  } else if (coord.slot === "lower-left") {
    tx = "-12%";
    ty = "-50%";
  } else if (coord.slot === "lower-right") {
    tx = "-88%";
    ty = "-50%";
  }
  return {
    left: `${coord.xPct}%`,
    top: `${coord.yPct}%`,
    transform: `translate(${tx}, ${ty})`
  };
}

export function getSeatChipOriginOffset(
  slot: SeatSlot | "viewer" | "dealer"
): { x: number; y: number } {
  switch (slot) {
    case "dealer":
    case "top-center":
      return { x: 0, y: -115 };
    case "viewer":
      return { x: 0, y: 120 };
    case "upper-left":
      return { x: -165, y: -75 };
    case "upper-right":
      return { x: 165, y: -75 };
    case "mid-left":
      return { x: -200, y: 0 };
    case "mid-right":
      return { x: 200, y: 0 };
    case "lower-left":
      return { x: -165, y: 72 };
    case "lower-right":
      return { x: 165, y: 72 };
  }
}

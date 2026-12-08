import {
  buildCartelaPatternOverlay,
  EMPTY_PATTERN_OVERLAY,
  type CartelaPatternOverlay,
} from "./patterns/cartela-pattern-overlay";
import { normalizeRuleKey } from "./patterns/game-rule-catalog";

const FREE_CELL_INDEX = 12;

export type GameRuleType = string;

export interface CartelaPatternEvaluation {
  cartelaId: string;
  hasLocalPatternComplete: boolean;
  isClaimReady: boolean;
  isOneAway: boolean;
  oneAwayCellIndices: number[];
  missingCellCount: number;
  completedClassicLineCount: number;
  completedPatternCells: number[];
  partialPatternCells: number[];
  progressOverlay: CartelaPatternOverlay;
  sortScore: number;
}

type DirectionGroup = "ROW" | "COLUMN" | "DIAGONAL";

type PatternKind =
  | "LINE"
  | "ROW"
  | "COLUMN"
  | "DIAGONAL"
  | "SQUARE_2X2"
  | "BIG_L"
  | "BIG_T"
  | "BIG_H"
  | "BIG_CROSS"
  | "FOUR_CORNERS"
  | "HALF_HOUSE_10_DIRECTION"
  | "HALF_HOUSE_4_DIRECTION"
  | "RECTANGLE_2X3_OR_3X2"
  | "TRIANGLE_6"
  | "TRIANGLE_4X4"
  | "SMALL_T"
  | "SMALL_CROSS"
  | "CORNER";

interface PatternConstraints {
  touchesFree?: boolean;
  allowDiagonal?: boolean;
  parallelOnly?: boolean;
}

interface ComboRequirement {
  kind: PatternKind;
  count: number;
  group?: string;
  mustNotOverlapGroups?: string[];
  mustNotBeContainedInGroups?: string[];
  constraints?: PatternConstraints;
}

interface ComboRuleSpec {
  type: "COMBO";
  overlap: "ALLOW" | "DISALLOW" | "MIXED";
  requires: ComboRequirement[];
}

interface GroupRuleSpec {
  type: "GROUP";
  variants: number[][];
}

interface FullHouseSpec {
  type: "FULL_HOUSE";
}

type RuleSpec = ComboRuleSpec | GroupRuleSpec | FullHouseSpec;

interface PatternInstance {
  id: string;
  kind: PatternKind;
  cells: number[];
  cellSet: Set<number>;
  touchesFree: boolean;
  usesDiagonal: boolean;
  directionGroup?: DirectionGroup;
}

interface StaticTemplate {
  id: string;
  kind: PatternKind;
  cells: number[];
  touchesFree: boolean;
  usesDiagonal: boolean;
  directionGroup?: DirectionGroup;
}

const coordsToCells = (coords: Array<[number, number]>): number[] =>
  coords.map(([r, c]) => r * 5 + c);

const ROW_TEMPLATES: StaticTemplate[] = Array.from({ length: 5 }, (_, r) => ({
  id: `ROW_${r}`,
  kind: "ROW",
  cells: [r * 5, r * 5 + 1, r * 5 + 2, r * 5 + 3, r * 5 + 4],
  touchesFree: r === 2,
  usesDiagonal: false,
  directionGroup: "ROW",
}));

const COL_TEMPLATES: StaticTemplate[] = Array.from({ length: 5 }, (_, c) => ({
  id: `COL_${c}`,
  kind: "COLUMN",
  cells: [c, 5 + c, 10 + c, 15 + c, 20 + c],
  touchesFree: c === 2,
  usesDiagonal: false,
  directionGroup: "COLUMN",
}));

const DIAG_TEMPLATES: StaticTemplate[] = [
  {
    id: "DIAG_MAIN",
    kind: "DIAGONAL",
    cells: [0, 6, 12, 18, 24],
    touchesFree: true,
    usesDiagonal: true,
    directionGroup: "DIAGONAL",
  },
  {
    id: "DIAG_ANTI",
    kind: "DIAGONAL",
    cells: [4, 8, 12, 16, 20],
    touchesFree: true,
    usesDiagonal: true,
    directionGroup: "DIAGONAL",
  },
];

const ALL_LINE_TEMPLATES: StaticTemplate[] = [
  ...ROW_TEMPLATES.map((t) => ({ ...t, id: `LINE_${t.id}`, kind: "LINE" as const })),
  ...COL_TEMPLATES.map((t) => ({ ...t, id: `LINE_${t.id}`, kind: "LINE" as const })),
  ...DIAG_TEMPLATES.map((t) => ({ ...t, id: `LINE_${t.id}`, kind: "LINE" as const })),
];

const SQUARE_TEMPLATES: StaticTemplate[] = [];
for (let r = 0; r <= 3; r += 1) {
  for (let c = 0; c <= 3; c += 1) {
    const cells = [r * 5 + c, r * 5 + c + 1, (r + 1) * 5 + c, (r + 1) * 5 + c + 1];
    SQUARE_TEMPLATES.push({
      id: `SQ_${r}_${c}`,
      kind: "SQUARE_2X2",
      cells,
      touchesFree: cells.includes(FREE_CELL_INDEX),
      usesDiagonal: false,
    });
  }
}

const RECT_TEMPLATES: StaticTemplate[] = [];
for (let r = 0; r <= 3; r += 1) {
  for (let c = 0; c <= 2; c += 1) {
    const cells = [
      r * 5 + c,
      r * 5 + c + 1,
      r * 5 + c + 2,
      (r + 1) * 5 + c,
      (r + 1) * 5 + c + 1,
      (r + 1) * 5 + c + 2,
    ];
    RECT_TEMPLATES.push({
      id: `RECT23_${r}_${c}`,
      kind: "RECTANGLE_2X3_OR_3X2",
      cells,
      touchesFree: cells.includes(FREE_CELL_INDEX),
      usesDiagonal: false,
    });
  }
}
for (let r = 0; r <= 2; r += 1) {
  for (let c = 0; c <= 3; c += 1) {
    const cells = [
      r * 5 + c,
      r * 5 + c + 1,
      (r + 1) * 5 + c,
      (r + 1) * 5 + c + 1,
      (r + 2) * 5 + c,
      (r + 2) * 5 + c + 1,
    ];
    RECT_TEMPLATES.push({
      id: `RECT32_${r}_${c}`,
      kind: "RECTANGLE_2X3_OR_3X2",
      cells,
      touchesFree: cells.includes(FREE_CELL_INDEX),
      usesDiagonal: false,
    });
  }
}

const SMALL_T_TEMPLATES: StaticTemplate[] = [];
for (let r = 0; r <= 2; r += 1) {
  for (let c = 0; c <= 2; c += 1) {
    const tTop = coordsToCells([[r, c], [r, c + 1], [r, c + 2], [r + 1, c + 1], [r + 2, c + 1]]);
    const tLeft = coordsToCells([[r, c], [r + 1, c], [r + 2, c], [r + 1, c + 1], [r + 1, c + 2]]);
    SMALL_T_TEMPLATES.push(
      { id: `SMT_TOP_${r}_${c}`, kind: "SMALL_T", cells: tTop, touchesFree: tTop.includes(12), usesDiagonal: false },
      { id: `SMT_LEFT_${r}_${c}`, kind: "SMALL_T", cells: tLeft, touchesFree: tLeft.includes(12), usesDiagonal: false },
    );
  }
}
for (let r = 2; r <= 4; r += 1) {
  for (let c = 0; c <= 2; c += 1) {
    const tBot = coordsToCells([[r, c], [r, c + 1], [r, c + 2], [r - 1, c + 1], [r - 2, c + 1]]);
    SMALL_T_TEMPLATES.push({ id: `SMT_BOT_${r}_${c}`, kind: "SMALL_T", cells: tBot, touchesFree: tBot.includes(12), usesDiagonal: false });
  }
}
for (let r = 0; r <= 2; r += 1) {
  for (let c = 2; c <= 4; c += 1) {
    const tRight = coordsToCells([[r, c], [r + 1, c], [r + 2, c], [r + 1, c - 1], [r + 1, c - 2]]);
    SMALL_T_TEMPLATES.push({ id: `SMT_RIGHT_${r}_${c}`, kind: "SMALL_T", cells: tRight, touchesFree: tRight.includes(12), usesDiagonal: false });
  }
}

const SMALL_CROSS_TEMPLATES: StaticTemplate[] = [];
for (let r = 1; r <= 3; r += 1) {
  for (let c = 1; c <= 3; c += 1) {
    const cells = coordsToCells([[r - 1, c], [r, c - 1], [r, c], [r, c + 1], [r + 1, c]]);
    SMALL_CROSS_TEMPLATES.push({
      id: `SMC_${r}_${c}`,
      kind: "SMALL_CROSS",
      cells,
      touchesFree: cells.includes(12),
      usesDiagonal: false,
    });
  }
}

const TRIANGLE_6_LOCAL: Array<Array<[number, number]>> = [
  [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [2, 0]],
  [[0, 0], [0, 1], [0, 2], [1, 1], [1, 2], [2, 2]],
  [[0, 0], [1, 0], [1, 1], [2, 0], [2, 1], [2, 2]],
  [[0, 2], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]],
];
const TRIANGLE_6_TEMPLATES: StaticTemplate[] = [];
for (let r = 0; r <= 2; r += 1) {
  for (let c = 0; c <= 2; c += 1) {
    TRIANGLE_6_LOCAL.forEach((shape, idx) => {
      const cells = coordsToCells(shape.map(([sr, sc]) => [sr + r, sc + c]));
      TRIANGLE_6_TEMPLATES.push({ id: `T6_${r}_${c}_${idx}`, kind: "TRIANGLE_6", cells, touchesFree: cells.includes(12), usesDiagonal: false });
    });
  }
}

const TRIANGLE_4X4_LOCAL: Array<Array<[number, number]>> = [
  [[0, 0], [0, 1], [0, 2], [0, 3], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [3, 0]],
  [[0, 0], [0, 1], [0, 2], [0, 3], [1, 1], [1, 2], [1, 3], [2, 2], [2, 3], [3, 3]],
  [[0, 0], [1, 0], [1, 1], [2, 0], [2, 1], [2, 2], [3, 0], [3, 1], [3, 2], [3, 3]],
  [[0, 3], [1, 2], [1, 3], [2, 1], [2, 2], [2, 3], [3, 0], [3, 1], [3, 2], [3, 3]],
];
const TRIANGLE_4X4_TEMPLATES: StaticTemplate[] = [];
for (let r = 0; r <= 1; r += 1) {
  for (let c = 0; c <= 1; c += 1) {
    TRIANGLE_4X4_LOCAL.forEach((shape, idx) => {
      const cells = coordsToCells(shape.map(([sr, sc]) => [sr + r, sc + c]));
      TRIANGLE_4X4_TEMPLATES.push({ id: `T4_${r}_${c}_${idx}`, kind: "TRIANGLE_4X4", cells, touchesFree: cells.includes(12), usesDiagonal: false });
    });
  }
}

const BIG_L_VARIANTS = [
  coordsToCells([[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [4, 1], [4, 2], [4, 3], [4, 4]]),
  coordsToCells([[0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [4, 3], [4, 2], [4, 1], [4, 0]]),
  coordsToCells([[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [0, 1], [0, 2], [0, 3], [0, 4]]),
  coordsToCells([[0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [0, 3], [0, 2], [0, 1], [0, 0]]),
];

const BIG_T_VARIANTS = [
  coordsToCells([[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [2, 2], [3, 2], [4, 2]]),
  coordsToCells([[4, 0], [4, 1], [4, 2], [4, 3], [4, 4], [3, 2], [2, 2], [1, 2], [0, 2]]),
  coordsToCells([[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [2, 1], [2, 2], [2, 3], [2, 4]]),
  coordsToCells([[0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [2, 3], [2, 2], [2, 1], [2, 0]]),
];

const BIG_H_VARIANTS = [
  coordsToCells([[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [2, 1], [2, 2], [2, 3]]),
  coordsToCells([[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [4, 0], [4, 1], [4, 2], [4, 3], [4, 4], [1, 2], [2, 2], [3, 2]]),
];

const BIG_CROSS_CELLS = coordsToCells([[2, 0], [2, 1], [2, 2], [2, 3], [2, 4], [0, 2], [1, 2], [3, 2], [4, 2]]);
const FOUR_CORNERS_CELLS = [0, 4, 20, 24];

const BIG_N_OR_Z_VARIANTS = [
  coordsToCells([[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [1, 1], [2, 2], [3, 3], [0, 4], [1, 4], [2, 4], [3, 4], [4, 4]]),
  coordsToCells([[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [1, 3], [2, 2], [3, 1], [4, 0], [4, 1], [4, 2], [4, 3], [4, 4]]),
];

const BIG_M_OR_W_VARIANTS = [
  coordsToCells([[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [1, 1], [2, 2], [1, 3], [0, 4], [1, 4], [2, 4], [3, 4], [4, 4]]),
  coordsToCells([[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [3, 1], [2, 2], [3, 3], [0, 4], [1, 4], [2, 4], [3, 4], [4, 4]]),
  coordsToCells([[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [1, 3], [2, 2], [3, 3], [4, 0], [4, 1], [4, 2], [4, 3], [4, 4]]),
  coordsToCells([[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [1, 1], [2, 2], [3, 1], [4, 0], [4, 1], [4, 2], [4, 3], [4, 4]]),
];

const ONE_ANGLE_ROW_COLUMN_DIAGONAL_VARIANTS = [
  Array.from(new Set([...ROW_TEMPLATES[0].cells, ...COL_TEMPLATES[0].cells, ...DIAG_TEMPLATES[0].cells])),
  Array.from(new Set([...ROW_TEMPLATES[0].cells, ...COL_TEMPLATES[4].cells, ...DIAG_TEMPLATES[1].cells])),
  Array.from(new Set([...ROW_TEMPLATES[4].cells, ...COL_TEMPLATES[0].cells, ...DIAG_TEMPLATES[1].cells])),
  Array.from(new Set([...ROW_TEMPLATES[4].cells, ...COL_TEMPLATES[4].cells, ...DIAG_TEMPLATES[0].cells])),
];

const HALF_HOUSE_4_VARIANTS = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 15, 16, 20],
  [0, 1, 2, 3, 4, 6, 7, 8, 9, 12, 13, 14, 18, 19, 24],
  [0, 5, 6, 10, 11, 12, 15, 16, 17, 18, 20, 21, 22, 23, 24],
  [4, 8, 9, 12, 13, 14, 16, 17, 18, 19, 20, 21, 22, 23, 24],
];

const HALF_HOUSE_10_VARIANTS = [
  [...ROW_TEMPLATES[0].cells, ...ROW_TEMPLATES[1].cells, ...ROW_TEMPLATES[2].cells],
  [...ROW_TEMPLATES[2].cells, ...ROW_TEMPLATES[3].cells, ...ROW_TEMPLATES[4].cells],
  [...ROW_TEMPLATES[1].cells, ...ROW_TEMPLATES[2].cells, ...ROW_TEMPLATES[3].cells],
  [...COL_TEMPLATES[0].cells, ...COL_TEMPLATES[1].cells, ...COL_TEMPLATES[2].cells],
  [...COL_TEMPLATES[2].cells, ...COL_TEMPLATES[3].cells, ...COL_TEMPLATES[4].cells],
  [...COL_TEMPLATES[1].cells, ...COL_TEMPLATES[2].cells, ...COL_TEMPLATES[3].cells],
  ...HALF_HOUSE_4_VARIANTS,
];

const ALL_STATIC_TEMPLATES: Record<PatternKind, StaticTemplate[]> = {
  LINE: ALL_LINE_TEMPLATES,
  ROW: ROW_TEMPLATES,
  COLUMN: COL_TEMPLATES,
  DIAGONAL: DIAG_TEMPLATES,
  SQUARE_2X2: SQUARE_TEMPLATES,
  RECTANGLE_2X3_OR_3X2: RECT_TEMPLATES,
  SMALL_T: SMALL_T_TEMPLATES,
  SMALL_CROSS: SMALL_CROSS_TEMPLATES,
  TRIANGLE_6: TRIANGLE_6_TEMPLATES,
  TRIANGLE_4X4: TRIANGLE_4X4_TEMPLATES,
  BIG_L: BIG_L_VARIANTS.map((cells, idx) => ({ id: `BIGL_${idx}`, kind: "BIG_L", cells, touchesFree: false, usesDiagonal: false })),
  BIG_T: BIG_T_VARIANTS.map((cells, idx) => ({ id: `BIGT_${idx}`, kind: "BIG_T", cells, touchesFree: true, usesDiagonal: false })),
  BIG_H: BIG_H_VARIANTS.map((cells, idx) => ({ id: `BIGH_${idx}`, kind: "BIG_H", cells, touchesFree: true, usesDiagonal: false })),
  BIG_CROSS: [{ id: "BIGCROSS", kind: "BIG_CROSS", cells: BIG_CROSS_CELLS, touchesFree: true, usesDiagonal: false }],
  FOUR_CORNERS: [{ id: "4C", kind: "FOUR_CORNERS", cells: FOUR_CORNERS_CELLS, touchesFree: false, usesDiagonal: false }],
  CORNER: FOUR_CORNERS_CELLS.map((cell, idx) => ({ id: `CORNER_${idx}`, kind: "CORNER", cells: [cell], touchesFree: false, usesDiagonal: false })),
  HALF_HOUSE_10_DIRECTION: HALF_HOUSE_10_VARIANTS.map((cells, idx) => ({ id: `HH10_${idx}`, kind: "HALF_HOUSE_10_DIRECTION", cells, touchesFree: true, usesDiagonal: false })),
  HALF_HOUSE_4_DIRECTION: HALF_HOUSE_4_VARIANTS.map((cells, idx) => ({ id: `HH4_${idx}`, kind: "HALF_HOUSE_4_DIRECTION", cells, touchesFree: true, usesDiagonal: false })),
};

const RULE_SPECS: Record<string, RuleSpec> = {
  FULL_HOUSE: { type: "FULL_HOUSE" },
  BIG_N_OR_Z: { type: "GROUP", variants: BIG_N_OR_Z_VARIANTS },
  BIG_M_OR_W: { type: "GROUP", variants: BIG_M_OR_W_VARIANTS },
  ONE_ANGLE_ROW_COLUMN_DIAGONAL: { type: "GROUP", variants: ONE_ANGLE_ROW_COLUMN_DIAGONAL_VARIANTS },
  FOUR_CORNERS: { type: "GROUP", variants: [FOUR_CORNERS_CELLS] },
  HALF_HOUSE_10_DIRECTIONS: { type: "GROUP", variants: HALF_HOUSE_10_VARIANTS },
  HALF_HOUSE_4_DIRECTIONS: { type: "GROUP", variants: HALF_HOUSE_4_VARIANTS },
  ONE_LINE: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "LINE", count: 1 }] },
  TWO_LINES: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "LINE", count: 2 }] },
  THREE_LINES: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "LINE", count: 3 }] },
  FOUR_LINES: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "LINE", count: 4 }] },
  MIX_05: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "LINE", count: 5 }] },
  SIX_LINES: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "LINE", count: 6 }] },
  MIX_10: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "LINE", count: 7 }] },
  EIGHT_LINES: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "LINE", count: 8 }] },
  ONE_ROW: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "ROW", count: 1 }] },
  TWO_ROWS: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "ROW", count: 2 }] },
  THREE_ROWS: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "ROW", count: 3 }] },
  ONE_COLUMN: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "COLUMN", count: 1 }] },
  TWO_COLUMNS: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "COLUMN", count: 2 }] },
  THREE_COLUMNS: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "COLUMN", count: 3 }] },
  ONE_DIAGONAL: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "DIAGONAL", count: 1 }] },
  TWO_DIAGONALS: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "DIAGONAL", count: 2 }] },
  ONE_LINE_TOUCH_FREE: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "LINE", count: 1, constraints: { touchesFree: true } }] },
  ONE_LINE_WITHOUT_FREE: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "LINE", count: 1, constraints: { touchesFree: false } }] },
  MIX_12: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "LINE", count: 3, constraints: { touchesFree: true } }] },
  MIX_06: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "LINE", count: 3, constraints: { touchesFree: false } }] },
  FOUR_LINES_WITHOUT_FREE: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "LINE", count: 4, constraints: { touchesFree: false } }] },
  FOUR_LINES_WITHOUT_DIAGONAL: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "LINE", count: 4, constraints: { allowDiagonal: false } }] },
  THREE_PARALLEL_LINES: { type: "COMBO", overlap: "DISALLOW", requires: [{ kind: "LINE", count: 3, constraints: { parallelOnly: true } }] },
  FOUR_PARALLEL_LINES: { type: "COMBO", overlap: "DISALLOW", requires: [{ kind: "LINE", count: 4, constraints: { parallelOnly: true } }] },
  ONE_ROW_ONE_COLUMN: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "ROW", count: 1 }, { kind: "COLUMN", count: 1 }] },
  TWO_ROWS_ONE_COLUMN: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "ROW", count: 2 }, { kind: "COLUMN", count: 1 }] },
  MIX_13: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "COLUMN", count: 2 }, { kind: "ROW", count: 2 }] },
  THREE_ROWS_TWO_COLUMNS: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "ROW", count: 3 }, { kind: "COLUMN", count: 2 }] },
  MIX_09: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "COLUMN", count: 1 }, { kind: "ROW", count: 1 }, { kind: "DIAGONAL", count: 1 }] },
  THREE_ROWS_ONE_DIAGONAL: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "ROW", count: 3 }, { kind: "DIAGONAL", count: 1 }] },
  MIX_03: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "COLUMN", count: 3 }, { kind: "DIAGONAL", count: 1 }] },
  TWO_DIAGONALS_ONE_ROW: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "DIAGONAL", count: 2 }, { kind: "ROW", count: 1 }] },
  MIX_01: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "COLUMN", count: 2 }, { kind: "ROW", count: 2 }, { kind: "DIAGONAL", count: 1 }] },
  MIX_14: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "LINE", count: 1, constraints: { touchesFree: true } }, { kind: "LINE", count: 2, constraints: { touchesFree: false } }] },
  TWO_LINES_FREE_TWO_WITHOUT_FREE: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "LINE", count: 2, constraints: { touchesFree: true } }, { kind: "LINE", count: 2, constraints: { touchesFree: false } }] },
  TWO_PARALLEL_LINES_TWO_DIAGONALS: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "LINE", count: 2, constraints: { parallelOnly: true } }, { kind: "DIAGONAL", count: 2 }] },
  THREE_PARALLEL_LINES_ONE_DIAGONAL: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "LINE", count: 3, constraints: { parallelOnly: true } }, { kind: "DIAGONAL", count: 1 }] },
  ONE_SQUARE: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "SQUARE_2X2", count: 1 }] },
  TWO_SQUARES: { type: "COMBO", overlap: "DISALLOW", requires: [{ kind: "SQUARE_2X2", count: 2 }] },
  MIX_11: { type: "COMBO", overlap: "DISALLOW", requires: [{ kind: "SQUARE_2X2", count: 3 }] },
  MIX_02: { type: "COMBO", overlap: "DISALLOW", requires: [{ kind: "SQUARE_2X2", count: 4 }] },
  ONE_RECTANGLE: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "RECTANGLE_2X3_OR_3X2", count: 1 }] },
  THREE_RECTANGLES: { type: "COMBO", overlap: "DISALLOW", requires: [{ kind: "RECTANGLE_2X3_OR_3X2", count: 3 }] },
  BIG_H: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "BIG_H", count: 1 }] },
  MIX_08: { type: "COMBO", overlap: "DISALLOW", requires: [{ kind: "ROW", count: 2 }, { kind: "SQUARE_2X2", count: 1 }] },
  TWO_ROWS_ONE_SQUARE_ALT: { type: "COMBO", overlap: "DISALLOW", requires: [{ kind: "ROW", count: 2 }, { kind: "SQUARE_2X2", count: 1 }] },
  MIX_04: { type: "COMBO", overlap: "DISALLOW", requires: [{ kind: "BIG_T", count: 1 }, { kind: "SQUARE_2X2", count: 2 }] },
  MIX_07: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "BIG_L", count: 1 }, { kind: "DIAGONAL", count: 1 }] },
  BIG_CROSS_ONE_DIAGONAL: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "BIG_CROSS", count: 1 }, { kind: "DIAGONAL", count: 1 }] },
  BIG_CROSS_ONE_SQUARE: { type: "COMBO", overlap: "DISALLOW", requires: [{ kind: "BIG_CROSS", count: 1 }, { kind: "SQUARE_2X2", count: 1 }] },
  BIG_T_ONE_DIAGONAL: { type: "COMBO", overlap: "ALLOW", requires: [{ kind: "BIG_T", count: 1 }, { kind: "DIAGONAL", count: 1 }] },
  BIG_T_THREE_SQUARES: { type: "COMBO", overlap: "DISALLOW", requires: [{ kind: "BIG_T", count: 1 }, { kind: "SQUARE_2X2", count: 3 }] },
  THREE_SMALL_T: { type: "COMBO", overlap: "DISALLOW", requires: [{ kind: "SMALL_T", count: 3 }] },
  SMALL_T_TWO_SQUARES: { type: "COMBO", overlap: "DISALLOW", requires: [{ kind: "SMALL_T", count: 1 }, { kind: "SQUARE_2X2", count: 2 }] },
  ONE_LINE_TWO_TRIANGLES: { type: "COMBO", overlap: "DISALLOW", requires: [{ kind: "LINE", count: 1 }, { kind: "TRIANGLE_6", count: 2 }] },
  ONE_LINE_TRIANGLE_4X4: { type: "COMBO", overlap: "DISALLOW", requires: [{ kind: "LINE", count: 1 }, { kind: "TRIANGLE_4X4", count: 1 }] },
  BIG_L_ONE_RECTANGLE: { type: "COMBO", overlap: "DISALLOW", requires: [{ kind: "BIG_L", count: 1 }, { kind: "RECTANGLE_2X3_OR_3X2", count: 1 }] },
  ONE_LINE_THREE_SQUARES: { type: "COMBO", overlap: "DISALLOW", requires: [{ kind: "LINE", count: 1 }, { kind: "SQUARE_2X2", count: 3 }] },
  FOUR_ANGLES_TWO_RECTANGLES: { type: "COMBO", overlap: "DISALLOW", requires: [{ kind: "FOUR_CORNERS", count: 1 }, { kind: "RECTANGLE_2X3_OR_3X2", count: 2 }] },
  THREE_SQUARES_TWO_ANGLES: { type: "COMBO", overlap: "DISALLOW", requires: [{ kind: "SQUARE_2X2", count: 3 }, { kind: "CORNER", count: 2 }] },
  SMALL_CROSS_TRIANGLE_SQUARE: { type: "COMBO", overlap: "DISALLOW", requires: [{ kind: "SMALL_CROSS", count: 1 }, { kind: "TRIANGLE_6", count: 1 }, { kind: "SQUARE_2X2", count: 1 }] },
  FOUR_ANGLES_TWO_SQUARES: {
    type: "COMBO",
    overlap: "MIXED",
    requires: [
      { kind: "FOUR_CORNERS", count: 1, group: "ANGLES" },
      { kind: "SQUARE_2X2", count: 2, group: "SQUARES", mustNotOverlapGroups: ["SQUARES", "ANGLES"] },
    ],
  },
  ONE_COLUMN_ONE_ROW_ONE_SQUARE: {
    type: "COMBO",
    overlap: "MIXED",
    requires: [
      { kind: "COLUMN", count: 1, group: "LINES" },
      { kind: "ROW", count: 1, group: "LINES" },
      { kind: "SQUARE_2X2", count: 1, mustNotOverlapGroups: ["LINES"] },
    ],
  },
  BIG_T_TWO_LINES: {
    type: "COMBO",
    overlap: "MIXED",
    requires: [
      { kind: "BIG_T", count: 1, group: "BIG_T" },
      { kind: "LINE", count: 2, group: "LINES", mustNotBeContainedInGroups: ["BIG_T"] },
    ],
  },
  TWO_ANGLES_THREE_LINES: {
    type: "COMBO",
    overlap: "MIXED",
    requires: [
      { kind: "LINE", count: 3, group: "LINES" },
      { kind: "CORNER", count: 2, group: "ANGLES", mustNotOverlapGroups: ["LINES"] },
    ],
  },
  BIG_T_ONE_DIAGONAL_ONE_SQUARE: {
    type: "COMBO",
    overlap: "MIXED",
    requires: [
      { kind: "BIG_T", count: 1, group: "BIG_T" },
      { kind: "DIAGONAL", count: 1, group: "DIAGONAL" },
      { kind: "SQUARE_2X2", count: 1, group: "SQUARE", mustNotOverlapGroups: ["BIG_T", "DIAGONAL"] },
    ],
  },
  TWO_LINES_TWO_SQUARES: {
    type: "COMBO",
    overlap: "MIXED",
    requires: [
      { kind: "LINE", count: 2, group: "LINES" },
      { kind: "SQUARE_2X2", count: 2, group: "SQUARES", mustNotOverlapGroups: ["SQUARES", "LINES"] },
    ],
  },
};

function matchesConstraints(tmpl: StaticTemplate, c?: PatternConstraints): boolean {
  if (!c) return true;
  if (c.touchesFree !== undefined && tmpl.touchesFree !== c.touchesFree) return false;
  if (c.allowDiagonal === false && tmpl.usesDiagonal) return false;
  return true;
}

/** One immutable instance per static template: no Set allocation per solve. */
const INSTANCES = new Map<StaticTemplate, PatternInstance>();
function instanceOf(tmpl: StaticTemplate): PatternInstance {
  let inst = INSTANCES.get(tmpl);
  if (!inst) {
    inst = { ...tmpl, cellSet: new Set(tmpl.cells) };
    INSTANCES.set(tmpl, inst);
  }
  return inst;
}

function getCompletedInstances(
  markedSet: Set<number>,
  kind: PatternKind,
  constraints?: PatternConstraints,
): PatternInstance[] {
  const templates = ALL_STATIC_TEMPLATES[kind] || [];
  const results: PatternInstance[] = [];
  for (const tmpl of templates) {
    if (!matchesConstraints(tmpl, constraints)) continue;
    if (tmpl.cells.every((idx) => markedSet.has(idx))) results.push(instanceOf(tmpl));
  }
  return results;
}

function cellsOverlap(a: PatternInstance, b: PatternInstance): boolean {
  for (const idx of a.cells) {
    if (b.cellSet.has(idx)) return true;
  }
  return false;
}

function containsPattern(outer: PatternInstance, inner: PatternInstance): boolean {
  return inner.cells.every((idx) => outer.cellSet.has(idx));
}

interface SolutionResult {
  cells: number[];
  patterns: PatternInstance[];
}

function canAddCandidate(
  spec: ComboRuleSpec,
  cand: PatternInstance,
  req: ComboRequirement,
  group: PatternInstance[],
  selected: Array<{ inst: PatternInstance; req: ComboRequirement }>,
): boolean {
  if (req.constraints?.parallelOnly) {
    const dir = cand.directionGroup;
    if (!dir || dir === "DIAGONAL") return false;
    if (group.length > 0 && group[0].directionGroup !== dir) return false;
  }

  if (spec.overlap === "DISALLOW") {
    for (const g of group) if (cellsOverlap(g, cand)) return false;
    for (const ex of selected) if (cellsOverlap(cand, ex.inst)) return false;
  } else if (spec.overlap === "MIXED") {
    const blockedOverlap = req.mustNotOverlapGroups;
    const blockedContain = req.mustNotBeContainedInGroups;
    if (req.group && blockedOverlap?.includes(req.group)) {
      for (const g of group) if (cellsOverlap(g, cand)) return false;
    }
    for (const ex of selected) {
      const exGroup = ex.req.group;
      if (!exGroup) continue;
      if (blockedOverlap?.includes(exGroup) && cellsOverlap(cand, ex.inst)) return false;
      if (blockedContain?.includes(exGroup) && containsPattern(ex.inst, cand)) return false;
    }
  }
  return true;
}

function findComboSolution(spec: ComboRuleSpec, markedSet: Set<number>): SolutionResult | null {
  const pools = spec.requires.map((req) => ({
    req,
    candidates: getCompletedInstances(markedSet, req.kind, req.constraints),
  }));

  for (const p of pools) {
    if (p.candidates.length < p.req.count) return null;
  }

  const hasParallel = spec.requires.some((r) => r.constraints?.parallelOnly);

  if (spec.overlap === "ALLOW" && !hasParallel) {
    const picked = pools.flatMap((p) => p.candidates.slice(0, p.req.count));
    return {
      cells: Array.from(new Set(picked.flatMap((i) => i.cells))),
      patterns: picked,
    };
  }

  /** Picks from earlier requirements, with the requirement each came from. */
  const selected: Array<{ inst: PatternInstance; req: ComboRequirement }> = [];
  /** Picks for the requirement currently being filled. */
  const group: PatternInstance[] = [];

  function fill(poolIdx: number, start: number): SolutionResult | null {
    if (poolIdx >= pools.length) {
      const patterns = selected.map((s) => s.inst);
      return {
        cells: Array.from(new Set(patterns.flatMap((p) => p.cells))),
        patterns,
      };
    }
    const { req, candidates } = pools[poolIdx];
    if (group.length === req.count) {
      // Requirement satisfied: move its picks to `selected` and fill the next one.
      const picks = group.splice(0, group.length);
      picks.forEach((inst) => selected.push({ inst, req }));
      const found = fill(poolIdx + 1, 0);
      if (found) return found;
      selected.splice(selected.length - picks.length, picks.length);
      group.push(...picks);
      return null;
    }
    const need = req.count - group.length;
    for (let i = start; i <= candidates.length - need; i += 1) {
      const cand = candidates[i];
      if (!canAddCandidate(spec, cand, req, group, selected)) continue;
      group.push(cand);
      const found = fill(poolIdx, i + 1);
      group.pop();
      if (found) return found;
    }
    return null;
  }

  return fill(0, 0);
}

/**
 * Best partial selection of completed sub-patterns when the full combo rule is not
 * yet complete (e.g., 1 line in TWO_LINES or 1 square in MIX_08).
 */
function findComboPartialPatterns(spec: ComboRuleSpec, markedSet: Set<number>): PatternInstance[] {
  const pools = spec.requires.map((req) => ({
    req,
    candidates: getCompletedInstances(markedSet, req.kind, req.constraints),
  }));

  if (pools.every((p) => p.candidates.length === 0)) {
    return [];
  }

  const hasParallel = spec.requires.some((r) => r.constraints?.parallelOnly);
  if (spec.overlap === "ALLOW" && !hasParallel) {
    return pools.flatMap((p) => p.candidates.slice(0, p.req.count));
  }

  let bestPatterns: PatternInstance[] = [];
  let bestCoveredCount = 0;
  let visits = 0;
  const MAX_VISITS = 512;

  const selected: Array<{ inst: PatternInstance; req: ComboRequirement }> = [];
  const group: PatternInstance[] = [];

  function recordCurrentBest(): void {
    const totalCount = selected.length + group.length;
    if (totalCount === 0) return;
    const all = [...selected.map((s) => s.inst), ...group];
    const coveredCount = new Set(all.flatMap((p) => p.cells)).size;
    if (
      all.length > bestPatterns.length ||
      (all.length === bestPatterns.length && coveredCount > bestCoveredCount)
    ) {
      bestPatterns = all;
      bestCoveredCount = coveredCount;
    }
  }

  function search(poolIdx: number, start: number): void {
    if (visits >= MAX_VISITS) return;
    visits += 1;

    if (poolIdx >= pools.length) {
      recordCurrentBest();
      return;
    }

    const { req, candidates } = pools[poolIdx];
    if (group.length < req.count) {
      for (let i = start; i < candidates.length; i += 1) {
        const cand = candidates[i];
        if (!canAddCandidate(spec, cand, req, group, selected)) continue;
        group.push(cand);
        search(poolIdx, i + 1);
        group.pop();
      }
    }

    // Also allow advancing to the next requirement with what we already completed in this pool.
    const picks = group.splice(0, group.length);
    picks.forEach((inst) => selected.push({ inst, req }));
    search(poolIdx + 1, 0);
    selected.splice(selected.length - picks.length, picks.length);
    group.push(...picks);
  }

  search(0, 0);
  return bestPatterns;
}

function solveRuleSpec(spec: RuleSpec, markedSet: Set<number>): SolutionResult | null {
  if (spec.type === "FULL_HOUSE") {
    if (markedSet.size >= 25) {
      return { cells: Array.from({ length: 25 }, (_, i) => i), patterns: [] };
    }
    return null;
  }

  if (spec.type === "GROUP") {
    for (const variant of spec.variants) {
      if (variant.every((idx) => markedSet.has(idx))) {
        return { cells: variant, patterns: [] };
      }
    }
    return null;
  }

  return findComboSolution(spec, markedSet);
}

function buildProgressOverlay(
  patterns: readonly PatternInstance[],
  fallbackCells: readonly number[],
): CartelaPatternOverlay {
  if (patterns.length > 0) {
    return buildCartelaPatternOverlay(
      patterns.map((p) => ({
        type: p.kind,
        key: p.id.toLowerCase(),
        cellIndices: p.cells,
      })),
    );
  }
  if (fallbackCells.length > 0) {
    return buildCartelaPatternOverlay(undefined, fallbackCells);
  }
  return EMPTY_PATTERN_OVERLAY;
}

function estimateMissingCells(spec: RuleSpec, markedSet: Set<number>): number {
  if (spec.type === "FULL_HOUSE") {
    return Math.max(0, 25 - markedSet.size);
  }
  if (spec.type === "GROUP") {
    let best = 25;
    for (const variant of spec.variants) {
      const missing = variant.filter((idx) => !markedSet.has(idx)).length;
      if (missing < best) best = missing;
    }
    return best;
  }
  let missingSum = 0;
  for (const req of spec.requires) {
    const templates = (ALL_STATIC_TEMPLATES[req.kind] || []).filter((t) =>
      matchesConstraints(t, req.constraints),
    );
    const distances = templates
      .map((t) => t.cells.filter((idx) => !markedSet.has(idx)).length)
      .sort((a, b) => a - b);
    for (let i = 0; i < req.count; i += 1) {
      missingSum += distances[i] ?? 5;
    }
  }
  return Math.max(0, Math.min(25, missingSum));
}

/**
 * Cells whose marking could complete the rule: only a cell that is the single missing
 * cell of some relevant template can turn an incomplete card complete. Testing just
 * these (instead of all unmarked cells) gives the same one-away set, far cheaper.
 */
function oneAwayCandidates(spec: RuleSpec, markedSet: Set<number>): number[] {
  if (spec.type === "FULL_HOUSE") {
    if (markedSet.size !== 24) return [];
    for (let i = 0; i < 25; i += 1) if (!markedSet.has(i)) return [i];
    return [];
  }
  const out = new Set<number>();
  const consider = (cells: readonly number[]) => {
    let missing = -1;
    for (const idx of cells) {
      if (markedSet.has(idx)) continue;
      if (missing !== -1) return;
      missing = idx;
    }
    if (missing !== -1) out.add(missing);
  };
  if (spec.type === "GROUP") {
    spec.variants.forEach(consider);
  } else {
    for (const req of spec.requires) {
      for (const tmpl of ALL_STATIC_TEMPLATES[req.kind] || []) {
        if (matchesConstraints(tmpl, req.constraints)) consider(tmpl.cells);
      }
    }
  }
  return [...out].sort((a, b) => a - b);
}

export interface EvaluateOptions {
  /**
   * Compute the one-away cells (used for sorting / hints). Off when only "is the
   * pattern complete, and which cells" matters (BINGO readiness): much cheaper.
   */
  lookahead?: boolean;
}

export function evaluateCartelaRule(
  cartelaId: string,
  markedIndices: Set<number>,
  ruleType: GameRuleType = "ONE_LINE",
  options: EvaluateOptions = {},
): CartelaPatternEvaluation {
  const lookahead = options.lookahead ?? true;
  const normalizedMarked = new Set<number>(markedIndices);
  normalizedMarked.add(FREE_CELL_INDEX);

  const normalizedKey = normalizeRuleKey(ruleType);
  const spec = RULE_SPECS[normalizedKey] ?? RULE_SPECS.ONE_LINE;

  // Classic completed line count for LINES sort mode
  let completedClassicLineCount = 0;
  for (const tmpl of ALL_LINE_TEMPLATES) {
    if (tmpl.cells.every((idx) => normalizedMarked.has(idx))) {
      completedClassicLineCount += 1;
    }
  }

  const solution = solveRuleSpec(spec, normalizedMarked);
  const completedCells = solution?.cells ?? null;
  const hasLocalPatternComplete = completedCells !== null;

  const partialPatterns =
    !hasLocalPatternComplete && spec.type === "COMBO"
      ? findComboPartialPatterns(spec, normalizedMarked)
      : [];
  const partialPatternCells = hasLocalPatternComplete
    ? completedCells
    : partialPatterns.length > 0
      ? Array.from(new Set(partialPatterns.flatMap((p) => p.cells)))
      : [];
  const progressOverlay = hasLocalPatternComplete
    ? buildProgressOverlay(solution?.patterns ?? [], completedCells)
    : buildProgressOverlay(partialPatterns, []);

  // Exact single-cell lookahead for 1-away across ANY combo/group/house rule
  const oneAwayCellIndices: number[] = [];
  if (!hasLocalPatternComplete && lookahead) {
    for (const cellIdx of oneAwayCandidates(spec, normalizedMarked)) {
      normalizedMarked.add(cellIdx);
      const hits = solveRuleSpec(spec, normalizedMarked) !== null;
      normalizedMarked.delete(cellIdx);
      if (hits) {
        oneAwayCellIndices.push(cellIdx);
      }
    }
  }

  const isOneAway = !hasLocalPatternComplete && oneAwayCellIndices.length > 0;
  const missingCellCount = hasLocalPatternComplete
    ? 0
    : isOneAway
      ? 1
      : Math.max(2, estimateMissingCells(spec, normalizedMarked));

  const sortScore = hasLocalPatternComplete
    ? 1_000_000 + normalizedMarked.size
    : isOneAway
      ? 500_000 + oneAwayCellIndices.length * 100 + normalizedMarked.size
      : (25 - missingCellCount) * 1000 + normalizedMarked.size;

  return {
    cartelaId,
    hasLocalPatternComplete,
    isClaimReady: hasLocalPatternComplete,
    isOneAway,
    oneAwayCellIndices,
    missingCellCount,
    completedClassicLineCount,
    completedPatternCells: completedCells ?? [],
    partialPatternCells,
    progressOverlay,
    sortScore,
  };
}

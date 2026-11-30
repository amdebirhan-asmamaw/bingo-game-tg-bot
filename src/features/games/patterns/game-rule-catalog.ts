import {
  pickRuleLocaleText,
  RULE_DESCRIPTION_TRANSLATIONS,
  SAMPLE_LABEL_TRANSLATIONS,
  type RuleLocale,
} from "./rule-i18n";

export type { RuleLocale };

export interface LocalizedRuleName {
  en: string;
  am: string;
  ti: string;
  om: string;
}

export interface RulePreviewSample {
  label: string;
  cells: number[];
}

export type RuleCategoryFilter = "all" | "lines" | "shapes" | "houses" | "combos";

export interface GameRuleCatalogEntry {
  key: string;
  category: Exclude<RuleCategoryFilter, "all">;
  names: LocalizedRuleName;
  samples: RulePreviewSample[];
}

const row = (r: number) => [r * 5, r * 5 + 1, r * 5 + 2, r * 5 + 3, r * 5 + 4];
const col = (c: number) => [c, 5 + c, 10 + c, 15 + c, 20 + c];
const diagMain = () => [0, 6, 12, 18, 24];
const diagAnti = () => [4, 8, 12, 16, 20];
const sq = (r: number, c: number) => [r * 5 + c, r * 5 + c + 1, (r + 1) * 5 + c, (r + 1) * 5 + c + 1];
const rect2x3 = (r: number, c: number) => [
  r * 5 + c,
  r * 5 + c + 1,
  r * 5 + c + 2,
  (r + 1) * 5 + c,
  (r + 1) * 5 + c + 1,
  (r + 1) * 5 + c + 2,
];
const tri6 = (r: number, c: number) => [
  r * 5 + c,
  r * 5 + c + 1,
  r * 5 + c + 2,
  (r + 1) * 5 + c,
  (r + 1) * 5 + c + 1,
  (r + 2) * 5 + c,
];
const tri4x4 = () => [0, 1, 2, 3, 5, 6, 7, 10, 11, 15];
const smallT = (r: number, c: number) => [
  r * 5 + c,
  r * 5 + c + 1,
  r * 5 + c + 2,
  (r + 1) * 5 + c + 1,
  (r + 2) * 5 + c + 1,
];
const smallCross = (r: number, c: number) => [
  (r - 1) * 5 + c,
  r * 5 + c - 1,
  r * 5 + c,
  r * 5 + c + 1,
  (r + 1) * 5 + c,
];
const bigT = () => [0, 1, 2, 3, 4, 7, 12, 17, 22];
const bigL = () => [0, 5, 10, 15, 20, 21, 22, 23, 24];
const bigCross = () => [2, 7, 10, 11, 12, 13, 14, 17, 22];
const corners4 = () => [0, 4, 20, 24];
const uniq = (...lists: number[][]) => Array.from(new Set(lists.flat())).sort((a, b) => a - b);

export const GAME_RULE_CATALOG: GameRuleCatalogEntry[] = [
  {
    key: "ONE_LINE",
    category: "lines",
    names: { en: "1 line", am: "1 መስመር", ti: "1 መስመር", om: "1 line" },
    samples: [
      { label: "Top Row", cells: row(0) },
      { label: "Main Diagonal", cells: diagMain() },
      { label: "N Column", cells: col(2) },
    ],
  },
  {
    key: "TWO_LINES",
    category: "lines",
    names: { en: "2 lines", am: "2 መስመር", ti: "2 መስመር", om: "2 lines" },
    samples: [{ label: "Row + Column", cells: uniq(row(0), col(2)) }],
  },
  {
    key: "THREE_LINES",
    category: "lines",
    names: { en: "3 lines", am: "3 መስመር", ti: "3 መስመር", om: "3 lines" },
    samples: [{ label: "2 Rows + 1 Diagonal", cells: uniq(row(0), row(4), diagMain()) }],
  },
  {
    key: "FOUR_LINES",
    category: "lines",
    names: { en: "4 lines", am: "4 መስመር", ti: "4 መስመር", om: "4 lines" },
    samples: [{ label: "2 Rows + 2 Columns", cells: uniq(row(0), row(4), col(0), col(4)) }],
  },
  {
    key: "MIX_05",
    category: "lines",
    names: { en: "5 lines", am: "5 መስመር", ti: "5 መስመር", om: "5 lines" },
    samples: [{ label: "5 Lines", cells: uniq(row(0), row(2), row(4), col(0), col(4)) }],
  },
  {
    key: "SIX_LINES",
    category: "lines",
    names: { en: "6 lines", am: "6 መስመር", ti: "6 መስመር", om: "6 lines" },
    samples: [{ label: "6 Lines", cells: uniq(row(0), row(2), row(4), col(0), col(2), diagMain()) }],
  },
  {
    key: "MIX_10",
    category: "lines",
    names: { en: "7 lines", am: "7 መስመር", ti: "7 መስመር", om: "7 lines" },
    samples: [
      { label: "7 Lines", cells: uniq(row(0), row(1), row(3), row(4), col(0), col(2), diagAnti()) },
    ],
  },
  {
    key: "EIGHT_LINES",
    category: "lines",
    names: { en: "8 lines", am: "8 መስመር", ti: "8 መስመር", om: "8 lines" },
    samples: [
      { label: "8 Lines", cells: uniq(row(0), row(1), row(3), row(4), col(0), col(2), col(4), diagMain()) },
    ],
  },
  {
    key: "ONE_ROW",
    category: "lines",
    names: { en: "1 row", am: "1 የተኛ መስመር", ti: "1 ዝደቀሰ", om: "1 row" },
    samples: [{ label: "Row 1", cells: row(0) }, { label: "Middle Row", cells: row(2) }],
  },
  {
    key: "TWO_ROWS",
    category: "lines",
    names: { en: "2 rows", am: "2 የተኛ መስመር", ti: "2 ዝደቀሰ", om: "2 rows" },
    samples: [{ label: "Rows 1 & 5", cells: uniq(row(0), row(4)) }],
  },
  {
    key: "THREE_ROWS",
    category: "lines",
    names: { en: "3 rows", am: "3 የተኙ መስመር", ti: "3 ዝደቀሰ", om: "3 rows" },
    samples: [{ label: "Rows 1, 3, 5", cells: uniq(row(0), row(2), row(4)) }],
  },
  {
    key: "ONE_COLUMN",
    category: "lines",
    names: { en: "1 column", am: "1 የቆመ መስመር", ti: "1 ደው ዝበለ", om: "1 column" },
    samples: [{ label: "Column B", cells: col(0) }, { label: "Column N", cells: col(2) }],
  },
  {
    key: "TWO_COLUMNS",
    category: "lines",
    names: { en: "2 columns", am: "2 የቆመ መስመር", ti: "2 ደው ዝበለ", om: "2 columns" },
    samples: [{ label: "Columns B & O", cells: uniq(col(0), col(4)) }],
  },
  {
    key: "THREE_COLUMNS",
    category: "lines",
    names: { en: "3 columns", am: "3 የቆሙ መስመር", ti: "3 ደው ዝበለ", om: "3 columns" },
    samples: [{ label: "Columns B, N, O", cells: uniq(col(0), col(2), col(4)) }],
  },
  {
    key: "ONE_DIAGONAL",
    category: "lines",
    names: { en: "1 diagonal", am: "1 ዲያጎናል", ti: "1 ዲያጎናል", om: "1 diagonal" },
    samples: [{ label: "Main Diagonal", cells: diagMain() }, { label: "Anti-Diagonal", cells: diagAnti() }],
  },
  {
    key: "TWO_DIAGONALS",
    category: "lines",
    names: { en: "2 diagonals", am: "2 ዲያጎናል", ti: "2 ዲያጎናል", om: "2 diagonals" },
    samples: [{ label: "Cross Diagonals (X)", cells: uniq(diagMain(), diagAnti()) }],
  },
  {
    key: "ONE_LINE_TOUCH_FREE",
    category: "lines",
    names: { en: "1 line touching free", am: "1 በፍሪ መስመር", ti: "1 ፍሪ ዝነክእ መስመር", om: "1 line touching free" },
    samples: [{ label: "Middle Row", cells: row(2) }, { label: "Column N", cells: col(2) }],
  },
  {
    key: "ONE_LINE_WITHOUT_FREE",
    category: "lines",
    names: { en: "1 line without free", am: "1 ያለ ፍሪ መስመር", ti: "1 ፍሪ ዘይነክእ መስመር", om: "1 line without free" },
    samples: [{ label: "Top Row", cells: row(0) }, { label: "Column B", cells: col(0) }],
  },
  {
    key: "MIX_12",
    category: "lines",
    names: { en: "3 lines only free touches", am: "3 መስመር ፍሪ የሚነኩ", ti: "3 ፍሪ ዝነክእ መስመር", om: "3 lines only free touches" },
    samples: [{ label: "Row 3 + Col N + Diag", cells: uniq(row(2), col(2), diagMain()) }],
  },
  {
    key: "MIX_06",
    category: "lines",
    names: { en: "3 lines non touching free", am: "3 መስመር ፍሪ የማይነኩ", ti: "3 መስመር ፍሪ ዘይነክእ", om: "3 lines non touching free" },
    samples: [{ label: "Outer Frame Lines", cells: uniq(row(0), row(4), col(0)) }],
  },
  {
    key: "MIX_14",
    category: "lines",
    names: {
      en: "1 line touches free and 2 lines non touching free",
      am: "1 መስመር ፍሪ የሚነካ፣ 2 መስመር ፍሪ የማይነኩ",
      ti: "1 መስመር ፍሪ ዝነክእ 2 መስመር ፍሪ ዘይነክእ",
      om: "1 line touches free and 2 lines non touching free",
    },
    samples: [{ label: "Sample", cells: uniq(row(2), row(0), col(4)) }],
  },
  {
    key: "TWO_LINES_FREE_TWO_WITHOUT_FREE",
    category: "lines",
    names: {
      en: "2 free lines + 2 without free",
      am: "2 በፍሪ መስመር + 2 ያለ ፍሪ መስመር",
      ti: "2 ፍሪ ዝነክእ  ምስ 2 ፍሪ ዘይ ነክእ መስመርእ",
      om: "2 free lines + 2 without free",
    },
    samples: [{ label: "2 Center + 2 Outer", cells: uniq(row(2), col(2), row(0), row(4)) }],
  },
  {
    key: "FOUR_LINES_WITHOUT_FREE",
    category: "lines",
    names: { en: "4 lines without free", am: "4 መስመር ያለ ፍሪ", ti: "4 መስመር ብዘይ ፍሪ", om: "4 lines without free" },
    samples: [{ label: "4 Outer Frame Lines", cells: uniq(row(0), row(4), col(0), col(4)) }],
  },
  {
    key: "FOUR_LINES_WITHOUT_DIAGONAL",
    category: "lines",
    names: { en: "4 lines without diagonal", am: "4 መስመር ያለ ዲያጎናል", ti: "4 መስመር ብዘይ ዲያጎናል", om: "4 lines without diagonal" },
    samples: [{ label: "2 Rows + 2 Cols", cells: uniq(row(0), row(1), col(0), col(4)) }],
  },
  {
    key: "THREE_PARALLEL_LINES",
    category: "lines",
    names: { en: "3 parallel lines", am: "3 የማይገናኙ መስመር", ti: "3 መስመር ዘይራኸቡ", om: "3 parallel lines" },
    samples: [{ label: "3 Rows", cells: uniq(row(0), row(2), row(4)) }, { label: "3 Columns", cells: uniq(col(0), col(2), col(4)) }],
  },
  {
    key: "FOUR_PARALLEL_LINES",
    category: "lines",
    names: { en: "4 parallel lines", am: "4 የማይገናኙ መስመር", ti: "4 ዘይራከቡ መስመር", om: "4 parallel lines" },
    samples: [{ label: "4 Rows", cells: uniq(row(0), row(1), row(3), row(4)) }],
  },
  {
    key: "ONE_ROW_ONE_COLUMN",
    category: "lines",
    names: { en: "1 row + 1 column", am: "1 የተኛ መስመር + 1 የቆመ መስመር", ti: "1 ዝደቀሰ + 1 ደው ዝበለ", om: "1 row + 1 column" },
    samples: [{ label: "Row 1 + Col B", cells: uniq(row(0), col(0)) }],
  },
  {
    key: "TWO_ROWS_ONE_COLUMN",
    category: "lines",
    names: { en: "2 rows and 1 column", am: "2 የተኙ ከ1የቆመ መስመር", ti: "2 ዝደቀሰ ምስ 1 ደው ዝበለ", om: "2 rows and 1 column" },
    samples: [{ label: "Rows 1,5 + Col N", cells: uniq(row(0), row(4), col(2)) }],
  },
  {
    key: "MIX_13",
    category: "lines",
    names: { en: "2 columns and 2 rows", am: "2 የቆሙ ከ2 የተኙ መስመር", ti: "2 ደው ዝበለ ምስ 2 ዝደቀሰ", om: "2 columns and 2 rows" },
    samples: [{ label: "Border Grid", cells: uniq(row(0), row(4), col(0), col(4)) }],
  },
  {
    key: "THREE_ROWS_TWO_COLUMNS",
    category: "lines",
    names: { en: "3 rows and 2 columns", am: "3 የተኛ ከ2 የቆመ", ti: "3 ዝደቀሰ ምስ 2 ደው ዝበለ", om: "3 rows and 2 columns" },
    samples: [{ label: "3 Rows + 2 Cols", cells: uniq(row(0), row(2), row(4), col(0), col(4)) }],
  },
  {
    key: "MIX_09",
    category: "lines",
    names: { en: "1 column 1 row 1 diagonal", am: "1 የቆመ 1 የተኛ ከ1 ዲያጎናል መስመር", ti: "1 ደው ዝበለ 1 ዝደቀሰ 1 ዲያጎናል", om: "1 column 1 row 1 diagonal" },
    samples: [{ label: "Sample", cells: uniq(row(0), col(0), diagMain()) }],
  },
  {
    key: "THREE_ROWS_ONE_DIAGONAL",
    category: "lines",
    names: { en: "3 rows and 1 diagonal", am: "3 የተኙ ከ1 ዲያጎናል መስመር", ti: "3 ዝደቀሰ ምስ1 ዲያጎናል", om: "3 rows and 1 diagonal" },
    samples: [{ label: "Sample", cells: uniq(row(0), row(2), row(4), diagMain()) }],
  },
  {
    key: "MIX_03",
    category: "lines",
    names: { en: "3 columns 1 diagonal", am: "3 የቆሙ ከ1 ዲያጎናል መስመር", ti: "3 ደው ዝበለ ምስ1 ዲያጎናል", om: "3 columns 1 diagonal" },
    samples: [{ label: "Sample", cells: uniq(col(0), col(2), col(4), diagMain()) }],
  },
  {
    key: "TWO_DIAGONALS_ONE_ROW",
    category: "lines",
    names: { en: "2 diagonals with 1 row", am: "2 ዲያጎናል ከ1 የተኛ መስመር", ti: "2 ዲያጎናል ምስ 1 ዝደቀሰ", om: "2 diagonals with 1 row" },
    samples: [{ label: "X + Row", cells: uniq(diagMain(), diagAnti(), row(0)) }],
  },
  {
    key: "MIX_01",
    category: "lines",
    names: { en: "2 columns 2 rows 1 diagonal", am: "2 የቆመ 2 የተኛ ከ 1 ዲያጎናል", ti: "2 ደው ዝበለ 2 ዝደቀሰ 1 ዲያጎናል", om: "2 columns 2 rows 1 diagonal" },
    samples: [{ label: "Sample", cells: uniq(row(0), row(4), col(0), col(4), diagMain()) }],
  },
  {
    key: "TWO_PARALLEL_LINES_TWO_DIAGONALS",
    category: "lines",
    names: { en: "2 parallel lines and 2 diagonals", am: "2 ማይገናኙ መስመር ከ2 ዲያጎናል", ti: "2 ዘይራከቡ መስመር ምስ 2 ዲያጎናል", om: "2 parallel lines and 2 diagonals" },
    samples: [{ label: "Hourglass", cells: uniq(row(0), row(4), diagMain(), diagAnti()) }],
  },
  {
    key: "THREE_PARALLEL_LINES_ONE_DIAGONAL",
    category: "lines",
    names: { en: "3 parallel lines and 1 diagonal", am: "3 ማይገናኙ መስመር ከ1 ዲያጎናል", ti: "3 ዘይራከቡ መስመር ምስ 1 ዲያጎናል", om: "3 parallel lines and 1 diagonal" },
    samples: [{ label: "3 Rows + Diag", cells: uniq(row(0), row(2), row(4), diagMain()) }],
  },
  {
    key: "FULL_HOUSE",
    category: "houses",
    names: { en: "Full house", am: "ሙሉ ቤት", ti: "ሙሉእ ገዛ", om: "Full house" },
    samples: [{ label: "All 25 Cells", cells: Array.from({ length: 25 }, (_, i) => i) }],
  },
  {
    key: "HALF_HOUSE_10_DIRECTIONS",
    category: "houses",
    names: { en: "Half house in 10 directions", am: "ግማሽ ቤት ወደ 10 አቅጣጫ", ti: "ፍርቂ ገዛ ናብ 10 አንፈት", om: "Half house in 10 directions" },
    samples: [
      { label: "Top 3 Rows", cells: uniq(row(0), row(1), row(2)) },
      { label: "Bottom 3 Rows", cells: uniq(row(2), row(3), row(4)) },
      { label: "Left 3 Columns", cells: uniq(col(0), col(1), col(2)) },
      { label: "Right 3 Columns", cells: uniq(col(2), col(3), col(4)) },
      { label: "Top-Left Diagonal Half", cells: [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 15, 16, 20] },
    ],
  },
  {
    key: "HALF_HOUSE_4_DIRECTIONS",
    category: "houses",
    names: {
      en: "Half house only in 4 directions",
      am: "ግማሽ ቤት በዲያጎናል ብቻ የሚያልፍ ወደ 4 አቅጣጫ",
      ti: "ፍርቂ ገዛ ብዲያጎናል ዝሓልፍ ጥራሕ ናብ 4 አንፈት",
      om: "Half house only in 4 directions",
    },
    samples: [
      { label: "Top-Left Triangle", cells: [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 15, 16, 20] },
      { label: "Bottom-Right Triangle", cells: [4, 8, 9, 12, 13, 14, 16, 17, 18, 19, 20, 21, 22, 23, 24] },
    ],
  },
  {
    key: "ONE_SQUARE",
    category: "shapes",
    names: { en: "1 square", am: "1 ስኴር", ti: "1 ስኴር", om: "1 square" },
    samples: [{ label: "2x2 Square", cells: sq(0, 0) }, { label: "Center Square", cells: sq(1, 1) }],
  },
  {
    key: "TWO_SQUARES",
    category: "shapes",
    names: { en: "2 squares all separate", am: "2 ስኴር የማይገናኙ", ti: "2 ስኴር ዘይራከቡ", om: "2 squares all separate" },
    samples: [{ label: "2 Separate Squares", cells: uniq(sq(0, 0), sq(3, 3)) }],
  },
  {
    key: "MIX_11",
    category: "shapes",
    names: { en: "3 squares", am: "3 ስኴር የማይገናኙ", ti: "3 ስኴር ዘይራከቡ", om: "3 squares" },
    samples: [{ label: "3 Separate Squares", cells: uniq(sq(0, 0), sq(0, 3), sq(3, 0)) }],
  },
  {
    key: "MIX_02",
    category: "shapes",
    names: { en: "4 squares", am: "4 ስኴር የማይገናኙ", ti: "4 ስኴር ዘይራከቡ", om: "4 squares" },
    samples: [{ label: "4 Corner Squares", cells: uniq(sq(0, 0), sq(0, 3), sq(3, 0), sq(3, 3)) }],
  },
  {
    key: "ONE_RECTANGLE",
    category: "shapes",
    names: { en: "1 rectangle", am: "1 ሬክታንግል", ti: "1 ሬክታንግል", om: "1 rectangle" },
    samples: [{ label: "2x3 Rectangle", cells: rect2x3(0, 0) }],
  },
  {
    key: "THREE_RECTANGLES",
    category: "shapes",
    names: { en: "3 rectangles", am: "3 ሬክታንግል የማይገናኙ", ti: "3 ሬክታንግል ዘይራከቡ", om: "3 rectangles" },
    samples: [
      { label: "3 Separate Rectangles", cells: uniq(rect2x3(0, 0), [3, 4, 8, 9, 13, 14], rect2x3(3, 0)) },
    ],
  },
  {
    key: "BIG_H",
    category: "shapes",
    names: { en: "Big H in all directions", am: "ትልቅ H በሁሉም አቅጣጫ", ti: "ዓባይ H ናብ ኩሉ አንፈት", om: "Big H in all directions" },
    samples: [
      { label: "Upright Big H", cells: uniq(col(0), col(4), row(2)) },
      { label: "Rotated Big H", cells: uniq(row(0), row(4), col(2)) },
    ],
  },
  {
    key: "BIG_N_OR_Z",
    category: "shapes",
    names: { en: "Big N or Z", am: "ትልቅ N ወይም Z", ti: "ዓባይ N ወይ Z", om: "Big N or Z" },
    samples: [
      { label: "Big N", cells: uniq(col(0), diagMain(), col(4)) },
      { label: "Big Z", cells: uniq(row(0), diagAnti(), row(4)) },
    ],
  },
  {
    key: "BIG_M_OR_W",
    category: "shapes",
    names: { en: "Big M in 4 directions", am: "ትልቅ M በ 4 አቅጣጫ", ti: "ዓባይ M ናብ 4 አንፈት", om: "Big M in 4 directions" },
    samples: [
      { label: "Big M", cells: uniq(col(0), col(4), [6, 12, 8]) },
      { label: "Big W", cells: uniq(col(0), col(4), [16, 12, 18]) },
    ],
  },
  {
    key: "MIX_08",
    category: "combos",
    names: { en: "2 rows with 1 square", am: "2 የተኙ ከ1 ስኴር", ti: "2 ዝደቀሰ ምስ 1 ስኴር", om: "2 rows with 1 square" },
    samples: [{ label: "2 Rows + Separate Square", cells: uniq(row(0), row(4), sq(1, 3)) }],
  },
  {
    key: "TWO_ROWS_ONE_SQUARE_ALT",
    category: "combos",
    names: { en: "2 rows and 1 square all separate", am: "2 የተኙ መስመር ከ1 ስኴር ሁሉም የማይገናኙ", ti: "2 ዝደቀሰ ምስ 1 ስኴር ኩሎም ዘይራከቡ", om: "2 rows and 1 square all separate" },
    samples: [{ label: "Separate Rows + Square", cells: uniq(row(0), row(1), sq(3, 3)) }],
  },
  {
    key: "ONE_COLUMN_ONE_ROW_ONE_SQUARE",
    category: "combos",
    names: { en: "1 column 1 row and 1 square all standalone", am: "1 ስኴር ከ 1 የቆመ እና ከ1 የተኛ መስመር ራሳቸው የቻሉ", ti: "1 ደው ዝበለ 1 ዝደቀሰ ምስ 1 ስኴር ዓርሶም ዝኸአሉ", om: "1 column 1 row and 1 square all standalone" },
    samples: [{ label: "Col + Row + Square", cells: uniq(col(0), row(0), sq(3, 3)) }],
  },
  {
    key: "MIX_04",
    category: "combos",
    names: { en: "Big T in all directions with 2 squares all separate", am: "ትልቅ T በሁሉም አቅጣጫ ከ2 ስኴር ጋር፣ ሁሉም የማይገናኙ", ti: "ዓባይ T ናብ ኩሉ አንፈት ምስ 2 ስኴር ፣ኩሎም ዘይራከቡ", om: "Big T in all directions with 2 squares all separate" },
    samples: [{ label: "Big T + 2 Corner Squares", cells: uniq(bigT(), sq(3, 0), sq(3, 3)) }],
  },
  {
    key: "MIX_07",
    category: "combos",
    names: { en: "Big L in all directions with 1 diagonal", am: "ትልቅ L በሁሉም አቅጣጫ ከ1 ዲያጎናል መስመር", ti: "ዓባይ L ናብ ኩሉ አንፈት ምስ 1 ዲያጎናል", om: "Big L in all directions with 1 diagonal" },
    samples: [{ label: "Big L + Diagonal", cells: uniq(bigL(), diagMain()) }],
  },
  {
    key: "BIG_T_ONE_DIAGONAL",
    category: "combos",
    names: { en: "Big T in all directions and 1 diagonal", am: "ትልቅ T በሁሉም አቅጣጫ ከ1 ዲያጎናል መስመር", ti: "ዓባይ T ናብ ኩሉ አንፈት ምስ 1 ዲያጎናል", om: "Big T in all directions and 1 diagonal" },
    samples: [{ label: "Big T + Diagonal", cells: uniq(bigT(), diagMain()) }],
  },
  {
    key: "BIG_T_TWO_LINES",
    category: "combos",
    names: { en: "Big T in all directions with 2 lines", am: "ትልቅ T በሁሉም አቅጣጫ ከ2 መስመር", ti: "ዓባይ T ናብ ኩሉ አንፈት ምስ 2 መስመር", om: "Big T in all directions with 2 lines" },
    samples: [{ label: "Big T + 2 Lines", cells: uniq(bigT(), row(4), diagMain()) }],
  },
  {
    key: "BIG_T_ONE_DIAGONAL_ONE_SQUARE",
    category: "combos",
    names: { en: "Big T with 1 diagonal 1 square", am: "ትልቅ T ከ1 ዲያጎናል ከ1 ስኴር", ti: "ዓባይ T ምስ 1 ዲያጎናል ምስ 1 ስኴር", om: "Big T with 1 diagonal 1 square" },
    samples: [{ label: "Big T + Diag + Square", cells: uniq(bigT(), diagMain(), sq(3, 0)) }],
  },
  {
    key: "BIG_T_THREE_SQUARES",
    category: "combos",
    names: { en: "Big T with 3 squares all separate", am: "ትልቅ T ከ3 ስኴር የማይገናኙ", ti: "ዓባይ T ምስ 3 ስኴር ዘይራከቡ", om: "Big T with 3 squares all separate" },
    samples: [{ label: "Big T + 3 Squares", cells: uniq(bigT(), sq(1, 0), sq(3, 0), sq(3, 3)) }],
  },
  {
    key: "BIG_CROSS_ONE_DIAGONAL",
    category: "combos",
    names: { en: "Big cross and 1 diagonal", am: "ትልቅ መስቀል ከ1 ዲያጎናል መስመር", ti: "ዓባይ መስቀል ምስ 1 ዲያጎናል", om: "Big cross and 1 diagonal" },
    samples: [{ label: "Big Cross + Diag", cells: uniq(bigCross(), diagMain()) }],
  },
  {
    key: "BIG_CROSS_ONE_SQUARE",
    category: "combos",
    names: { en: "Big cross with 1 square all separate", am: "ትልቅ መስቀል ከ1 ስኴር የማይገናኙ", ti: "ዓባይ መስቀል ምስ 1 ስኴር ዘይራከቡ", om: "Big cross with 1 square all separate" },
    samples: [{ label: "Big Cross + Corner Square", cells: uniq(bigCross(), sq(0, 0)) }],
  },
  {
    key: "BIG_L_ONE_RECTANGLE",
    category: "combos",
    names: { en: "Big L with 1 rectangle all separate", am: "ትልቅ L ከ1 ሬክታንግል የማይገናኙ", ti: "ዓባይ L ምስ 1 ሬክታንግል ዘይራከቡ", om: "Big L with 1 rectangle all separate" },
    samples: [{ label: "Big L + Rectangle", cells: uniq(bigL(), rect2x3(0, 2)) }],
  },
  {
    key: "FOUR_ANGLES_TWO_SQUARES",
    category: "combos",
    names: { en: "4 angles with 2 squares all separate", am: "4 ነጥቦች (ማዕዘኖች) ከ2 ስኴር ሁሉም የማይገናኙ", ti: "4 ነጠብጣብ (አንግል) ምስ 2 ስኴር ፣ ኩሎም ዘይራከቡ", om: "4 angles with 2 squares all separate" },
    samples: [{ label: "4 Corners + 2 Center Squares", cells: uniq(corners4(), sq(1, 1), sq(3, 1)) }],
  },
  {
    key: "FOUR_ANGLES_TWO_RECTANGLES",
    category: "combos",
    names: { en: "4 angles with 2 rectangles all separate", am: "4 ነጥቦች (ማዕዘኖች) ከ2 ሬክታንግል የማይገናኙ", ti: "4 ነጠብጣብ (አንግል) ምስ 2 ሬክታንግል ዘይራከቡ", om: "4 angles with 2 rectangles all separate" },
    samples: [{ label: "4 Corners + 2 Rectangles", cells: uniq(corners4(), [1, 2, 3, 6, 7, 8], [16, 17, 18, 21, 22, 23]) }],
  },
  {
    key: "THREE_SQUARES_TWO_ANGLES",
    category: "combos",
    names: { en: "3 squares + 2 angles all separate", am: "3 ስኴር + 2 ማዕዘን የማይገናኙ", ti: "3 ስኴር + 2 ኩርናዕ ዘይራከቡ", om: "3 squares + 2 angles all separate" },
    samples: [{ label: "3 Squares + 2 Corners", cells: uniq(sq(0, 0), sq(0, 3), sq(3, 1), [20, 24]) }],
  },
  {
    key: "ONE_LINE_TWO_TRIANGLES",
    category: "combos",
    names: { en: "1 line and 2 triangles all separate", am: "1 መስመር ከ2 ትሪያንግል ሁሉም የማይገናኙ", ti: "1 መስመር ምስ 2 ትሪያንግል ኩሎም ዘይራከቡ", om: "1 line and 2 triangles all separate" },
    samples: [{ label: "Sample", cells: uniq(row(0), tri6(2, 0), [14, 18, 19, 22, 23, 24]) }],
  },
  {
    key: "SMALL_T_TWO_SQUARES",
    category: "combos",
    names: { en: "Small T with 2 squares all separate", am: "ትንሽ T ከ2 ስኴር ሁሉም የማይገናኙ", ti: "ንእሽቶ T ምስ 2 ስኴር ኩሎም ዘይራከቡ", om: "Small T with 2 squares all separate" },
    samples: [{ label: "Small T + 2 Squares", cells: uniq(smallT(0, 1), sq(3, 0), sq(3, 3)) }],
  },
  {
    key: "THREE_SMALL_T",
    category: "combos",
    names: { en: "3 small T all separate", am: "3 ትንሽ T የማይገናኙ", ti: "3 ንእሽቶ T ዘይራከቡ", om: "3 small T all separate" },
    samples: [{ label: "3 Small Ts", cells: uniq([0, 1, 2, 6, 11], [4, 7, 8, 9, 14], [13, 18, 22, 23, 24]) }],
  },
  {
    key: "ONE_LINE_TRIANGLE_4X4",
    category: "combos",
    names: { en: "1 line and triangle 4x4 all separate", am: "1 መስመር ከ ትሪያንግል 4x4 የማይገናኙ", ti: "1 መስመር ምስ ትሪያንግል 4x4 ዘይራከቡ", om: "1 line and triangle 4x4 all separate" },
    samples: [{ label: "Row/Col + 4x4 Triangle", cells: uniq(tri4x4(), col(4)) }],
  },
  {
    key: "TWO_ANGLES_THREE_LINES",
    category: "combos",
    names: { en: "2 angles with 3 lines", am: "2 ነጥቦች (ማዕዘኖች) ከ3 መስመር", ti: "2 ነጠብጣብ (አንግል) ምስ 3 መስመር", om: "2 angles with 3 lines" },
    samples: [{ label: "3 Lines + 2 Corners", cells: uniq(row(1), row(2), row(3), [0, 24]) }],
  },
  {
    key: "ONE_ANGLE_ROW_COLUMN_DIAGONAL",
    category: "combos",
    names: {
      en: "1 angle with 1 row 1 column 1 diagonal",
      am: "ከ 1 ነጥብ (ማዕዘን) የሚጀምሩት 1 የተኛ 1 የቆመ 1 ዲያጎናል",
      ti: "ካብ 1 ነጠብጣብ (አንግል) ዝጁምሩ 1 ዝደቀሰ 1 ደው ዝበለ 1 ዲያጎናል",
      om: "from 1 angle starts 1 row 1 column 1 diagonal",
    },
    samples: [
      { label: "From B1", cells: uniq(row(0), col(0), diagMain()) },
      { label: "From O1", cells: uniq(row(0), col(4), diagAnti()) },
    ],
  },
  {
    key: "TWO_LINES_TWO_SQUARES",
    category: "combos",
    names: { en: "2 lines with 2 squares", am: "2 መስመር ከ2 ስኴር", ti: "2 መስመር ምስ 2 ስኴር", om: "2 lines with 2 squares" },
    samples: [{ label: "2 Lines + 2 Squares", cells: uniq(row(0), row(1), sq(3, 0), sq(3, 3)) }],
  },
  {
    key: "ONE_LINE_THREE_SQUARES",
    category: "combos",
    names: { en: "1 line and 3 squares all separate", am: "1 መስመር ከ3 ስኴር የማይገናኙ", ti: "1 መስመር ምስ 3 ስኴር ዘይራከቡ", om: "1 line and 3 squares all separate" },
    samples: [{ label: "Row 1 + 3 Squares", cells: uniq(row(0), sq(1, 0), sq(3, 0), sq(3, 3)) }],
  },
  {
    key: "SMALL_CROSS_TRIANGLE_SQUARE",
    category: "combos",
    names: {
      en: "Small cross + triangle + square all separate",
      am: "ትንሽ መስቀል + ትሪያንግል + ስኴር የማይገናኙ",
      ti: "ንእሽቶ መስቀል + ትሪያንግል + ስኴር ዘይራከቡ",
      om: "Small cross + triangle + square all separate",
    },
    samples: [{ label: "Small Cross + Triangle + Square", cells: uniq(smallCross(1, 1), sq(3, 0), [14, 18, 19, 22, 23, 24]) }],
  },
];

export function normalizeRuleKey(rawKey?: string | null): string {
  if (!rawKey) return "ONE_LINE";
  const upper = rawKey.trim().toUpperCase();
  if (GAME_RULE_CATALOG.some((entry) => entry.key === upper)) return upper;

  // Strip suffix like FOUR_ANGLES_TWO_SQUARES-S3
  const dashIdx = upper.lastIndexOf("-");
  if (dashIdx > 0) {
    const base = upper.slice(0, dashIdx);
    if (GAME_RULE_CATALOG.some((entry) => entry.key === base)) return base;
  }

  // Legacy aliases -> canonical keys
  const legacyMap: Record<string, string> = {
    ANY_LINE: "ONE_LINE",
    LINE: "ONE_LINE",
    ROWS: "ONE_ROW",
    ANY_ROW: "ONE_ROW",
    COLUMNS: "ONE_COLUMN",
    ANY_COLUMN: "ONE_COLUMN",
    DIAGONAL: "ONE_DIAGONAL",
    ANY_DIAGONAL: "ONE_DIAGONAL",
    HALF_HOUSE: "HALF_HOUSE_10_DIRECTIONS",
    LINE_TOUCHES_FREE: "ONE_LINE_TOUCH_FREE",
    LINES_WITHOUT_FREE: "ONE_LINE_WITHOUT_FREE",
    TWO_ROWS_ONE_SQUARE: "MIX_08",
    TWO_COLUMNS_TWO_ROWS_ONE_DIAGONAL: "MIX_01",
    FOUR_SQUARES: "MIX_02",
    THREE_COLUMNS_ONE_DIAGONAL: "MIX_03",
    BIG_T_TWO_SQUARES: "MIX_04",
    FIVE_LINES: "MIX_05",
    THREE_LINES_WITHOUT_FREE: "MIX_06",
    BIG_L_ONE_DIAGONAL: "MIX_07",
    COLUMNS_ROWS_DIAGONAL: "MIX_09",
    SEVEN_LINES: "MIX_10",
    THREE_SQUARES: "MIX_11",
    THREE_LINES_TOUCH_FREE: "MIX_12",
    TWO_COLUMNS_TWO_ROWS: "MIX_13",
    ONE_LINE_WITH_FREE_TWO_LINES_WITHOUT_FREE: "MIX_14",
  };
  return legacyMap[upper] || upper;
}

export function getLocalizedRuleName(
  ruleKey?: string | null,
  locale: string = "en",
  fallbackName?: string | null,
): string {
  const key = normalizeRuleKey(ruleKey);
  const found = GAME_RULE_CATALOG.find((entry) => entry.key === key);
  if (found) {
    const loc = (locale as RuleLocale) in found.names ? (locale as RuleLocale) : "en";
    return found.names[loc] || found.names.en;
  }
  return fallbackName || key.replaceAll("_", " ");
}

export function getRulePreviewSamples(
  ruleKey?: string | null,
  locale: string = "en",
): RulePreviewSample[] {
  const key = normalizeRuleKey(ruleKey);
  const base =
    GAME_RULE_CATALOG.find((entry) => entry.key === key)?.samples ?? [
      { label: "Any Line", cells: row(0) },
    ];
  return base.map((sample) => ({
    ...sample,
    label: pickRuleLocaleText(SAMPLE_LABEL_TRANSLATIONS[sample.label], locale, sample.label),
  }));
}

export function getLocalizedRuleSamples(
  ruleKey?: string | null,
  locale: string = "en",
): RulePreviewSample[] {
  return getRulePreviewSamples(ruleKey, locale);
}

export function getLocalizedRuleDescription(
  ruleKey?: string | null,
  locale: string = "en",
  fallbackDescription?: string | null,
): string | null {
  const key = normalizeRuleKey(ruleKey);
  const entry = RULE_DESCRIPTION_TRANSLATIONS[key];
  if (entry) {
    return pickRuleLocaleText(entry, locale, fallbackDescription);
  }
  return fallbackDescription?.trim() ? fallbackDescription : null;
}

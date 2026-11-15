import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const sourceRoot = path.resolve(process.cwd(), "src");
const tokenFile = path.resolve(sourceRoot, "app", "globals.css");
const supportedExtensions = new Set([".css", ".js", ".jsx", ".mdx", ".ts", ".tsx"]);

const paletteNames = [
  "slate",
  "gray",
  "zinc",
  "neutral",
  "stone",
  "red",
  "orange",
  "amber",
  "yellow",
  "lime",
  "green",
  "emerald",
  "teal",
  "cyan",
  "sky",
  "blue",
  "indigo",
  "violet",
  "purple",
  "fuchsia",
  "pink",
  "rose",
].join("|");

const rules = [
  {
    name: "raw Tailwind palette utility",
    pattern: new RegExp(
      `\\b(?:bg|text|border|outline|ring|shadow|fill|stroke|decoration|from|via|to)-(?:black|white|(?:${paletteNames})-\\d{2,3})(?:/\\d{1,3})?\\b`,
      "g",
    ),
  },
  {
    name: "raw color literal",
    pattern:
      /#[0-9a-f]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|oklch|oklab|color)\s*\(/gi,
  },
  {
    name: "inline color style",
    pattern:
      /\b(?:backgroundColor|borderColor|color|fill|outlineColor|stroke)\s*:/g,
  },
  {
    name: "unapproved font utility",
    pattern: /\bfont-serif\b|\bfont-\[[^\]]+\]/g,
  },
  {
    name: "unapproved border radius (use xs, sm, or full)",
    pattern: /\brounded-(?:md|lg|xl|2xl|3xl|4xl)\b/g,
  },
];

async function collectFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const entryPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      files.push(...(await collectFiles(entryPath)));
      continue;
    }

    if (supportedExtensions.has(path.extname(entry.name))) {
      files.push(entryPath);
    }
  }

  return files;
}

const files = await collectFiles(sourceRoot);
const violations = [];

for (const file of files) {
  if (file === tokenFile) {
    continue;
  }

  const content = await readFile(file, "utf8");
  const lines = content.split(/\r?\n/);

  lines.forEach((line, lineIndex) => {
    for (const rule of rules) {
      for (const match of line.matchAll(rule.pattern)) {
        violations.push({
          column: (match.index ?? 0) + 1,
          file: path.relative(process.cwd(), file),
          line: lineIndex + 1,
          match: match[0],
          rule: rule.name,
        });
      }
    }
  });
}

if (violations.length > 0) {
  console.error("Design system check failed. Use approved semantic tokens and fonts:\n");

  for (const violation of violations) {
    console.error(
      `${violation.file}:${violation.line}:${violation.column} ` +
        `[${violation.rule}] ${violation.match}`,
    );
  }

  console.error("\nSee docs/design-system.md for the approved system.");
  process.exitCode = 1;
} else {
  console.log("Design system check passed.");
}

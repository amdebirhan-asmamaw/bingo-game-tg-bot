import { describe, it } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import enMessages from "../messages/en.json";
import { evaluateCartelaRule } from "../features/games/cartela-pattern-evaluator";
import { CartelaPatternOverlaySvg } from "../features/games/patterns/components/cartela-pattern-overlay-svg";
import { CartelaCard, resolveCellClass } from "../features/cartelas/components/cartela-card";
import { BingoBall } from "../features/games/components/ui/bingo-ball";
import { THEME_BOOTSTRAP_SCRIPT } from "../providers/theme-script";
import { DEFAULT_THEME_MODE } from "../providers/theme-provider";
import { resolveConnectionStatus } from "../lib/socket/socket-provider";
import { ConnectionStatusBadge } from "../components/shared/header";

const IntlProvider = NextIntlClientProvider as React.ComponentType<{
  locale: string;
  messages: typeof enMessages;
  timeZone?: string;
  children?: React.ReactNode;
}>;

const SAMPLE_MATRIX = [
  [1, 2, 3, 4, 5],
  [16, 17, 18, 19, 20],
  [31, 32, 0, 34, 35],
  [46, 47, 48, 49, 50],
  [61, 62, 63, 64, 65],
];

describe("Partial pattern progress (mobile parity)", () => {
  it("tracks completed sub-patterns in TWO_LINES when 1 line is marked", () => {
    const res = evaluateCartelaRule("c1", new Set([0, 1, 2, 3, 4]), "TWO_LINES");
    assert.equal(res.hasLocalPatternComplete, false);
    assert.deepEqual(res.completedPatternCells, []);
    assert.deepEqual(res.partialPatternCells, [0, 1, 2, 3, 4]);
    assert.deepEqual(res.progressOverlay.lines, [[0, 1, 2, 3, 4]]);
  });

  it("tracks completed 2x2 square in TWO_SQUARES before the second square finishes", () => {
    const res = evaluateCartelaRule("c2", new Set([0, 1, 5, 6]), "TWO_SQUARES");
    assert.equal(res.hasLocalPatternComplete, false);
    assert.deepEqual(res.completedPatternCells, []);
    assert.deepEqual(res.partialPatternCells, [0, 1, 5, 6]);
    assert.deepEqual(res.progressOverlay.squares, [{ minRow: 0, maxRow: 1, minCol: 0, maxCol: 1 }]);
  });

  it("tracks mixed partial progress in MIX_08 (2 rows + 1 square)", () => {
    // 1 square [0,1,5,6] + 1 non-overlapping row [10,11,12,13,14]
    const res = evaluateCartelaRule("c3", new Set([0, 1, 5, 6, 10, 11, 12, 13, 14]), "MIX_08");
    assert.equal(res.hasLocalPatternComplete, false);
    assert.deepEqual(res.progressOverlay.lines, [[10, 11, 12, 13, 14]]);
    assert.deepEqual(res.progressOverlay.squares, [{ minRow: 0, maxRow: 1, minCol: 0, maxCol: 1 }]);
    assert.ok(res.partialPatternCells.includes(0));
    assert.ok(res.partialPatternCells.includes(14));
  });
});

describe("CartelaCard distinct pattern vs active cell & overlay, and active BingoBall", () => {
  it("gives completed pattern cells a distinct color from active/last called cell", () => {
    const patternCls = resolveCellClass("pattern");
    const lastCls = resolveCellClass("last");
    assert.notEqual(patternCls, lastCls);
  });

  it("renders SVG pattern overlay and z-20 cell text inside CartelaCard", () => {
    const html = renderToStaticMarkup(
      React.createElement(
        IntlProvider,
        { locale: "en", messages: enMessages, timeZone: "Africa/Addis_Ababa" },
        React.createElement(CartelaCard, {
          cartelaNumber: 7,
          matrix: SAMPLE_MATRIX,
          markedIndices: new Set([0, 1, 2, 3, 4, 12]),
          patternCells: new Set([0, 1, 2, 3, 4]),
          overlay: React.createElement(CartelaPatternOverlaySvg, {
            overlay: {
              lines: [[0, 1, 2, 3, 4]],
              squares: [],
              shapePolylines: [],
              cornerHighlightCells: [],
            },
          }),
        }),
      ),
    );
    assert.match(html, /<svg[^>]*viewBox="0 0 100 100"/);
    assert.match(html, /class="[^"]*\bz-20\b[^"]*"/);
  });

  it("uses distinct active gold styling on latest BingoBall vs column color on older balls", () => {
    const latestHtml = renderToStaticMarkup(
      React.createElement(BingoBall, { number: 12, letter: "B", highlight: true }),
    );
    const oldHtml = renderToStaticMarkup(
      React.createElement(BingoBall, { number: 12, letter: "B", highlight: false }),
    );
    assert.match(latestHtml, /#F5C542/i);
    assert.match(latestHtml, /#2E1065/i);
    assert.doesNotMatch(oldHtml, /#F5C542/i);
  });
});

describe("Header connection status (no wallet amount)", () => {
  it("resolves online, reconnecting, and offline states cleanly", () => {
    assert.equal(resolveConnectionStatus({ browserOnline: false, socketConnected: false }), "offline");
    assert.equal(resolveConnectionStatus({ browserOnline: false, socketConnected: true }), "offline");
    assert.equal(resolveConnectionStatus({ browserOnline: true, socketConnected: false }), "reconnecting");
    assert.equal(resolveConnectionStatus({ browserOnline: true, socketConnected: true }), "online");
  });

  it("renders ConnectionStatusBadge labels for online, reconnecting, and offline and removes wallet from Header", () => {
    const renderBadge = (status: "online" | "reconnecting" | "offline") =>
      renderToStaticMarkup(
        React.createElement(
          IntlProvider,
          { locale: "en", messages: enMessages, timeZone: "Africa/Addis_Ababa" },
          React.createElement(ConnectionStatusBadge, { status }),
        ),
      );

    assert.match(renderBadge("online"), /data-testid="header-connection-status"/);
    assert.match(renderBadge("online"), /Online/);
    assert.match(renderBadge("reconnecting"), /Reconnecting/);
    assert.match(renderBadge("offline"), /Offline/);

    const headerSrc = fs.readFileSync(
      path.join(process.cwd(), "src/components/shared/header.tsx"),
      "utf8",
    );
    assert.match(headerSrc, /<ConnectionStatusBadge\s+status=\{connectionStatus\}/);
    assert.doesNotMatch(headerSrc, /useWalletQuery|liveBalance|href="\/wallet"/);
  });
});

describe("Default light theme", () => {
  function runBootstrap(opts: { saved?: string | null; tgScheme?: string; prefersDark?: boolean }) {
    const classes = new Set<string>();
    const documentElement = {
      classList: {
        add: (c: string) => classes.add(c),
        remove: (c: string) => classes.delete(c),
      },
      style: { colorScheme: "" },
    };
    const sandbox = {
      localStorage: {
        getItem: () => opts.saved ?? null,
      },
      window: {
        Telegram: opts.tgScheme ? { WebApp: { colorScheme: opts.tgScheme } } : undefined,
        matchMedia: (q: string) => ({
          matches: q.includes("dark") ? Boolean(opts.prefersDark) : !opts.prefersDark,
        }),
      },
      document: { documentElement },
    };
    vm.runInNewContext(THEME_BOOTSTRAP_SCRIPT, sandbox);
    return { classes: [...classes], colorScheme: documentElement.style.colorScheme };
  }

  it("defaults ThemeProvider to light mode", () => {
    assert.equal(DEFAULT_THEME_MODE, "light");
  });

  it("defaults bootstrap script to light even when Telegram/OS prefers dark", () => {
    const res = runBootstrap({ saved: null, tgScheme: "dark", prefersDark: true });
    assert.deepEqual(res.classes, ["light"]);
    assert.equal(res.colorScheme, "light");
  });

  it("respects explicit saved dark or system preference", () => {
    assert.deepEqual(runBootstrap({ saved: "dark" }).classes, ["dark"]);
    assert.deepEqual(runBootstrap({ saved: "system", tgScheme: "dark" }).classes, ["dark"]);
  });
});

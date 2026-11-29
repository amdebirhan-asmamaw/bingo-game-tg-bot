import { describe, it } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import enMessages from "../messages/en.json";
import {
  CalledBallStrip,
  splitCalledBallsForStrip,
} from "../features/games/components/called-ball-strip";
import type { CalledBall } from "../features/games/live-state-engine";
import { letterForBall } from "../lib/theme/bingo-colors";

function makeBalls(count: number): CalledBall[] {
  return Array.from({ length: count }, (_, idx) => {
    const order = idx + 1;
    const number = order;
    return {
      order,
      number,
      letter: letterForBall(number),
    };
  });
}

const IntlProvider = NextIntlClientProvider as React.ComponentType<{
  locale: string;
  messages: typeof enMessages;
  children?: React.ReactNode;
}>;

function renderStrip(props: React.ComponentProps<typeof CalledBallStrip>): string {
  const child = React.createElement(CalledBallStrip, props);
  return renderToStaticMarkup(
    React.createElement(IntlProvider, { locale: "en", messages: enMessages }, child),
  );
}

describe("CalledBallStrip (mobile content parity)", () => {
  it("keeps every called ball from newest all the way back to ball #1 without truncating", () => {
    const balls = makeBalls(25);
    const { latest, recent } = splitCalledBallsForStrip(balls);

    assert.equal(latest?.order, 25);
    assert.equal(recent.length, 24);
    assert.equal(recent[0].order, 24);
    assert.equal(recent[recent.length - 1].order, 1);

    const empty = splitCalledBallsForStrip([]);
    assert.equal(empty.latest, null);
    assert.deepEqual(empty.recent, []);
  });

  it("renders all 25 balls in a horizontally scrollable container", () => {
    const balls = makeBalls(25);
    const calledNumbersSet = new Set(balls.map((b) => b.number));

    const html = renderStrip({
      balls,
      calledNumbersSet,
      onResync: () => {},
    });

    // Every single ball number from 1..25 must be present in the strip (not capped at 8).
    for (let n = 1; n <= 25; n += 1) {
      assert.match(html, new RegExp(`>${n}<`));
    }

    assert.match(html, /data-testid="called-balls-scroll"[^>]*overflow-x-auto/);
    assert.doesNotMatch(html, /data-testid="called-balls-scroll"[^>]*overflow-hidden/);
    assert.match(html, /aria-label="Sync round"/);
  });

  it("swaps ball tray for inline 5x15 caller board when lockExpanded is true and supports replayMode", () => {
    const balls = makeBalls(10);
    const calledNumbersSet = new Set(balls.map((b) => b.number));

    const html = renderStrip({
      balls,
      calledNumbersSet,
      replayMode: true,
      lockExpanded: true,
      sticky: false,
      onResync: () => {},
    });

    assert.match(html, /data-testid="inline-caller-board"/);
    assert.doesNotMatch(html, /data-testid="called-balls-scroll"/);
    assert.doesNotMatch(html, /aria-label="Sync round"/);
  });
});

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { buildCallerBoardRows, InlineCallerBoard } from "../features/games/components/inline-caller-board";

describe("InlineCallerBoard (mobile 5x15 inline strip parity)", () => {
  it("builds 5 B-I-N-G-O rows of 15 numbers each covering 1..75", () => {
    const rows = buildCallerBoardRows();
    assert.equal(rows.length, 5);
    assert.deepEqual(
      rows.map((r) => r.letter),
      ["B", "I", "N", "G", "O"],
    );
    assert.equal(rows[0].numbers[0], 1);
    assert.equal(rows[0].numbers[14], 15);
    assert.equal(rows[4].numbers[0], 61);
    assert.equal(rows[4].numbers[14], 75);
  });

  it("renders inline without any modal dialog role and marks called + latest numbers", () => {
    const html = renderToStaticMarkup(
      React.createElement(InlineCallerBoard, {
        calledNumbersSet: new Set([4, 12, 45, 75]),
        lastCalledNumber: 45,
      }),
    );

    assert.match(html, /data-testid="inline-caller-board"/);
    assert.doesNotMatch(html, /role="dialog"/);
    assert.match(html, />45</);
    assert.match(html, />75</);
  });
});

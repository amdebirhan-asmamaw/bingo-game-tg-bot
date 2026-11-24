import { describe, it } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BigGamePremiumCard } from "../features/games/components/big-game/big-game-premium-card";

describe("Big Game Components (Mobile Parity)", () => {
  it("renders BigGamePremiumCard with theme gradient and gold border classes", () => {
    const html = renderToStaticMarkup(
      React.createElement(
        BigGamePremiumCard,
        null,
        React.createElement("span", null, "Jackpot Content"),
      ),
    );
    assert.match(html, /border-amber-500/);
    assert.match(html, /from-\[#F3E8FF\]/);
    assert.match(html, /Jackpot Content/);
  });
});

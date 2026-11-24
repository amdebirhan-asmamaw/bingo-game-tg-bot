import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolveChipVisual, type ChipLabels } from "../features/cartelas/components/cartela-picker-grid";

const LABELS: ChipLabels = {
  yours: "Yours",
  taken: "Taken",
  reserved: "Res",
};

describe("CartelaNumberChip mobile-parity states", () => {
  it("labels owned, taken, and reserved-by-other chips explicitly without needing a legend", () => {
    const mine = resolveChipVisual({ id: "c1", cartelaNumber: 12, state: "mine" }, false, false, false, LABELS);
    assert.equal(mine.primaryText, "Yours");
    assert.equal(mine.isTextStatus, true);
    assert.equal(mine.interactive, true);

    const taken = resolveChipVisual({ id: "c2", cartelaNumber: 13, state: "taken" }, false, false, false, LABELS);
    assert.equal(taken.primaryText, "Taken");
    assert.equal(taken.interactive, false);

    const held = resolveChipVisual({ id: "c3", cartelaNumber: 14, state: "held" }, false, false, false, LABELS);
    assert.equal(held.primaryText, "Res");
    assert.equal(held.interactive, false);
  });

  it("shows check badge when selected in Select mode and hold timer badge when heldByMe", () => {
    const selected = resolveChipVisual({ id: "c4", cartelaNumber: 25, state: "available" }, true, true, false, LABELS);
    assert.equal(selected.primaryText, "25");
    assert.equal(selected.showCheckBadge, true);

    const heldByMe = resolveChipVisual(
      { id: "c5", cartelaNumber: 33, state: "heldByMe", expiresAt: "2026-11-24T12:00:00.000Z" },
      false,
      false,
      false,
      LABELS,
    );
    assert.equal(heldByMe.primaryText, "33");
    assert.equal(heldByMe.showHoldTimer, true);
    assert.equal(heldByMe.interactive, true);
  });
});

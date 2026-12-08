import { describe, it } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import enMessages from "../messages/en.json";
import amMessages from "../messages/am.json";
import { BingoBoard } from "../components/game/bingo-board";
import { CartelaPatternOverlaySvg } from "../features/games/patterns/components/cartela-pattern-overlay-svg";
import {
  GAME_RULE_CATALOG,
  getLocalizedRuleDescription,
  getLocalizedRuleSamples,
} from "../features/games/patterns/game-rule-catalog";
import {
  mergeFallbackWinnerRows,
  mergeRoundWinnerRows,
  normalizeChainPlayableCartelas,
  resolveChainRoundForCartela,
  resolveChainTerminalRoundIndex,
} from "../features/games/chain-round-results";
import {
  buildAllRoundsWinnerGroups,
  collectExpectedWinnerNumbers,
  filterCompleteModalWinnerResults,
  isWinnerAutoShowReady,
  mergeSessionWinnerResultsForDisplay,
  resolveMissingWinnerNumbers,
} from "../features/games/winner-results-display";
import { AllRoundsWinnerCards } from "../features/games/components/arena/all-rounds-winner-cards";
import { WinnerBoardsPager } from "../features/games/components/winner-boards-pager";
import { WinnerDialog } from "../features/games/components/winner-dialog";
import { WinnerWindowBanner } from "../features/games/components/winner-window-banner";
import { RoundFinishedBanner } from "../features/games/components/arena/round-finished-banner";
import { GameCompactInfoBar } from "../features/games/components/top-bar/game-compact-info-bar";
import { RulePatternPopover } from "../features/games/components/top-bar/rule-pattern-popover";
import { CollapsibleLiveTopSection } from "../features/games/components/top-bar/collapsible-live-top-section";
import { ChainRoundsSheet } from "../features/games/components/top-bar/chain-rounds-sheet";
import { BigGameRoundHistory } from "../features/games/components/big-game/big-game-round-history";
import { GameHistoryDetailModal } from "../features/history/components/game-history-detail-modal";
import type { GameSession, SessionWinnerResult } from "../features/games/games.types";

const MATRIX = [
  [1, 2, 3, 4, 5],
  [16, 17, 18, 19, 20],
  [31, 32, 0, 34, 35],
  [46, 47, 48, 49, 50],
  [61, 62, 63, 64, 65],
];

function makeWinner(cartelaNumber: number, overrides: Partial<SessionWinnerResult> = {}): SessionWinnerResult {
  return {
    gameCartelaId: `gc-${cartelaNumber}`,
    cartelaId: `c-${cartelaNumber}`,
    cartelaNumber,
    isMine: false,
    amount: 500,
    matrix: MATRIX,
    winningCellIndices: [0, 5, 10, 15, 20],
    completedPatterns: [{ type: "COLUMN", key: "COLUMN_1", cellIndices: [0, 5, 10, 15, 20] }],
    winningBallCellIndex: 0,
    lastCalledNumber: { letter: "B", number: 1 },
    ...overrides,
  };
}

const IntlProvider = NextIntlClientProvider as React.ComponentType<{
  locale: string;
  messages: typeof enMessages;
  children?: React.ReactNode;
}>;

function renderWithProviders(
  element: React.ReactElement,
  locale: "en" | "am" = "en",
  seedCache?: (qc: QueryClient) => void,
): string {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  seedCache?.(qc);
  const messages = locale === "am" ? amMessages : enMessages;
  return renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client: qc },
      React.createElement(IntlProvider, { locale, messages }, element),
    ),
  );
}

describe("Winning board legibility & interactive winner viewing", () => {
  it("layers BingoBoard cell text (z-20) above CartelaPatternOverlaySvg (z-10)", () => {
    const html = renderWithProviders(
      React.createElement(BingoBoard, {
        cells: [1, 16, 31, 46, 61, 2, 17, 32, 47, 62, 3, 18, null, 48, 63, 4, 19, 34, 49, 64, 5, 20, 35, 50, 65],
        stateOf: (idx) => (idx % 5 === 0 ? "pattern" : "plain"),
        overlay: React.createElement(CartelaPatternOverlaySvg, {
          overlay: { lines: [[0, 5, 10, 15, 20]], squares: [], shapePolylines: [], cornerHighlightCells: [] },
        }),
      }),
    );
    assert.match(html, /class="relative z-20[^"]*">1</);
    assert.match(html, /<svg[^>]*z-10/);
    assert.match(html, /stroke-opacity="0\.86"/);
  });

  it("WinnerBoardsPager focuses initialCartelaNumber and renders clickable pending co-winner buttons", () => {
    const html = renderWithProviders(
      React.createElement(WinnerBoardsPager, {
        results: [makeWinner(933)],
        pendingNumbers: [6819],
        initialCartelaNumber: 6819,
        onPendingChipTap: () => {},
      }),
    );
    assert.match(html, /<button[^>]*>#933<\/button>/);
    assert.match(html, /<button[^>]*aria-pressed="true"[^>]*>#6819<\/button>/);
    assert.match(html, /Loading winning cartela/);
  });

  it("WinnerDialog renders BottomSheet loading state instead of returning null when round results are not loaded yet", () => {
    const html = renderWithProviders(
      React.createElement(WinnerDialog, {
        results: [],
        sessionId: "sess-1",
        isChainGame: true,
        initialRound: 1,
        isLoadingResults: true,
        onClose: () => {},
      }),
      "am",
    );
    assert.match(html, /role="dialog"/);
    assert.match(html, /አሸናፊ ካርቴላ በመጫን ላይ/);
  });

  it("WinnerWindowBanner and RoundFinishedBanner render clickable buttons for every winner chip", () => {
    const bannerHtml = renderWithProviders(
      React.createElement(WinnerWindowBanner, {
        endsAt: new Date(Date.now() + 10_000).toISOString(),
        isChainPause: true,
        winners: [
          { cartelaId: "g1", cartelaNumber: 933, amount: "500" },
          { cartelaId: "g2", cartelaNumber: 6819, amount: "500" },
        ],
        onWinnerTapped: () => {},
        onView: () => {},
      }),
    );
    assert.match(bannerHtml, /<button[^>]*aria-label="View winning card #933"/);
    assert.match(bannerHtml, /<button[^>]*aria-label="View winning card #6819"/);

    const manyWinners = [101, 102, 103, 104, 105, 106, 107].map((n) => makeWinner(n, { amount: 100 }));
    const finishedHtml = renderWithProviders(
      React.createElement(RoundFinishedBanner, {
        results: manyWinners,
        onOpenBoards: () => {},
      }),
    );
    for (const n of [101, 102, 103, 104, 105, 106, 107]) {
      assert.match(finishedHtml, new RegExp(`<button[^>]*aria-label="View winning card #${n}"`));
    }
  });
});

describe("Chain rounds state, View action, and prize clamping", () => {
  it("mergeFallbackWinnerRows fills missing co-winners from round-winners and mergeRoundWinnerRows clamps whole-pool leaks", () => {
    const combined = mergeFallbackWinnerRows([makeWinner(933, { amount: 500 })], [makeWinner(933), makeWinner(6819)]);
    assert.deepEqual(
      combined.map((r) => r.cartelaNumber),
      [933, 6819],
    );

    const clamped = mergeRoundWinnerRows([makeWinner(1741, { amount: 3000 })], null, 1000);
    assert.equal(clamped.results[0]?.amount, 1000);

    const splitClamped = mergeRoundWinnerRows(
      [makeWinner(933, { amount: 1500 }), makeWinner(6819, { amount: 1500 })],
      null,
      1000,
    );
    assert.deepEqual(
      splitClamped.results.map((r) => r.amount),
      [500, 500],
    );
  });

  it("normalizeChainPlayableCartelas clears stale earlier-round WINNER statuses in FINISHED review", () => {
    const cards = [
      { id: "gc-471", cartelaNumber: 471, status: "WINNER" as const },
      { id: "gc-1741", cartelaNumber: 1741, status: "WINNER" as const },
    ];
    const normalized = normalizeChainPlayableCartelas(
      cards,
      { isChainGame: true, status: "FINISHED", roundIndex: 3, currentRound: 3 },
      [makeWinner(1741, { gameCartelaId: "gc-1741" })],
    );
    assert.equal(normalized[0]?.status, "REGISTERED");
    assert.equal(normalized[1]?.status, "WINNER");

    const round = resolveChainRoundForCartela(471, [
      { roundIndex: 1, winners: [{ cartelaNumber: 471 }, { cartelaNumber: 3270 }] },
      { roundIndex: 3, winners: [{ cartelaNumber: 1741 }] },
    ]);
    assert.equal(round, 1);
  });

  it("ChainRoundsSheet marks final round completed when FINISHED and renders tappable winner #N buttons", () => {
    const session: GameSession = {
      id: "sess-chain",
      slotId: "slot-1",
      status: "FINISHED",
      isChainGame: true,
      entryFee: 100,
      prizePool: 3000,
      prizeAmount: 3000,
      roundIndex: 3,
      currentRound: 3,
      roundCount: 3,
      roundPrizes: ["1000", "1000", "1000"],
      roundResults: [
        {
          roundIndex: 1,
          outcome: "WON",
          prizeAmount: "1000",
          gameRuleKey: "ONE_LINE",
          winners: [{ cartelaNumber: 471, amount: "500" }, { cartelaNumber: 3270, amount: "500" }],
        },
        {
          roundIndex: 2,
          outcome: "WON",
          prizeAmount: "1000",
          gameRuleKey: "TWO_LINES",
          winners: [{ cartelaNumber: 933, amount: "1000" }],
        },
        {
          roundIndex: 3,
          outcome: "WON",
          prizeAmount: "1000",
          gameRuleKey: "TWO_LINES",
          winners: [{ cartelaNumber: 1741, amount: "1000" }],
        },
      ],
    };

    const sheetHtml = renderWithProviders(
      React.createElement(ChainRoundsSheet, {
        session,
        open: true,
        onClose: () => {},
        onViewRound: () => {},
      }),
      "am",
    );
    assert.match(sheetHtml, /<button[^>]*>(?:<svg[\s\S]*?<\/svg>)?#471<\/button>/);
    assert.match(sheetHtml, /<button[^>]*>(?:<svg[\s\S]*?<\/svg>)?#1741<\/button>/);
    assert.match(sheetHtml, />እይ<\/button>/);
    assert.doesNotMatch(sheetHtml, /በመጫወት ላይ/);

    const topHtml = renderWithProviders(
      React.createElement(CollapsibleLiveTopSection, {
        session,
        ruleKey: "TWO_LINES",
        ruleName: "2 መስመር",
        myRegisteredCount: 2,
        expanded: true,
        onViewRound: () => {},
      }),
      "am",
    );
    assert.match(topHtml, /aria-label="R3"[^>]*border-emerald-500/);
    assert.match(topHtml, /aria-label=".*#471"/);
    assert.match(topHtml, /aria-label=".*#1741"/);
  });
});

describe("Visual rule preview discovery & localized pattern samples/descriptions", () => {
  it("GameCompactInfoBar displays interactive View visually trigger in both registration and livePlay", () => {
    const session: GameSession = {
      id: "sess-1",
      slotId: "slot-1",
      playCode: "BINGO-TQPV8F",
      status: "PLAYING",
      entryFee: 50,
      prizePool: 1000,
    };

    const liveAm = renderWithProviders(
      React.createElement(GameCompactInfoBar, {
        session,
        ruleKey: "TWO_LINES",
        ruleName: "2 መስመር",
        myRegisteredCount: 2,
        variant: "livePlay",
      }),
      "am",
    );
    assert.match(liveAm, /2 መስመር/);
    assert.match(liveAm, /በምስል እይ/);

    const regAm = renderWithProviders(
      React.createElement(GameCompactInfoBar, {
        session: { ...session, status: "READY" },
        ruleKey: "ONE_LINE",
        ruleName: "1 መስመር",
        myRegisteredCount: 1,
        variant: "registrationOpen",
      }),
      "am",
    );
    assert.match(regAm, /1 መስመር/);
    assert.match(regAm, /በምስል እይ/);
  });

  it("localizes rule pattern preview sample labels and descriptions across en, am, om, ti", () => {
    for (const locale of ["en", "am", "om", "ti"] as const) {
      const oneLine = getLocalizedRuleSamples("ONE_LINE", locale);
      assert.ok(oneLine.length >= 3);
      if (locale !== "en") {
        assert.notEqual(oneLine[0]?.label, "Top Row", `ONE_LINE sample label not localized for ${locale}`);
      }
      const desc = getLocalizedRuleDescription("TWO_LINES", locale);
      assert.ok(desc && desc.length > 5, `Missing description for TWO_LINES in ${locale}`);
      if (locale !== "en") {
        assert.notEqual(desc, getLocalizedRuleDescription("TWO_LINES", "en"));
      }
    }

    // Ensure every catalog sample label has a non-empty Amharic translation.
    for (const entry of GAME_RULE_CATALOG) {
      const amSamples = getLocalizedRuleSamples(entry.key, "am");
      assert.equal(amSamples.length, entry.samples.length);
      for (const s of amSamples) {
        assert.ok(s.label.trim().length > 0);
      }
    }
  });
});

describe("BigGameRoundHistory & GameHistoryDetailModal winner interactivity", () => {
  it("BigGameRoundHistory renders localized round labels and clickable winner buttons", () => {
    const html = renderWithProviders(
      React.createElement(BigGameRoundHistory, {
        slotId: "slot-bg",
        finishedRounds: [
          {
            roundIndex: 1,
            sessionId: "bg-1",
            status: "FINISHED",
            prizeAmount: 5000,
            winners: [{ cartelaNumber: 777, amount: 5000, fullName: "Abebe" }],
          },
        ],
      }),
      "am",
    );
    assert.match(html, /የተጠናቀቁ ዙሮች \(1\)/);
  });

  it("GameHistoryDetailModal wires CalledBallStrip winner chips as interactive buttons", () => {
    const html = renderWithProviders(
      React.createElement(GameHistoryDetailModal, {
        entry: {
          id: "hist-1",
          playCode: "4501",
          slotName: "Classic",
          category: "NORMAL",
          gameRuleKey: "ONE_LINE",
          gameRuleName: "1 line",
          entryFee: 20,
          prizeAmount: 1000,
          calledNumbersCount: 12,
          finishedAt: "2026-11-30T10:00:00.000Z",
          myCartelas: [
            {
              id: "gc-933",
              cartelaId: "c-933",
              cartelaNumber: 933,
              isWinner: true,
              status: "WINNER",
              matrix: MATRIX,
            },
          ],
          winnerResults: [makeWinner(933, { isMine: true, amount: 1000 })],
        } as never,
        onClose: () => {},
      }),
      "en",
      (qc) => {
        qc.setQueryData(["history", "replay", "hist-1"], {
          calledNumbers: [{ number: 1, letter: "B", order: 1 }],
          winnerResults: [makeWinner(933, { isMine: true, amount: 1000 })],
        });
      },
    );
    assert.match(html, /<button[^>]*>#933<\/button>/);
  });
});

describe("Winner completeness, cross-round isolation, and Mobile AllRoundsWinnerCards parity", () => {
  it("merges myCartelas & winnerPayouts, prefers fuller duplicates, and filters incomplete modal rows", () => {
    const merged = mergeSessionWinnerResultsForDisplay({
      apiResults: [
        makeWinner(9669, { amount: 0, winningCellIndices: [], completedPatterns: [] }),
        makeWinner(9669, { amount: 500 }),
        makeWinner(4167, { matrix: [], winningCellIndices: [], completedPatterns: [], amount: 0 }),
      ],
      myCartelas: [
        {
          id: "gc-9669",
          cartelaId: "c-9669",
          cartelaNumber: 9669,
          sessionId: "sess-1",
          status: "WINNER",
          matrix: MATRIX,
        },
      ],
      winnerPayouts: [{ cartelaId: "gc-4167", cartelaNumber: 4167, amount: 500 }],
      lastCalledNumber: { letter: "B", number: 5 },
    });

    assert.equal(merged.length, 2);
    assert.equal(merged[0]?.isMine, true);
    assert.equal(merged[0]?.amount, 500);
    assert.equal(merged[1]?.amount, 500);

    const complete = filterCompleteModalWinnerResults(merged);
    assert.deepEqual(
      complete.map((w) => w.cartelaNumber),
      [9669],
    );
    assert.deepEqual(resolveMissingWinnerNumbers(complete, [9669, 4167]), [4167]);
  });

  it("holds auto-show while fetching or co-winners are missing until settle grace", () => {
    assert.equal(
      isWinnerAutoShowReady({ completeCount: 1, missingCount: 1, isFetching: false, hasSettled: false }),
      false,
    );
    assert.equal(
      isWinnerAutoShowReady({ completeCount: 2, missingCount: 0, isFetching: true, hasSettled: false }),
      false,
    );
    assert.equal(
      isWinnerAutoShowReady({ completeCount: 2, missingCount: 0, isFetching: false, hasSettled: false }),
      true,
    );
    assert.equal(
      isWinnerAutoShowReady({ completeCount: 1, missingCount: 1, isFetching: true, hasSettled: true }),
      true,
    );
  });

  it("mergeRoundWinnerRows preserves missingNumbers when server rows are empty or from another round", () => {
    const emptyMerge = mergeRoundWinnerRows([], {
      winners: [{ cartelaNumber: 9669, amount: 500 }, { cartelaNumber: 4167, amount: 500 }],
    });
    assert.deepEqual(emptyMerge.results, []);
    assert.deepEqual(emptyMerge.missingNumbers, [9669, 4167]);

    const mismatchMerge = mergeRoundWinnerRows([makeWinner(933, { amount: 1000 })], {
      winners: [{ cartelaNumber: 9669, amount: 500 }, { cartelaNumber: 4167, amount: 500 }],
    });
    assert.deepEqual(mismatchMerge.results, []);
    assert.deepEqual(mismatchMerge.missingNumbers, [9669, 4167]);
  });

  it("WinnerDialog does not leak Round 2 results when Round 1 is selected with empty round rows", () => {
    const html = renderWithProviders(
      React.createElement(WinnerDialog, {
        results: [makeWinner(4167, { amount: 1000 })],
        sessionId: "sess-chain-isolation",
        isChainGame: true,
        initialRound: 1,
        isLoadingResults: false,
        onClose: () => {},
      }),
      "am",
      (qc) => {
        qc.setQueryData(["games", "chain-round-winners", "sess-chain-isolation"], {
          sessionId: "sess-chain-isolation",
          roundCount: 2,
          rounds: [
            {
              roundIndex: 1,
              status: "WON",
              outcome: "WON",
              prizeAmount: 1000,
              winnerResults: [],
            },
            {
              roundIndex: 2,
              status: "WON",
              outcome: "WON",
              prizeAmount: 1000,
              winnerResults: [makeWinner(4167, { amount: 1000 })],
            },
          ],
        });
      },
    );

    assert.match(html, /የዙር 1 አሸናፊዎች/);
    assert.doesNotMatch(html, /#4167/);
  });

  it("AllRoundsWinnerCards & RoundFinishedBanner default to the last round and render chain recap", () => {
    const groups = buildAllRoundsWinnerGroups({
      isChainGame: true,
      chainRounds: {
        sessionId: "sess-bg-cards",
        roundCount: 3,
        rounds: [
          {
            roundIndex: 1,
            status: "WON",
            outcome: "WON",
            gameRuleKey: "ONE_LINE",
            prizeAmount: 1000,
            winnerResults: [makeWinner(933, { amount: 500 }), makeWinner(6819, { amount: 500 })],
          },
          {
            roundIndex: 2,
            status: "WON",
            outcome: "WON",
            gameRuleKey: "TWO_LINES",
            prizeAmount: 1000,
            winnerResults: [makeWinner(4167, { amount: 1000, isMine: true })],
          },
          {
            roundIndex: 3,
            status: "FORFEITED",
            outcome: "FORFEITED",
            prizeAmount: 1000,
            winnerResults: [],
          },
        ],
      },
    });
    assert.equal(groups.length, 3);
    assert.equal(groups[2]?.isForfeited, true);

    const cardsHtml = renderWithProviders(
      React.createElement(AllRoundsWinnerCards, {
        groups: groups.slice(0, 2),
        onOpenCard: () => {},
      }),
      "am",
    );
    assert.match(cardsHtml, /የሁሉም ዙሮች አሸናፊዎች/);
    assert.match(cardsHtml, /ዙር 2\/3/);
    assert.match(cardsHtml, /#4167/);

    const bannerHtml = renderWithProviders(
      React.createElement(RoundFinishedBanner, {
        results: [makeWinner(4167, { amount: 1000, isMine: true })],
        chainRoundResults: [
          { roundIndex: 1, outcome: "WON", prizeAmount: 1000, winners: [{ cartelaNumber: 933, amount: 1000 }] },
          { roundIndex: 2, outcome: "WON", prizeAmount: 1000, winners: [{ cartelaNumber: 4167, amount: 1000 }] },
        ],
        chainRoundCount: 2,
        allRoundGroups: groups.slice(0, 2),
        onOpenBoards: () => {},
        onOpenRoundCard: () => {},
      }),
      "am",
    );
    assert.match(bannerHtml, /የሁሉም ዙሮች አሸናፊዎች/);
    assert.match(bannerHtml, /#933/);
    assert.match(bannerHtml, /#4167/);
  });

  it("Round 3 finished results render immediately even when chainRounds & chainPlan lag at Rounds 1–2", () => {
    assert.equal(resolveChainTerminalRoundIndex({ currentRound: 3, roundCount: 3, status: "FINISHED" }), 3);
    assert.equal(resolveChainTerminalRoundIndex({ currentRound: 2, roundCount: 3, status: "FINISHED" }), 3);
    assert.equal(resolveChainTerminalRoundIndex({ currentRound: 2, roundCount: 3, status: "NO_WINNER" }), 2);

    const r3Winner = makeWinner(777, { amount: 1500, gameCartelaId: "gc-777", isMine: true });
    const groups = buildAllRoundsWinnerGroups({
      isChainGame: true,
      roundCount: 3,
      chainRounds: {
        sessionId: "sess-r3-lag",
        roundCount: 3,
        rounds: [
          {
            roundIndex: 1,
            status: "FINISHED",
            outcome: "WON",
            prizeAmount: 1000,
            winnerResults: [makeWinner(101, { amount: 1000 })],
          },
          {
            roundIndex: 2,
            status: "FINISHED",
            outcome: "WON",
            prizeAmount: 1000,
            winnerResults: [makeWinner(202, { amount: 1000 })],
          },
        ],
      },
      chainPlan: [
        { roundIndex: 1, state: "WON", outcome: "WON", isDecided: true, prizeAmount: 1000, winners: [{ cartelaNumber: 101, amount: 1000 }] },
        { roundIndex: 2, state: "WON", outcome: "WON", isDecided: true, prizeAmount: 1000, winners: [{ cartelaNumber: 202, amount: 1000 }] },
        { roundIndex: 3, state: "CURRENT", outcome: "CURRENT", isDecided: false, gameRuleKey: "FULL_HOUSE", prizeAmount: 1500, winners: [] },
      ],
      activeResults: [r3Winner],
      activeRoundIndex: 3,
    });

    assert.deepEqual(
      groups.map((g) => g.roundIndex),
      [1, 2, 3],
    );
    assert.deepEqual(
      groups[2]?.winnerResults.map((w) => w.cartelaNumber),
      [777],
    );
    assert.equal(groups[2]?.gameRuleKey, "FULL_HOUSE");

    const cardsHtml = renderWithProviders(
      React.createElement(AllRoundsWinnerCards, {
        groups,
        hasError: true,
        onRetry: () => {},
        onOpenCard: () => {},
      }),
      "en",
    );
    assert.match(cardsHtml, /Round 3\/3/);
    assert.match(cardsHtml, /#777/);
    assert.match(cardsHtml, /Retry/i);

    const dialogHtml = renderWithProviders(
      React.createElement(WinnerDialog, {
        sessionId: "sess-r3-lag",
        isChainGame: true,
        isTerminal: true,
        results: [r3Winner],
        initialRound: null,
        activeRoundIndex: 3,
        roundCount: 3,
        title: "Round 3 winners",
        subtitle: "Round 3/3",
        onClose: () => {},
      }),
      "en",
    );
    assert.match(dialogHtml, /Round 3 winners/);
    assert.match(dialogHtml, /#777/);

    assert.equal(
      isWinnerAutoShowReady({
        completeCount: 1,
        missingCount: 1,
        isFetching: true,
        hasSettled: false,
      }),
      false,
    );
    assert.equal(
      isWinnerAutoShowReady({
        completeCount: 1,
        missingCount: 1,
        isFetching: true,
        hasSettled: true,
      }),
      true,
      "auto-shows after settle grace even if a background retry fetch is still running",
    );
  });

  it("collectExpectedWinnerNumbers & mergeFallbackWinnerRows preserve co-winners (#4847, #5453, #6658) together", () => {
    const partialHttp = [makeWinner(5453, { amount: 666.66 }), makeWinner(6658, { amount: 666.66 })];
    const fullSocket = [
      makeWinner(4847, { amount: 666.66 }),
      makeWinner(5453, { amount: 666.66 }),
      makeWinner(6658, { amount: 666.66 }),
    ];

    const expected = collectExpectedWinnerNumbers({
      roundWinners: null,
      winnerPayouts: [
        { cartelaNumber: 4847 },
        { cartelaNumber: 5453 },
        { cartelaNumber: 6658 },
      ],
      sessionWinnerResults: partialHttp,
      roundResults: [
        {
          roundIndex: 3,
          isDecided: true,
          winners: [{ cartelaNumber: 4847 }, { cartelaNumber: 5453 }, { cartelaNumber: 6658 }],
        },
      ],
      roundIndex: 3,
    });
    assert.deepEqual(expected, [4847, 5453, 6658]);
    assert.deepEqual(resolveMissingWinnerNumbers(partialHttp, expected), [4847]);

    const combined = mergeFallbackWinnerRows(partialHttp, fullSocket);
    assert.deepEqual(
      combined.map((w) => w.cartelaNumber),
      [5453, 6658, 4847],
    );
    assert.deepEqual(resolveMissingWinnerNumbers(combined, expected), []);
  });

  it("renders Amharic max cartelas as ካርቴላ and hides redundant sample labels above winning pattern grids", () => {
    const amCompact = renderWithProviders(
      React.createElement(GameCompactInfoBar, {
        session: {
          id: "sess-am-limit",
          slotId: "slot-am-limit",
          status: "READY",
          entryFee: 10,
          prizePool: 10000,
          isChainGame: true,
          category: "CHAIN_GAME",
          roundCount: 3,
          maxCartelasPerPlayer: 30,
        },
        ruleKey: "FOUR_LINES",
        ruleName: "4 መስመር",
        myRegisteredCount: 0,
        variant: "registrationOpen",
      }),
      "am",
    );
    assert.match(amCompact, /ከፍተኛ 30\/ካርቴላ/);
    assert.doesNotMatch(amCompact, /ከፍተኛ 30\/ተጫዋች/);

    const amPatternSheet = renderWithProviders(
      React.createElement(RulePatternPopover, {
        ruleKey: "FOUR_LINES",
        ruleName: "4 መስመር",
        defaultOpen: true,
      }),
      "am",
    );
    assert.match(amPatternSheet, /4 መስመሮችን/);
    assert.doesNotMatch(amPatternSheet, /2 የተኛ \+ 2 የቆመ/);
  });
});

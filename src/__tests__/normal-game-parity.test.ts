import { describe, it } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import enMessages from "../messages/en.json";
import amMessages from "../messages/am.json";
import { mapSession, mergeSessionViews, resolvePrizeDisplay, resolveRegDisplayCount } from "../features/games/games.mappers";
import { canAutoClaim, isQuietAutoBingoFailure } from "../features/claims/claim-eligibility";
import { gameKeys } from "../features/games/games.queries";
import { applyMetricsToSessionAndRegState } from "../features/games/hooks/use-arena-socket-sync";
import { resolveLivePresentationPhase } from "../features/games/live-presentation-phase";
import { buildPickerItems } from "../features/games/hooks/use-registration-selection";
import { commitRegisteredCartelas, cartelaKeys } from "../features/cartelas/cartelas.queries";
import { GameCompactInfoBar } from "../features/games/components/top-bar/game-compact-info-bar";
import { RegistrationOpenCluster } from "../features/games/components/top-bar/registration-open-cluster";
import { MissedLiveGamePreview } from "../features/games/components/arena/missed-live-game-preview";
import { MissedRoundFlowCard } from "../features/games/components/arena/missed-round-flow-card";
import { RegistrationToolbar } from "../features/cartelas/components/registration-toolbar";
import { CartelaPickerGrid } from "../features/cartelas/components/cartela-picker-grid";
import type { Cartela } from "../features/cartelas/cartelas.types";
import type {
  GameSession,
  OperationsSnapshot,
  SessionRegistrationState,
} from "../features/games/games.types";

const IntlProvider = NextIntlClientProvider as React.ComponentType<{
  locale: string;
  messages: Record<string, unknown>;
  timeZone?: string;
  children?: React.ReactNode;
}>;

function renderWithProviders(element: React.ReactElement, locale: "en" | "am" = "am"): string {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(
        IntlProvider,
        {
          locale,
          messages: locale === "am" ? amMessages : enMessages,
          timeZone: "Africa/Addis_Ababa",
        },
        element,
      ),
    ),
  );
}

function makeNormalSession(overrides: Partial<GameSession> = {}): GameSession {
  return {
    id: "sess-normal-2",
    slotId: "slot-normal-2",
    category: "NORMAL",
    status: "READY",
    entryFee: 10,
    prizeAmount: 592,
    prizePool: 592,
    registeredCartelasCount: 73,
    registeredCount: 73,
    registrationOpen: true,
    ...overrides,
  };
}

describe("Normal Game & Missed-Round Mobile Parity", () => {
  it("resolveRegDisplayCount returns total count for NORMAL and personal count for BONUS/BIG_GOTD/CHAIN_GAME/BIG_GAME", () => {
    const normal = makeNormalSession({ registeredCartelasCount: 73, registeredCount: 73 });
    assert.equal(resolveRegDisplayCount({ session: normal, myRegisteredCount: 0 }), 73);
    assert.equal(
      resolveRegDisplayCount({ session: normal, myRegisteredCount: 1, registrationStateCount: 75 }),
      75,
    );

    for (const category of ["BONUS", "BIG_GOTD", "CHAIN_GAME", "BIG_GAME"] as const) {
      const special = makeNormalSession({
        category,
        isBonus: category === "BONUS",
        isChainGame: category === "CHAIN_GAME",
        isBigGame: category === "BIG_GAME",
        registeredCartelasCount: 80,
      });
      assert.equal(
        resolveRegDisplayCount({ session: special, myRegisteredCount: 2, registrationStateCount: 80 }),
        2,
        category,
      );
    }
  });

  it("GameCompactInfoBar renders total Reg count and Amharic label ምዝ for NORMAL games in registration and livePlay", () => {
    const regHtmlAm = renderWithProviders(
      React.createElement(GameCompactInfoBar, {
        session: makeNormalSession({ status: "READY", prizePool: 592, registeredCartelasCount: 73 }),
        ruleKey: "THREE_NON_TOUCHING_SQUARES",
        ruleName: "3 ስኳር የማይገናኙ",
        myRegisteredCount: 0,
        variant: "registrationOpen",
      }),
      "am",
    );
    assert.match(regHtmlAm, />ምዝ</);
    assert.match(regHtmlAm, />73</);
    assert.match(regHtmlAm, /592/);

    const liveHtmlAm = renderWithProviders(
      React.createElement(GameCompactInfoBar, {
        session: makeNormalSession({ status: "PLAYING", prizePool: 592, registeredCartelasCount: 74 }),
        ruleKey: "THREE_LINES",
        ruleName: "3 መስመር",
        myRegisteredCount: 0,
        variant: "livePlay",
      }),
      "am",
    );
    assert.match(liveHtmlAm, />ምዝ</);
    assert.match(liveHtmlAm, />74</);

    // BIG_GOTD still displays player's personal count & label in both layouts.
    const gotdHtmlAm = renderWithProviders(
      React.createElement(GameCompactInfoBar, {
        session: makeNormalSession({
          category: "BIG_GOTD",
          status: "READY",
          registeredCartelasCount: 40,
        }),
        ruleKey: "ONE_LINE",
        ruleName: "1 መስመር",
        myRegisteredCount: 3,
        variant: "registrationOpen",
      }),
      "am",
    );
    assert.match(gotdHtmlAm, />የእኔ</);
    assert.match(gotdHtmlAm, />3</);
  });

  it("applyMetricsToSessionAndRegState patches operations nextRegistration, session detail, and registration-state together", () => {
    const queryClient = new QueryClient();
    const liveSession = makeNormalSession({ id: "live-a", status: "PLAYING", prizePool: 400, registeredCartelasCount: 50 });
    const nextReg = makeNormalSession({ id: "reg-b", status: "READY", prizePool: 500, registeredCartelasCount: 62 });

    queryClient.setQueryData<OperationsSnapshot>(gameKeys.operations(), {
      liveGame: liveSession,
      checkingGame: null,
      registrationOpenGame: nextReg,
      queue: [],
    });
    queryClient.setQueryData<GameSession>(gameKeys.session("reg-b"), nextReg);
    queryClient.setQueryData<SessionRegistrationState>(gameKeys.registrationState("reg-b"), {
      sessionId: "reg-b",
      cartelas: [],
      myCartelaIds: [],
      entryFee: 10,
      maxCartelasPerPlayer: null,
      remainingFreeCartelas: null,
      registeredCartelasCount: 62,
    });

    applyMetricsToSessionAndRegState(queryClient, {
      sessionId: "reg-b",
      prizeAmount: 592,
      registeredCartelasCount: 73,
    });

    const opsAfter = queryClient.getQueryData<OperationsSnapshot>(gameKeys.operations());
    const sessAfter = queryClient.getQueryData<GameSession>(gameKeys.session("reg-b"));
    const regAfter = queryClient.getQueryData<SessionRegistrationState>(gameKeys.registrationState("reg-b"));

    assert.equal(opsAfter?.registrationOpenGame?.prizePool, 592);
    assert.equal(opsAfter?.registrationOpenGame?.registeredCartelasCount, 73);
    assert.equal(sessAfter?.prizeAmount, 592);
    assert.equal(regAfter?.registeredCartelasCount, 73);
  });

  it("info bar prize and count both follow a live purchase event", () => {
    const queryClient = new QueryClient();
    const key = gameKeys.session("sess-normal-2");
    // The backend always sends roundPrizeAmount; for NORMAL it copies prizeAmount.
    queryClient.setQueryData<GameSession>(
      key,
      makeNormalSession({ prizeAmount: 38, prizePool: 38, roundPrizeAmount: 38, registeredCartelasCount: 38 }),
    );
    applyMetricsToSessionAndRegState(queryClient, {
      sessionId: "sess-normal-2",
      prizeAmount: 57,
      registeredCartelasCount: 45,
    });
    const session = queryClient.getQueryData<GameSession>(key)!;
    for (const variant of ["registrationOpen", "livePlay"] as const) {
      const html = renderWithProviders(
        React.createElement(GameCompactInfoBar, {
          session,
          ruleKey: "TWO_LINES",
          ruleName: "2 Lines",
          myRegisteredCount: 0,
          variant,
        }),
        "en",
      );
      assert.match(html, />57(\.00)? ETB</, variant);
      assert.match(html, />45</, variant);
      assert.doesNotMatch(html, />38/, variant);
    }
  });

  it("Big Game still shows its round prize", () => {
    const base = { category: "BIG_GAME", isBigGame: true, prizePool: 900, roundPrizeAmount: 300 } as const;
    assert.equal(resolvePrizeDisplay(makeNormalSession(base)), 300);
    assert.equal(resolvePrizeDisplay(makeNormalSession({ ...base, roundPrizes: ["100", "200"], roundIndex: 2 })), 200);
  });

  it("commitRegisteredCartelas updates registration-state count, myCartelaIds, and operations count immediately", async () => {
    const queryClient = new QueryClient();
    const nextReg = makeNormalSession({ id: "reg-b", registeredCartelasCount: 72 });
    queryClient.setQueryData<OperationsSnapshot>(gameKeys.operations(), {
      liveGame: null,
      checkingGame: null,
      registrationOpenGame: nextReg,
      queue: [],
    });
    queryClient.setQueryData<SessionRegistrationState>(gameKeys.registrationState("reg-b"), {
      sessionId: "reg-b",
      cartelas: [],
      myCartelaIds: [],
      entryFee: 10,
      maxCartelasPerPlayer: null,
      remainingFreeCartelas: null,
      registeredCartelasCount: 72,
    });

    await commitRegisteredCartelas(queryClient, "reg-b", {
      add: [
        {
          id: "gc-100",
          cartelaId: "c-100",
          cartelaNumber: 100,
          sessionId: "reg-b",
          status: "REGISTERED",
          matrix: [[1, 2, 3, 4, 5]],
        },
      ],
    });

    assert.equal(queryClient.getQueryData<Cartela[]>(cartelaKeys.myCartelas("reg-b"))?.length, 1);
    assert.equal(
      queryClient.getQueryData<SessionRegistrationState>(gameKeys.registrationState("reg-b"))
        ?.registeredCartelasCount,
      73,
    );
    assert.equal(
      queryClient.getQueryData<OperationsSnapshot>(gameKeys.operations())?.registrationOpenGame
        ?.registeredCartelasCount,
      73,
    );
  });

  it("buildPickerItems marks live-locked cartelas (owner ME outside this session) as taken instead of mine", () => {
    const items = buildPickerItems(
      [
        { id: "c1", cartelaNumber: 1 },
        { id: "c2", cartelaNumber: 2 },
        { id: "c3", cartelaNumber: 3 },
      ],
      {
        sessionId: "reg-b",
        cartelas: [
          // Live-locked from concurrent playing round: owner is ME, NOT in myCartelaIds for reg-b!
          { cartelaId: "c1", cartelaNumber: 1, owner: "ME", status: "REGISTERED" },
          // Actually owned in reg-b:
          { cartelaId: "c2", cartelaNumber: 2, owner: "ME", status: "REGISTERED" },
        ],
        myCartelaIds: ["c2"],
        entryFee: 10,
        maxCartelasPerPlayer: null,
        remainingFreeCartelas: null,
        registeredCartelasCount: 1,
      },
      [],
    );

    assert.deepEqual(
      items.map((i) => i.state),
      ["taken", "mine", "available"],
    );
  });

  it("resolveLivePresentationPhase keeps READY next round open when blockingLiveGameExists is true", () => {
    const overdueReady = makeNormalSession({
      status: "READY",
      registrationOpen: undefined,
      scheduledStartAt: "2026-01-01T00:00:00.000Z",
    });
    const nowMs = Date.parse("2026-01-01T00:01:00.000Z");

    assert.equal(
      resolveLivePresentationPhase({
        game: overdueReady,
        calledNumbersCount: 0,
        nowMs,
        blockingLiveGameExists: true,
      }),
      "registrationOpen",
    );
    assert.equal(
      resolveLivePresentationPhase({
        game: overdueReady,
        calledNumbersCount: 0,
        nowMs,
        blockingLiveGameExists: false,
      }),
      "preparingGame",
    );
  });

  it("renders missed-round split components with deferred countdown, ball tray remaining count, flow card, and search input", () => {
    const nextReg = makeNormalSession({
      id: "reg-b",
      prizePool: 592,
      registeredCartelasCount: 73,
      scheduledStartAt: "2026-12-17T12:00:00.000Z",
    });
    const liveGame = makeNormalSession({
      id: "live-a",
      status: "PLAYING",
      prizePool: 450,
      calledNumbersCount: 29,
    });

    const clusterHtml = renderWithProviders(
      React.createElement(RegistrationOpenCluster, {
        session: nextReg,
        ruleKey: "THREE_NON_TOUCHING_SQUARES",
        ruleName: "3 ስኳር የማይገናኙ",
        myRegisteredCount: 0,
        totalRegisteredCount: 73,
        deferCountdown: true,
      }),
      "am",
    );
    assert.match(clusterHtml, /ቀጣይ ጨዋታ በቅርቡ ይጀምራል/);
    assert.doesNotMatch(clusterHtml, /ይዘጋል/);
    assert.match(clusterHtml, />73</);
    assert.match(clusterHtml, /592/);

    const previewHtml = renderWithProviders(
      React.createElement(MissedLiveGamePreview, {
        liveGame,
        phase: "liveCalling",
        calledBalls: [
          { letter: "B", number: 6, order: 28 },
          { letter: "O", number: 73, order: 29 },
        ],
        isSpectatingFull: false,
        onToggleSpectate: () => {},
      }),
      "am",
    );
    assert.match(previewHtml, /\(ያለፈ ጨዋታ\)/);
    assert.match(previewHtml, /ያለፈውን ጨዋታ የቀሩ 46 ኳሶች/);
    assert.match(previewHtml, /O 73/);

    const flowHtml = renderWithProviders(
      React.createElement(MissedRoundFlowCard, {
        liveGameName: "3 መስመር",
        nextGameName: "3 ስኳር የማይገናኙ",
      }),
      "am",
    );
    assert.match(flowHtml, /ቀጥታ እና ቀጣይ ዙር/);
    assert.match(flowHtml, /ያለፈ ጨዋታ · 3 መስመር/);
    assert.match(flowHtml, /ቀጣይ ዝግጁ · 3 ስኳር የማይገናኙ/);

    const toolbarHtml = renderWithProviders(
      React.createElement(RegistrationToolbar, {
        walletBalance: 241.25,
        remainingBalance: 241.25,
        bonusBalance: 0,
        isFreeEntry: false,
        canUseTickets: false,
        ticketBalance: 0,
        payWithTickets: false,
        onPayWithTicketsChange: () => {},
        selectMode: false,
        onSelectModeChange: () => {},
        canSelectMore: true,
        searchQuery: "73",
        onSearchQueryChange: () => {},
        isShuffled: false,
        onShuffle: () => {},
        ownedCards: [],
        onPreviewOwned: () => {},
      }),
      "am",
    );
    assert.match(toolbarHtml, /data-testid="cartela-search-input"/);
    assert.match(toolbarHtml, /value="73"/);
    assert.match(toolbarHtml, /241\.25/);

    const gridNoMatchHtml = renderWithProviders(
      React.createElement(CartelaPickerGrid, {
        items: [
          { id: "c1", cartelaNumber: 73, state: "available" },
          { id: "c2", cartelaNumber: 120, state: "available" },
        ],
        selectedIds: new Set<string>(),
        searchQuery: "999",
        onToggleSelect: () => {},
        onHoldPreview: () => {},
      }),
      "en",
    );
    assert.match(gridNoMatchHtml, /No cartela with that number\./);
  });
});

describe("Normal game next-ball timing and Auto-Bingo retries", () => {
  const at = "2026-11-23T10:00:18.000Z";
  const ops = mapSession({ sessionId: "s1", slotId: "slot-1", rawStatus: "PLAYING", nextAutoCallAt: at });

  it("keeps the operations call time when the session detail omits it", () => {
    const detail = mapSession({ id: "s1", sessionId: "s1", status: "PLAYING" });
    assert.equal(mergeSessionViews(ops, detail)?.nextAutoCallAt, at);
  });

  it("clears the call time on an explicit null (calling paused)", () => {
    const paused = mapSession({ id: "s1", sessionId: "s1", status: "PLAYING", nextAutoCallAt: null });
    assert.equal(mergeSessionViews(ops, paused)?.nextAutoCallAt, null);
  });

  it("auto-claims only untried cards and retryable failures", () => {
    assert.equal(canAutoClaim({ phase: "idle", retryAllowed: false }), true);
    assert.equal(canAutoClaim({ phase: "failed", retryAllowed: true }), true);
    assert.equal(canAutoClaim({ phase: "failed", retryAllowed: false }), false);
    assert.equal(canAutoClaim({ phase: "checking", retryAllowed: false }), false);
    assert.equal(isQuietAutoBingoFailure("AUTO_BINGO_NOT_ALLOWED"), true);
    assert.equal(isQuietAutoBingoFailure("CLAIM_NOT_ELIGIBLE"), false);
  });
});

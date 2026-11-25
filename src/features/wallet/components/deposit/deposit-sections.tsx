"use client";

import { memo, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Copy, ExternalLink, PlayCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/telegram/haptics";
import { openExternalLink } from "@/lib/telegram/telegram-sdk";
import { CURRENCY, formatMoney } from "@/lib/utils/money.util";
import { DEPOSIT_MAX, DEPOSIT_MIN, formatLimit, type ValidationError } from "../../domain/wallet-limits";
import type { SmartDepositParseResult } from "../../domain/smart-deposit-parsers";
import type { PaymentProvider } from "../../wallet.types";
import { AmountInput, FieldError, SectionTitle, walletCardClass, walletInputClass } from "../wallet-form-parts";

const REFERENCE_PLACEHOLDERS: Record<PaymentProvider, string> = {
  CBE: "FT26152ZN0XY",
  TELEBIRR: "DFE8V9NO7E",
  AWASH: "AW12345678",
  BOA: "BOA123456",
};

const GUIDE_STEP_PREFIX: Record<PaymentProvider, string> = {
  CBE: "depositGuideCbeStep",
  TELEBIRR: "depositGuideTelebirrStep",
  AWASH: "depositGuideAwashStep",
  BOA: "depositGuideBoaStep",
};

export const SettlementAccountCard = memo(function SettlementAccountCard({
  providerLabel,
  accounts,
}: {
  providerLabel: string;
  accounts: Array<{ account: string; receiverName: string }>;
}) {
  const t = useTranslations("walletFlow");

  const copy = async (value: string) => {
    haptics.selection();
    try {
      await navigator.clipboard.writeText(value);
      toast.success(t("depositAccountCopied"));
    } catch {
      toast.error(value);
    }
  };

  return (
    <div className={cn(walletCardClass, "space-y-3")}>
      <SectionTitle hint={t("depositCopyThenSend")}>
        {accounts.length > 1 ? t("depositSendToAccounts") : t("depositSendToAccount")}
      </SectionTitle>
      <p className="flex items-start gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] font-bold text-rose-600 dark:text-rose-400">
        <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {t("depositOnlyUseProvider", { provider: providerLabel })}
      </p>
      {accounts.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t("depositNoAccountConfigured")}</p>
      ) : (
        <ul className="space-y-2">
          {accounts.map((entry) => (
            <li
              key={entry.account}
              className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface-raised px-3 py-2.5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-black tabular-nums text-foreground">
                  {entry.account}
                </p>
                {entry.receiverName ? (
                  <p className="truncate text-[11px] text-muted-foreground">{entry.receiverName}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => void copy(entry.account)}
                className="flex shrink-0 items-center gap-1 rounded-xl bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-black text-amber-700 dark:text-amber-300"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                {t("depositCopyAccount")}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
});

export function DepositModeTabs({
  mode,
  onChange,
}: {
  mode: "smart" | "manual";
  onChange: (mode: "smart" | "manual") => void;
}) {
  const t = useTranslations("walletFlow");
  return (
    <div role="tablist" className="grid grid-cols-2 gap-1 rounded-2xl border border-border bg-surface-raised p-1">
      {(["smart", "manual"] as const).map((value) => (
        <button
          key={value}
          type="button"
          role="tab"
          aria-selected={mode === value}
          onClick={() => {
            haptics.selection();
            onChange(value);
          }}
          className={cn(
            "rounded-xl py-2 text-[11px] font-black transition",
            mode === value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground",
          )}
        >
          {value === "smart" ? t("depositTabSmart") : t("depositTabRegular")}
        </button>
      ))}
    </div>
  );
}

const SMART_FEEDBACK_KEYS: Record<Exclude<SmartDepositParseResult["status"], "success">, string> = {
  wrongProvider: "depositSmartWrongProvider",
  unsupported: "depositSmartUnsupported",
  incomplete: "depositSmartIncomplete",
};

export function DepositSmartSection({
  providerLabel,
  text,
  onTextChange,
  result,
  amount,
  onAmountChange,
  amountError,
  referenceError,
  onUseRegular,
}: {
  providerLabel: string;
  text: string;
  onTextChange: (value: string) => void;
  result: SmartDepositParseResult | null;
  /** Manually typed amount (used only when the SMS had no amount). */
  amount: string;
  onAmountChange: (value: string) => void;
  amountError?: ValidationError | null;
  referenceError?: ValidationError | null;
  onUseRegular: () => void;
}) {
  const t = useTranslations("walletFlow");
  const [expanded, setExpanded] = useState(true);
  const parsed = result?.status === "success" ? result : null;

  return (
    <div className="space-y-3">
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        {t("depositSmartHint", { provider: providerLabel })}
      </p>

      {parsed && !expanded ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="w-full truncate rounded-xl border border-dashed border-border px-3 py-2 text-left text-[11px] text-muted-foreground"
        >
          {text}
        </button>
      ) : (
        <div>
          <label htmlFor="deposit-smart-text" className="text-xs font-bold text-foreground">
            {t("depositSmartMessageLabel")}
          </label>
          <textarea
            id="deposit-smart-text"
            rows={4}
            value={text}
            onChange={(e) => onTextChange(e.target.value)}
            onBlur={() => parsed && setExpanded(false)}
            placeholder={t("depositSmartMessageHint", { provider: providerLabel })}
            className={cn(walletInputClass, "resize-none text-xs leading-relaxed")}
          />
        </div>
      )}

      {result && result.status !== "success" ? (
        <div className="space-y-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3">
          <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
            {t(SMART_FEEDBACK_KEYS[result.status], { provider: providerLabel })}
          </p>
          <button
            type="button"
            onClick={onUseRegular}
            className="text-[11px] font-black text-primary underline underline-offset-2 dark:text-gold"
          >
            {t("depositSmartUseRegular")}
          </button>
        </div>
      ) : null}

      {parsed ? (
        <div className="space-y-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-3">
          <p className="flex items-center gap-1.5 text-xs font-black text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            {t("depositSmartParsedTitle")}
          </p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[11px]">
            <dt className="text-muted-foreground">{t("depositReceiptCode")}</dt>
            <dd className="truncate font-black tabular-nums text-foreground">{parsed.transactionRef}</dd>
            {parsed.amount ? (
              <>
                <dt className="text-muted-foreground">{t("depositAmount")}</dt>
                <dd className="font-black tabular-nums text-foreground">
                  {formatMoney(parsed.amount) ?? `${parsed.amount} ${CURRENCY}`}
                </dd>
              </>
            ) : null}
          </dl>
          <FieldError error={referenceError} />
          {parsed.amount ? (
            <FieldError error={amountError} />
          ) : (
            <AmountInput
              id="deposit-smart-amount"
              label={t("depositAmount")}
              value={amount}
              max={DEPOSIT_MAX}
              onChange={onAmountChange}
              error={amountError}
              helper={t("depositAmountRangeHelper", {
                min: formatLimit(DEPOSIT_MIN),
                max: formatLimit(DEPOSIT_MAX),
              })}
            />
          )}
        </div>
      ) : null}
    </div>
  );
}

export function DepositManualSection({
  provider,
  referenceLabel,
  helpText,
  preserveCase,
  amount,
  onAmountChange,
  reference,
  onReferenceChange,
  amountError,
  referenceError,
}: {
  provider: PaymentProvider;
  referenceLabel: string;
  helpText?: string | null;
  /** CBE manual-review tokens are case-sensitive. */
  preserveCase: boolean;
  amount: string;
  onAmountChange: (value: string) => void;
  reference: string;
  onReferenceChange: (value: string) => void;
  amountError?: ValidationError | null;
  referenceError?: ValidationError | null;
}) {
  const t = useTranslations("walletFlow");
  return (
    <div className="space-y-3">
      {helpText ? <p className="text-[11px] leading-relaxed text-muted-foreground">{helpText}</p> : null}
      <AmountInput
        id="deposit-amount"
        label={t("depositAmount")}
        value={amount}
        max={DEPOSIT_MAX}
        onChange={onAmountChange}
        error={amountError}
        placeholder={`${formatLimit(DEPOSIT_MIN)} – ${formatLimit(DEPOSIT_MAX)}`}
        helper={t("depositAmountRangeHelper", {
          min: formatLimit(DEPOSIT_MIN),
          max: formatLimit(DEPOSIT_MAX),
        })}
      />
      <div>
        <label htmlFor="deposit-reference" className="text-xs font-bold text-foreground">
          {referenceLabel}
        </label>
        <input
          id="deposit-reference"
          autoComplete="off"
          autoCapitalize={preserveCase ? "off" : "characters"}
          spellCheck={false}
          value={reference}
          onChange={(e) => onReferenceChange(preserveCase ? e.target.value : e.target.value.toUpperCase())}
          placeholder={REFERENCE_PLACEHOLDERS[provider]}
          aria-invalid={Boolean(referenceError)}
          className={cn(walletInputClass, "font-mono tracking-wide", referenceError && "border-rose-500/70")}
        />
        <FieldError error={referenceError} />
      </div>
    </div>
  );
}

function extractYoutubeVideoId(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
    if (host === "youtu.be") {
      const id = parsed.pathname.slice(1).split("/")[0];
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === "youtube.com" || host === "m.youtube.com") {
      if (parsed.pathname === "/watch") {
        const id = parsed.searchParams.get("v") || "";
        return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
      }
      const match = parsed.pathname.match(/^\/(?:shorts|embed)\/([A-Za-z0-9_-]{11})/);
      if (match) return match[1];
    }
  } catch {
    return null;
  }
  return null;
}

export function DepositGuide({
  provider,
  guideVideoUrl,
}: {
  provider: PaymentProvider;
  guideVideoUrl?: string | null;
}) {
  const t = useTranslations("walletFlow");
  const prefix = GUIDE_STEP_PREFIX[provider];
  const youtubeId = useMemo(() => extractYoutubeVideoId(guideVideoUrl), [guideVideoUrl]);
  const [activeTab, setActiveTab] = useState<"steps" | "video">("steps");
  const showVideoTab = Boolean(guideVideoUrl);

  return (
    <div className={cn(walletCardClass, "space-y-3")}>
      <div className="flex items-center justify-between gap-2">
        <SectionTitle>{t("depositStepInstructions")}</SectionTitle>
        {showVideoTab ? (
          <div
            role="tablist"
            className="flex gap-1 rounded-xl border border-border bg-surface-raised p-0.5"
          >
            {(["steps", "video"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={activeTab === tab}
                onClick={() => {
                  haptics.selection();
                  setActiveTab(tab);
                }}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-[10px] font-black transition",
                  activeTab === tab ? "bg-card text-foreground shadow-sm" : "text-muted-foreground",
                )}
              >
                {tab === "steps" ? t("depositGuideStepsTab") : t("depositGuideVideoTab")}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {activeTab === "video" && guideVideoUrl ? (
        <div className="space-y-2.5">
          {youtubeId ? (
            <div className="overflow-hidden rounded-2xl border border-border bg-black aspect-video">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${youtubeId}`}
                title={t("depositGuideVideoTab")}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="h-full w-full"
              />
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              openExternalLink(guideVideoUrl);
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-border bg-surface-raised py-2.5 text-[11px] font-black text-foreground transition hover:border-amber-500/40"
          >
            <PlayCircle className="h-4 w-4 text-rose-500" aria-hidden="true" />
            <span>{t("depositGuideOpenOnYoutube")}</span>
            <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <>
          <ol className="space-y-2">
            {[1, 2, 3].map((step) => (
              <li key={step} className="flex items-start gap-2.5 text-xs text-foreground">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-[10px] font-black text-amber-700 dark:text-amber-300">
                  {step}
                </span>
                <span className="leading-relaxed">{t(`${prefix}${step}`)}</span>
              </li>
            ))}
          </ol>
          {guideVideoUrl ? (
            <button
              type="button"
              onClick={() => {
                haptics.selection();
                setActiveTab("video");
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-border bg-surface-raised py-2.5 text-[11px] font-black text-foreground transition hover:border-amber-500/40"
            >
              <PlayCircle className="h-4 w-4 text-rose-500" aria-hidden="true" />
              {t("depositGuideWatchVideo")}
            </button>
          ) : null}
        </>
      )}
    </div>
  );
}

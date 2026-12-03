"use client";

import { memo, useState } from "react";
import Image from "next/image";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  Maximize2,
  PlayCircle,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/telegram/haptics";
import { openExternalLink } from "@/lib/telegram/telegram-sdk";
import { formatEtb } from "@/lib/utils/money.util";
import { DEPOSIT_MAX, DEPOSIT_MIN, formatLimit, type ValidationError } from "../../domain/wallet-limits";
import type { SmartDepositParseResult } from "../../domain/smart-deposit-parsers";
import { youtubeVideoIdFromUrl } from "../../domain/youtube-video-id";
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

function guideStepImageSrc(provider: PaymentProvider, step: number): string {
  const folder = provider.toLowerCase();
  const ext = provider === "AWASH" ? "png" : "webp";
  return `/images/deposit_guides/${folder}/step_${step}.${ext}`;
}

export const SettlementAccountCard = memo(function SettlementAccountCard({
  providerLabel,
  accounts,
  onShowInstructions,
}: {
  providerLabel: string;
  accounts: Array<{ account: string; receiverName: string }>;
  onShowInstructions?: () => void;
}) {
  const t = useTranslations("walletFlow");

  const copy = async (value: string) => {
    haptics.selection();
    try {
      await navigator.clipboard.writeText(value);
      toast.success(t("depositAccountCopied"));
    } catch {
      toast.error(t("depositClipboardFailed"));
    }
  };

  return (
    <div className={cn(walletCardClass, "space-y-3")}>
      <SectionTitle
        hint={t("depositCopyThenSend")}
        rightSlot={
          onShowInstructions ? (
            <button
              type="button"
              onClick={() => {
                haptics.selection();
                onShowInstructions();
              }}
              aria-label={t("depositShowInstructions")}
              title={t("depositShowInstructions")}
              className="flex shrink-0 items-center gap-1 rounded-xl border border-border bg-surface-raised px-2.5 py-1 text-[11px] font-bold text-foreground transition hover:border-purple-500/40 dark:hover:border-amber-500/40"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t("depositShowInstructions")}</span>
            </button>
          ) : undefined
        }
      >
        {accounts.length > 1 ? t("depositSendToAccounts") : t("depositSendToAccount")}
      </SectionTitle>
      <p className="flex items-start gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] font-bold text-rose-600 dark:text-rose-400">
        <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{t("depositOnlyUseProvider", { provider: providerLabel })}</span>
      </p>
      {accounts.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t("depositNoAccountConfigured")}</p>
      ) : (
        <ul className="space-y-2">
          {accounts.map((entry, idx) => (
            <li
              key={entry.account}
              className="flex items-center justify-between gap-3 rounded-2xl border border-purple-500/25 bg-surface-raised px-3.5 py-2.5 dark:border-amber-500/25"
            >
              <div className="min-w-0">
                {accounts.length > 1 ? (
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {idx === 0 ? t("depositTelebirrAccount1") : t("depositTelebirrAccount2")}
                  </p>
                ) : null}
                <p className="truncate text-sm font-black tabular-nums text-purple-700 dark:text-amber-300">
                  {entry.account}
                </p>
                {entry.receiverName ? (
                  <p className="truncate text-[11px] text-muted-foreground">{entry.receiverName}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => void copy(entry.account)}
                className="flex shrink-0 items-center gap-1.5 rounded-full bg-purple-700 px-3 py-1.5 text-[11px] font-black text-white shadow-sm transition hover:bg-purple-600 active:scale-95 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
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
  const [editing, setEditing] = useState(false);
  const parsed = result?.status === "success" ? result : null;
  const parsedRef = parsed?.transactionRef ?? null;
  const [lastParsedRef, setLastParsedRef] = useState<string | null>(parsedRef);

  // Auto-collapse pasted SMS immediately on successful parse (matches mobile).
  if (parsedRef !== lastParsedRef) {
    setLastParsedRef(parsedRef);
    setEditing(parsedRef === null);
  }
  const expanded = !parsed || editing;

  return (
    <div className="space-y-3">
      {parsed && !expanded ? (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="flex w-full items-center justify-between gap-2.5 rounded-2xl border border-border bg-surface-raised px-3.5 py-2.5 text-left transition hover:border-purple-500/40 dark:hover:border-amber-500/40"
        >
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              {t("depositSmartMessageLabel")}
            </p>
            <p className="truncate text-xs text-muted-foreground">{text.replace(/\s+/g, " ").trim()}</p>
          </div>
          <Edit3 className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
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
            className="text-[11px] font-black text-purple-700 underline underline-offset-2 dark:text-amber-400"
          >
            {t("depositSmartUseRegular")}
          </button>
        </div>
      ) : null}

      {parsed ? (
        <div className="space-y-2.5 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-black text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {t("depositSmartParsedTitle")}
            </p>
            <span className="text-[10px] font-bold text-emerald-700/80 dark:text-emerald-300/80">
              {t("depositSmartParsedReady")}
            </span>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[11px]">
            <dt className="text-muted-foreground">{t("depositReceiptCode")}</dt>
            <dd className="truncate text-right font-mono font-black tabular-nums text-foreground">
              {parsed.transactionRef}
            </dd>
            {parsed.amount ? (
              <>
                <dt className="text-muted-foreground">{t("depositAmount")}</dt>
                <dd className="text-right font-black tabular-nums text-foreground">
                  {formatEtb(Number(parsed.amount))}
                </dd>
              </>
            ) : null}
          </dl>
          <FieldError error={referenceError} />
          {parsed.amount ? (
            <>
              <FieldError error={amountError} />
              {amountError ? (
                <button
                  type="button"
                  onClick={onUseRegular}
                  className="text-[11px] font-black text-purple-700 underline underline-offset-2 dark:text-amber-400"
                >
                  {t("depositSmartUseRegular")}
                </button>
              ) : null}
            </>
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

export function DepositGuide({
  provider,
  guideVideoUrl,
  defaultTab = "steps",
}: {
  provider: PaymentProvider;
  guideVideoUrl?: string | null;
  defaultTab?: "steps" | "video";
}) {
  const t = useTranslations("walletFlow");
  const [tab, setTab] = useState<"steps" | "video">(defaultTab);
  const [zoomedStep, setZoomedStep] = useState<number | null>(null);
  const prefix = GUIDE_STEP_PREFIX[provider];
  const videoId = youtubeVideoIdFromUrl(guideVideoUrl);
  const guideHref = videoId ? `https://www.youtube.com/watch?v=${videoId}` : guideVideoUrl;

  return (
    <div className={cn(walletCardClass, "space-y-3")}>
      <SectionTitle>{t("depositGuideTitle")}</SectionTitle>

      <div role="tablist" className="grid grid-cols-2 gap-1 rounded-2xl border border-border bg-surface-raised p-1">
        {(["steps", "video"] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => {
              haptics.selection();
              setTab(value);
            }}
            className={cn(
              "rounded-xl py-2 text-[11px] font-black transition",
              tab === value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground",
            )}
          >
            {value === "steps" ? t("depositGuideTabSteps") : t("depositGuideTabVideo")}
          </button>
        ))}
      </div>

      {tab === "steps" ? (
        <ol className="space-y-3">
          {[1, 2, 3].map((step) => {
            const imgSrc = guideStepImageSrc(provider, step);
            const label = t(`${prefix}${step}`);
            return (
              <li
                key={step}
                className="space-y-2 rounded-2xl border border-border bg-surface-raised p-3"
              >
                <div className="flex items-start gap-2.5 text-xs text-foreground">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-purple-700 text-[10px] font-black text-white dark:bg-amber-500 dark:text-slate-950">
                    {step}
                  </span>
                  <span className="font-semibold leading-relaxed">{label}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    haptics.selection();
                    setZoomedStep(step);
                  }}
                  aria-label={`${label} — ${t("depositGuideTapToExpand")}`}
                  className="group relative block w-full overflow-hidden rounded-xl border border-border bg-background"
                >
                  <Image
                    src={imgSrc}
                    alt={label}
                    width={600}
                    height={900}
                    unoptimized
                    className="max-h-56 w-full object-contain transition group-hover:scale-[1.01]"
                  />
                  <span className="absolute right-2 bottom-2 flex items-center gap-1 rounded-lg bg-black/70 px-2 py-1 text-[10px] font-bold text-white backdrop-blur-sm">
                    <Maximize2 className="h-3 w-3" aria-hidden="true" />
                    {t("depositGuideTapToExpand")}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="space-y-3">
          {videoId ? (
            <>
              <div className="aspect-video w-full overflow-hidden rounded-2xl border border-border bg-black">
                <iframe
                  title={t("depositGuideTitle")}
                  src={`https://www.youtube-nocookie.com/embed/${videoId}?rel=0`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="h-full w-full border-0"
                />
              </div>
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                {t("depositGuideVideoHint")}
              </p>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-surface-raised p-6 text-center">
              <PlayCircle className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
              <p className="text-xs font-semibold text-muted-foreground">
                {t("depositGuideVideoMissing")}
              </p>
            </div>
          )}

          {guideHref ? (
            <a
              href={guideHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                if (openExternalLink(guideHref)) e.preventDefault();
              }}
              className="flex items-center justify-center gap-1.5 rounded-2xl border border-border bg-surface-raised py-2.5 text-[11px] font-black text-foreground transition hover:border-purple-500/40 dark:hover:border-amber-500/40"
            >
              <PlayCircle className="h-4 w-4 text-rose-500" aria-hidden="true" />
              <span>{t("depositGuideOpenOnYoutube")}</span>
              <ExternalLink className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
            </a>
          ) : null}
        </div>
      )}

      {zoomedStep !== null ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t(`${prefix}${zoomedStep}`)}
          onClick={() => setZoomedStep(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90dvh] w-full max-w-md space-y-2 rounded-3xl border border-border bg-card p-3 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 px-1">
              <p className="text-xs font-bold text-foreground">{t(`${prefix}${zoomedStep}`)}</p>
              <button
                type="button"
                onClick={() => setZoomedStep(null)}
                aria-label={t("dismiss")}
                className="rounded-xl p-1.5 text-muted-foreground hover:bg-surface-raised hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <Image
              src={guideStepImageSrc(provider, zoomedStep)}
              alt={t(`${prefix}${zoomedStep}`)}
              width={900}
              height={1350}
              unoptimized
              className="max-h-[75dvh] w-full rounded-2xl bg-black/5 object-contain"
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

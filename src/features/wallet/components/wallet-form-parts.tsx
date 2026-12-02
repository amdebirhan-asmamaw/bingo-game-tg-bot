"use client";

import { memo, type ReactNode } from "react";
import { AlertCircle, Building2, ChevronRight, Landmark, Smartphone } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/telegram/haptics";
import { filterAmountInput, type ValidationError } from "../domain/wallet-limits";

export const walletCardClass = "rounded-3xl border border-border bg-card p-4 shadow-sm";
export const walletInputClass =
  "mt-1 w-full rounded-xl border border-border bg-surface-raised px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-purple-600 focus:outline-none dark:focus:border-amber-500";

export function FieldError({ error }: { error?: ValidationError | null }) {
  const t = useTranslations("walletFlow");
  if (!error) return null;
  return (
    <p role="alert" className="mt-1 flex items-start gap-1 text-[11px] font-semibold text-rose-500">
      <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{t(error.key, error.values)}</span>
    </p>
  );
}

export function SectionTitle({
  children,
  hint,
  rightSlot,
}: {
  children: ReactNode;
  hint?: ReactNode;
  rightSlot?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0 space-y-0.5">
        <h2 className="text-xs font-black uppercase tracking-wider text-foreground">{children}</h2>
        {hint ? <p className="text-[11px] leading-relaxed text-muted-foreground">{hint}</p> : null}
      </div>
      {rightSlot}
    </div>
  );
}

interface AmountInputProps {
  id: string;
  label: string;
  value: string;
  max: number;
  onChange: (value: string) => void;
  helper?: ReactNode;
  error?: ValidationError | null;
  placeholder?: string;
  rightSlot?: ReactNode;
}

/** Digits with up to 2 decimals; edits above `max` are rejected (matches mobile). */
export const AmountInput = memo(function AmountInput({
  id,
  label,
  value,
  max,
  onChange,
  helper,
  error,
  placeholder,
  rightSlot,
}: AmountInputProps) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-xs font-bold text-foreground">
          {label}
        </label>
        {rightSlot}
      </div>
      <input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(filterAmountInput(e.target.value.trim(), value, max))}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        className={cn(walletInputClass, "tabular-nums", error && "border-rose-500/70")}
      />
      {error ? (
        <FieldError error={error} />
      ) : helper ? (
        <p className="mt-1 text-[11px] text-muted-foreground">{helper}</p>
      ) : null}
    </div>
  );
});

export interface ProviderOption<K extends string> {
  key: K;
  label: string;
  subtitle?: string;
}

interface ProviderChipsProps<K extends string> {
  options: ProviderOption<K>[];
  selected: K | null;
  onSelect: (key: K | null) => void;
  title: string;
  hint: string;
  selectedTitle: string;
  changeLabel: string;
}

function providerIcon(key: string) {
  if (key === "TELEBIRR") return <Smartphone className="h-5 w-5" aria-hidden="true" />;
  if (key === "CBE") return <Landmark className="h-5 w-5" aria-hidden="true" />;
  return <Building2 className="h-5 w-5" aria-hidden="true" />;
}

/**
 * Step 1 provider picker (matches mobile's vertical card picker & selected banner):
 * once picked, only the chosen method is shown with a "Change" action.
 */
export function ProviderChips<K extends string>({
  options,
  selected,
  onSelect,
  title,
  hint,
  selectedTitle,
  changeLabel,
}: ProviderChipsProps<K>) {
  const selectedOption = options.find((o) => o.key === selected);

  if (selectedOption) {
    return (
      <div
        className={cn(
          "flex items-center justify-between gap-3 rounded-3xl border border-purple-500/25 bg-purple-700/10 px-4 py-3 shadow-sm dark:border-amber-500/25 dark:bg-amber-500/10",
        )}
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-purple-700 text-white shadow-sm dark:bg-amber-500 dark:text-slate-950">
            {providerIcon(selectedOption.key)}
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              {selectedTitle}
            </p>
            <p className="truncate text-sm font-black text-foreground">{selectedOption.label}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            haptics.selection();
            onSelect(null);
          }}
          className="shrink-0 rounded-xl border border-border bg-card px-3 py-1.5 text-[11px] font-black text-foreground transition hover:border-purple-500/40 dark:hover:border-amber-500/40"
        >
          {changeLabel}
        </button>
      </div>
    );
  }

  return (
    <div className={cn(walletCardClass, "space-y-3")}>
      <SectionTitle hint={hint}>{title}</SectionTitle>
      <div className="space-y-2">
        {options.map((option) => (
          <button
            key={option.key}
            type="button"
            onClick={() => {
              haptics.selection();
              onSelect(option.key);
            }}
            className="flex w-full items-center justify-between gap-3 rounded-2xl border border-border bg-surface-raised px-3.5 py-3 text-left transition hover:border-purple-500/50 active:scale-[0.99] dark:hover:border-amber-500/50"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-purple-700/10 text-purple-700 dark:bg-amber-500/15 dark:text-amber-400">
                {providerIcon(option.key)}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-black text-foreground">{option.label}</p>
                {option.subtitle ? (
                  <p className="truncate text-[11px] text-muted-foreground">{option.subtitle}</p>
                ) : null}
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  );
}

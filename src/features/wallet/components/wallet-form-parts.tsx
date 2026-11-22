"use client";

import { memo, type ReactNode } from "react";
import { AlertCircle, Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/telegram/haptics";
import { filterAmountInput, type ValidationError } from "../domain/wallet-limits";

export const walletCardClass = "rounded-3xl border border-border bg-card p-4 shadow-sm";
export const walletInputClass =
  "mt-1 w-full rounded-xl border border-border bg-surface-raised px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-amber-500 focus:outline-none";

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

export function SectionTitle({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="space-y-0.5">
      <h2 className="text-xs font-black uppercase tracking-wider text-foreground">{children}</h2>
      {hint ? <p className="text-[11px] leading-relaxed text-muted-foreground">{hint}</p> : null}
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

/** Pick one provider; once picked only that provider is shown with a "Change" action. */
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
      <div className={cn(walletCardClass, "flex items-center justify-between gap-3")}>
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            {selectedTitle}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm font-black text-foreground">
            <Check className="h-4 w-4 text-emerald-500" aria-hidden="true" />
            {selectedOption.label}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            haptics.selection();
            onSelect(null);
          }}
          className="rounded-xl border border-border bg-surface-raised px-3 py-1.5 text-[11px] font-black text-foreground"
        >
          {changeLabel}
        </button>
      </div>
    );
  }

  return (
    <div className={cn(walletCardClass, "space-y-3")}>
      <SectionTitle hint={hint}>{title}</SectionTitle>
      <div className="grid grid-cols-2 gap-2">
        {options.map((option) => (
          <button
            key={option.key}
            type="button"
            onClick={() => {
              haptics.selection();
              onSelect(option.key);
            }}
            className="rounded-2xl border border-border bg-surface-raised py-3 text-xs font-black text-foreground transition active:scale-[0.98] hover:border-amber-500/60"
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

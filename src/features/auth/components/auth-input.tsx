"use client";

import React, { useState, useId } from "react";
import { cn } from "@/lib/utils";
import { Eye, EyeOff } from "lucide-react";

export interface AuthInputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  helperText?: string;
  icon?: React.ReactNode;
  isPassword?: boolean;
}

export const AuthInput = React.forwardRef<HTMLInputElement, AuthInputProps>(
  (
    {
      label,
      error,
      helperText,
      icon,
      isPassword = false,
      type = "text",
      className,
      disabled,
      ...props
    },
    ref,
  ) => {
    const id = useId();
    const [showPassword, setShowPassword] = useState(false);

    const resolvedType = isPassword
      ? showPassword
        ? "text"
        : "password"
      : type;

    return (
      <div className="w-full space-y-1.5 text-left">
        <label
          htmlFor={id}
          className="block text-xs font-bold tracking-tight text-foreground"
        >
          {label}
        </label>

        <div className="relative flex items-center">
          {icon && (
            <div className="pointer-events-none absolute left-3.5 flex items-center justify-center text-muted-foreground">
              {icon}
            </div>
          )}

          <input
            id={id}
            ref={ref}
            type={resolvedType}
            disabled={disabled}
            className={cn(
              "w-full rounded-2xl border border-border bg-surface-raised px-4 py-3 text-sm font-medium text-foreground transition-all duration-150",
              "placeholder:text-muted-foreground/60",
              "focus:border-purple-600 focus:bg-card focus:outline-none focus:ring-2 focus:ring-purple-600/20 dark:focus:border-amber-500 dark:focus:ring-amber-500/20",
              "disabled:cursor-not-allowed disabled:opacity-50",
              icon && "pl-11",
              isPassword && "pr-11",
              error && "border-rose-500 focus:border-rose-500 focus:ring-rose-500/20",
              className,
            )}
            {...props}
          />

          {isPassword && (
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setShowPassword((prev) => !prev)}
              disabled={disabled}
              className="absolute right-3.5 flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition hover:text-foreground active:scale-95 disabled:pointer-events-none"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        {error ? (
          <p className="text-[11px] font-semibold text-rose-500 transition-opacity">
            {error}
          </p>
        ) : helperText ? (
          <p className="text-[11px] text-muted-foreground">{helperText}</p>
        ) : null}
      </div>
    );
  },
);

AuthInput.displayName = "AuthInput";

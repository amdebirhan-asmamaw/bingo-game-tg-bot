"use client";

import * as React from "react";
import RPNInput, { type Value } from "react-phone-number-input";
import "react-phone-number-input/style.css";

import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";

export interface PhoneInputProps
  extends Omit<React.ComponentProps<"input">, "onChange" | "value"> {
  value?: string;
  onChange?: any;
  defaultCountry?: any;
}

const PhoneInput = React.forwardRef<HTMLInputElement, PhoneInputProps>(
  (
    {
      className,
      onChange,
      value = "",
      defaultCountry = "US",
      disabled,
      name,
      ...props
    },
    ref,
  ) => {
    const handleChange = React.useCallback(
      (val?: Value) => {
        if (!onChange) return;
        const stringVal = val || "";
        const syntheticEvent = {
          target: { name, value: stringVal },
          currentTarget: { name, value: stringVal },
        };
        onChange(syntheticEvent);
      },
      [name, onChange],
    );

    return (
      <div className={cn("relative flex items-center w-full", className)}>
        <RPNInput
          name={name}
          ref={ref as any}
          defaultCountry={defaultCountry}
          value={(value || undefined) as Value}
          onChange={handleChange}
          disabled={disabled}
          className="flex items-center gap-2 w-full [&_.PhoneInputCountry]:flex [&_.PhoneInputCountry]:items-center [&_.PhoneInputCountry]:gap-1 [&_.PhoneInputCountry]:px-2 [&_.PhoneInputCountry]:py-1.5 [&_.PhoneInputCountry]:rounded-xs [&_.PhoneInputCountry]:border [&_.PhoneInputCountry]:border-input [&_.PhoneInputCountry]:bg-transparent [&_.PhoneInputCountry]:hover:bg-muted/50 [&_.PhoneInputCountrySelect]:cursor-pointer [&_.PhoneInputCountryIcon]:size-4 [&_.PhoneInputCountryIcon--square]:size-4"
          inputComponent={Input}
          {...props}
        />
      </div>
    );
  },
);
PhoneInput.displayName = "PhoneInput";

export { PhoneInput };

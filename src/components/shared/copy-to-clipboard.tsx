"use client";

import { useState } from "react";
import { toast } from "sonner";
import { CopyIcon, CheckIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface CopyToClipboardProps {
  /** The actual text value to copy to clipboard */
  value: string;
  /** Optional text to display next to the copy button */
  text?: string;
  /** Custom class name for the wrapper */
  className?: string;
  /** Success message to show in the toast */
  successMessage?: string;
  /** Button variant */
  variant?: "ghost" | "outline" | "default" | "secondary";
  /** Button size */
  size?: "default" | "sm" | "lg" | "icon";
}

export function CopyToClipboard({
  value,
  text,
  className,
  successMessage = "Copied to clipboard",
  variant = "ghost",
  size = "icon",
}: CopyToClipboardProps) {
  const [hasCopied, setHasCopied] = useState(false);

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setHasCopied(true);
      toast.success(successMessage);
      
      setTimeout(() => {
        setHasCopied(false);
      }, 2000);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not copy to the clipboard",
      );
    }
  };

  return (
    <div className={cn("flex items-center gap-2", className)}>
      {text && <span className="font-mono text-sm tracking-wide">{text}</span>}
      <Button
        variant={variant}
        size={size}
        className={cn(
          "text-muted-foreground hover:text-foreground",
          size === "icon" && "h-6 w-6"
        )}
        onClick={onCopy}
        title="Copy to clipboard"
      >
        {hasCopied ? (
          <CheckIcon className="h-3.5 w-3.5 text-success" />
        ) : (
          <CopyIcon className="h-3.5 w-3.5" />
        )}
        <span className="sr-only">Copy to clipboard</span>
      </Button>
    </div>
  );
}

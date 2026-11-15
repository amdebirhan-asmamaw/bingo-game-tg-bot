import { AlertCircle } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type ErrorStateProps = {
  action?: ReactNode;
  description?: ReactNode;
  title?: ReactNode;
  fullPage?: boolean;
  className?: string;
};

export function ErrorState({
  action,
  description = "Please try again. If the problem continues, contact support.",
  title = "Something went wrong",
  fullPage = false,
  className,
}: ErrorStateProps) {
  const content = (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center text-center",
        fullPage
          ? "w-full max-w-md rounded-sm border border-border/80 bg-card p-8 shadow-xs animate-in fade-in-50 zoom-in-95 duration-200"
          : "min-h-56 w-full rounded-sm border border-border/80 bg-card p-8 shadow-xs",
        className
      )}
    >
      <div className="mb-3.5 grid size-10 place-items-center rounded-xs border border-destructive/20 bg-destructive/10 text-destructive shadow-xs">
        <AlertCircle aria-hidden="true" className="size-5" />
      </div>
      <h2 className="text-sm font-semibold tracking-tight text-foreground">
        {title}
      </h2>
      <p className="mt-1.5 max-w-xs text-xs text-muted-foreground leading-relaxed">
        {description}
      </p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );

  if (fullPage) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center p-4 bg-muted/20">
        {content}
      </div>
    );
  }

  return content;
}

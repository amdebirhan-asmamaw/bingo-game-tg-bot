import { Inbox } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type EmptyStateProps = {
  action?: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  title: ReactNode;
  fullPage?: boolean;
  className?: string;
};

export function EmptyState({
  action,
  description,
  icon = <Inbox aria-hidden="true" className="size-4.5 text-muted-foreground" />,
  title,
  fullPage = false,
  className,
}: EmptyStateProps) {
  const content = (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-sm border border-dashed border-border/80 bg-card/60 p-8 text-center shadow-xs",
        fullPage ? "w-full max-w-md p-8" : "min-h-56 w-full",
        className
      )}
    >
      <div className="mb-3.5 grid size-10 place-items-center rounded-xs border border-border/80 bg-muted/40 text-muted-foreground shadow-xs">
        {icon}
      </div>
      <h2 className="text-sm font-semibold tracking-tight text-foreground">
        {title}
      </h2>
      {description ? (
        <p className="mt-1.5 max-w-xs text-xs text-muted-foreground leading-relaxed">
          {description}
        </p>
      ) : null}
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

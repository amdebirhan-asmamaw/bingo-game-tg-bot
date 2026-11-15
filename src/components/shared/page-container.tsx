import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

export function PageContainer({
  className,
  ...props
}: ComponentProps<"main">) {
  return (
    <main
      className={cn("mx-auto w-full max-w-screen-2xl flex-1 p-4 sm:p-6 lg:p-8", className)}
      {...props}
    />
  );
}

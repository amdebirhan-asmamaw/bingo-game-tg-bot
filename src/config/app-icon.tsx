"use client";

import Image from "next/image";
import type { ComponentProps } from "react";
import { appConfig } from "./app-config";

export function AppIcon({
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  weight, // absorb the Phosphor-specific prop so it doesn't get passed to the div
  className,
  ...props
}: ComponentProps<"div"> & { weight?: string }) {
  return (
    <div className={className} {...props}>
      <Image
        src="/app-logo.png"
        alt={`${appConfig.name} Logo`}
        width={32}
        height={32}
        className="w-full h-auto object-contain"
        priority
        unoptimized
      />
    </div>
  );
}

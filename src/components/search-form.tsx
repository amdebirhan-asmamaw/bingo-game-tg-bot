"use client";

import { Search } from "lucide-react";
import type { ComponentProps, FormEvent } from "react";

import { SidebarInput } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

export function SearchForm({ className, ...props }: ComponentProps<"form">) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
  }

  return (
    <form
      role="search"
      className={cn("relative", className)}
      onSubmit={handleSubmit}
      {...props}
    >
      <label htmlFor="sidebar-search" className="sr-only">
        Search workspace
      </label>
      <Search
        aria-hidden="true"
        className="absolute left-2.5 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <SidebarInput
        id="sidebar-search"
        type="search"
        placeholder="Search workspace..."
        className="pl-8"
      />
    </form>
  );
}

"use client";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { buttonVariants } from "@/components/ui/button";
import { ClockIcon } from "@phosphor-icons/react";
import { formatTableDateTime } from "@/lib/utils/date.util";
import { cn } from "@/lib/utils";

interface User {
  id: string;
  firstName: string;
  fatherName?: string | null;
}

interface RecordHistoryProps {
  createdAt?: string | null;
  createdBy?: User | null;
  updatedAt?: string | null;
  updatedBy?: User | null;
}

export function RecordHistory({
  createdAt,
  createdBy,
  updatedAt,
  updatedBy,
}: RecordHistoryProps) {
  if (!createdAt && !updatedAt) return null;

  return (
    <Popover>
      <PopoverTrigger
        className={cn(
          buttonVariants({ variant: "ghost", size: "icon" }),
          "h-6 w-6 ml-1 text-muted-foreground hover:text-foreground rounded-full",
        )}
      >
        <ClockIcon className="size-4" />
        <span className="sr-only">View history</span>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-4" align="end">
        <div className="space-y-4">
          <h4 className="font-medium text-sm border-b pb-2">Record History</h4>
          <div className="grid gap-4 text-sm">
            {createdAt && (
              <div className="grid grid-cols-[70px_1fr] items-start gap-2">
                <span className="font-medium text-muted-foreground">
                  Created
                </span>
                <div className="flex flex-col gap-0.5">
                  <span className="text-foreground font-medium">
                    {formatTableDateTime(createdAt)}
                  </span>
                  {createdBy && (
                    <span className="text-muted-foreground">
                      by {createdBy.firstName} {createdBy.fatherName || ""}
                    </span>
                  )}
                </div>
              </div>
            )}
            {updatedAt && (
              <div className="grid grid-cols-[70px_1fr] items-start gap-2">
                <span className="font-medium text-muted-foreground">
                  Updated
                </span>
                <div className="flex flex-col gap-0.5">
                  <span className="text-foreground font-medium">
                    {formatTableDateTime(updatedAt)}
                  </span>
                  {updatedBy && (
                    <span className="text-muted-foreground">
                      by {updatedBy.firstName} {updatedBy.fatherName || ""}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

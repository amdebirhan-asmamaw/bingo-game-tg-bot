import Link from "next/link";
import { MoveLeft, Home } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-background">
      {/* Dynamic Background Effects */}
      {/* <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-1/4 -right-1/4 h-[50vw] w-[50vw] rounded-full bg-primary/5 blur-[120px]" />
        <div className="absolute -bottom-1/4 -left-1/4 h-[50vw] w-[50vw] rounded-full bg-primary/10 blur-[120px]" />
      </div> */}

      <div className="relative z-10 flex flex-col items-center text-center px-4 max-w-2xl">
        {/* Animated 404 Text */}
        <div className="relative mb-8 select-none">
          <h1 className="text-[12rem] md:text-[16rem] font-bold tracking-tighter text-transparent bg-clip-text bg-linear-to-b from-foreground to-foreground/20 leading-none drop-shadow-sm">
            404
          </h1>
          <div className="absolute inset-0 bg-linear-to-b from-transparent to-background/80" />
        </div>

        {/* Content */}
        <div className="space-y-6 -mt-16 md:-mt-24 bg-background/50 backdrop-blur-xl p-8 rounded-sm border border-border/50 shadow-2xl">
          <div className="space-y-2">
            <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-foreground">
              Lost in the void
            </h2>
            <p className="text-muted-foreground text-base md:text-lg max-w-md mx-auto">
              We couldn&apos;t find the page you&apos;re looking for. It might
              have been moved, deleted, or never existed in the first place.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-4">
            <Link
              href="/"
              className={buttonVariants({
                size: "lg",
                className:
                  "rounded-full w-full sm:w-auto h-12 px-8 font-medium shadow-lg hover:shadow-primary/25 transition-all duration-300 group",
              })}
            >
              <Home className="mr-2 h-4 w-4 group-hover:scale-110 transition-transform" />
              Back to Dashboard
            </Link>

            <Link
              href="javascript:history.back()"
              className={buttonVariants({
                variant: "outline",
                size: "lg",
                className:
                  "rounded-full w-full sm:w-auto h-12 px-8 font-medium border-border/50 hover:bg-accent/50 transition-colors",
              })}
            >
              <MoveLeft className="mr-2 h-4 w-4" />
              Go Back
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

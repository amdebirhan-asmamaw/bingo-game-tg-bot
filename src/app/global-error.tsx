"use client";

import "./globals.css";

export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="en">
      <body className="grid min-h-screen place-items-center bg-background p-6 text-foreground">
        <div className="max-w-md text-center">
          <h1 className="text-2xl font-semibold">The application could not load</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Try reloading this part of the application.
          </p>
          <button
            type="button"
            onClick={reset}
            className="mt-6 h-9 rounded-sm bg-primary px-4 text-sm font-medium text-primary-foreground"
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}

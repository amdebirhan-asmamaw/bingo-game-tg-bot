"use client";

import { useEffect } from "react";

import { env } from "@/lib/env";

export function InspectGuard() {
  useEffect(() => {
    if (!env.disableInspect) {
      return;
    }

    // 1. Disable context menu (right-click) to prevent "Inspect" / "Inspect element"
    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      return false;
    };

    // 2. Disable devtools shortcuts and view-source
    const handleKeyDown = (e: KeyboardEvent) => {
      const isModifier = e.ctrlKey || e.metaKey;
      const isAltOrShift = e.shiftKey || e.altKey;
      const key = e.key.toUpperCase();

      // F12 key
      if (e.key === "F12") {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }

      // DevTools combinations: Ctrl+Shift+I/J/C/K, Cmd+Option+I/J/C/K
      if (
        isModifier &&
        isAltOrShift &&
        (key === "I" || key === "J" || key === "C" || key === "K")
      ) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }

      // View Source: Ctrl+U / Cmd+Option+U / Cmd+U
      if (isModifier && key === "U") {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }

      // Save Page: Ctrl+S / Cmd+S
      if (isModifier && key === "S") {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
    };

    // 3. Suppress console logging methods
    const originalConsole = {
      log: console.log,
      info: console.info,
      warn: console.warn,
      debug: console.debug,
      table: console.table,
      dir: console.dir,
    };

    const noop = () => {};
    console.log = noop;
    console.info = noop;
    console.warn = noop;
    console.debug = noop;
    console.table = noop;
    console.dir = noop;

    // 4. Anti-debugging trap when devtools is forced open via browser menu
    const debuggerInterval = window.setInterval(() => {
      try {
        const runDebugger = new Function("debugger");
        runDebugger();
      } catch {
        // Ignored if CSP restricts dynamic functions
      }
    }, 1000);

    // Register capture event listeners
    window.addEventListener("contextmenu", handleContextMenu, { capture: true });
    window.addEventListener("keydown", handleKeyDown, { capture: true });

    return () => {
      window.removeEventListener("contextmenu", handleContextMenu, { capture: true });
      window.removeEventListener("keydown", handleKeyDown, { capture: true });

      clearInterval(debuggerInterval);

      console.log = originalConsole.log;
      console.info = originalConsole.info;
      console.warn = originalConsole.warn;
      console.debug = originalConsole.debug;
      console.table = originalConsole.table;
      console.dir = originalConsole.dir;
    };
  }, []);

  return null;
}

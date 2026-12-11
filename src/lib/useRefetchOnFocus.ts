"use client";

import { useEffect } from "react";

/**
 * Re-runs `load` whenever the tab becomes visible / regains focus, so a page
 * left open (e.g. a department queue) picks up changes made elsewhere, such as
 * a Muddat moved on the dashboard Gantt chart, without a manual reload.
 */
export function useRefetchOnFocus(load: () => unknown) {
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);
}

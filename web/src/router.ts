import { useSyncExternalStore } from "react";

/** Hash routing so GitHub Pages never needs server rewrites. */
function current(): string {
  const h = window.location.hash.replace(/^#/, "");
  return h.startsWith("/") ? h : "/today";
}

export function useRoute(): string {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener("hashchange", cb);
      return () => window.removeEventListener("hashchange", cb);
    },
    current,
  );
}

export function navigate(path: string) {
  if (current() !== path) window.location.hash = path;
}

export function back(fallback: string) {
  if (window.history.length > 1) window.history.back();
  else navigate(fallback);
}

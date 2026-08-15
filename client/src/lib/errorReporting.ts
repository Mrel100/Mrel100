type ClientErrorCategory = "window_error" | "unhandled_promise" | "react_boundary" | "network_failure";

function currentRoute() {
  return window.location.pathname.replace(/[^a-zA-Z0-9/_-]/g, "").slice(0, 180) || "/";
}

/** Sends only a categorical production reliability signal—never content, stacks, URLs with queries, or identities. */
export function reportClientError(category: ClientErrorCategory) {
  if (!import.meta.env.PROD || typeof window === "undefined") return;
  void fetch("/api/client-errors", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ category, route: currentRoute() }),
    credentials: "omit",
    keepalive: true,
  }).catch(() => undefined);
}

export function installProductionErrorReporting() {
  if (!import.meta.env.PROD || typeof window === "undefined") return;
  window.addEventListener("error", () => reportClientError("window_error"));
  window.addEventListener("unhandledrejection", () => reportClientError("unhandled_promise"));
}

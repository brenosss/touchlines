// Best-effort product analytics. PostHog is initialised only when the backend
// reports it is configured (POSTHOG_KEY set). posthog-js is lazy-loaded so it
// never ships in the initial bundle when analytics is disabled, and any failure
// here must never break the app.

let started = false;

interface PublicConfig {
  posthog?: { key: string; host: string } | null;
}

export async function initAnalytics(): Promise<void> {
  if (started) return;
  started = true;

  try {
    const res = await fetch("/api/config");
    if (!res.ok) return;

    const cfg = (await res.json()) as PublicConfig;
    if (!cfg.posthog?.key) return;

    const { default: posthog } = await import("posthog-js");
    posthog.init(cfg.posthog.key, {
      api_host: cfg.posthog.host,
      capture_pageview: true,
      person_profiles: "identified_only",
    });
  } catch {
    // analytics is non-critical — swallow everything
  }
}

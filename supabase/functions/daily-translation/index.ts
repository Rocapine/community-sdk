// Daily translation sweep: back-fills the history after installation and
// catches every item translate-one missed (API outage, secret set later, a
// locale added to COMMUNITY_TRANSLATION_LOCALES). Each invocation runs a
// bounded time budget at limited concurrency, then self-chains (POSTs itself)
// to keep going until the backlog is drained or MAX_CHAIN is hit. Quiet
// unless something failed.

import { adminClient, fetchAllRows, json } from "../_shared/client.ts";
import {
  ensureTranslations,
  groupsMissingLocales,
  runPool,
  TARGET_LOCALES,
} from "../_shared/translation.ts";
import { postToSlack } from "../_shared/slack.ts";

const supabase = adminClient();
// COMMUNITY_TRANSLATION_SWEEP_BATCH: optional test/cost knob (a small value
// forces chaining on a small backlog).
const MAX_ITEMS_PER_KIND = Math.max(
  1,
  Number(Deno.env.get("COMMUNITY_TRANSLATION_SWEEP_BATCH")) || 250,
);
// COMMUNITY_TRANSLATION_SWEEP_DAYS: how far back the daily sweep looks for
// misses (default 30). The lookup probes every visible item in the window, so
// the whole history would hit the statement timeout once nearly everything is
// translated. 0 = the whole history; a run can also ask for it with
// {"maxAgeDays": 0} in its body (first backfill, a locale added later).
const envDays = Number(Deno.env.get("COMMUNITY_TRANSLATION_SWEEP_DAYS") || NaN);
const DEFAULT_MAX_AGE_DAYS = Number.isFinite(envDays) ? Math.trunc(envDays) : 30;
const CONCURRENCY = 4;
const TIME_BUDGET_MS = 60_000;
const MAX_CHAIN = 200;

/** Visible groups missing a target locale (a hidden group edited by an admin, a failed call). */
async function groupIdsMissing(): Promise<string[] | null> {
  const probe = await supabase.from("groups").select("conversation_id").limit(1);
  // No groups module: nothing to sweep.
  if (probe.error)
    return probe.error.code === "42P01" || probe.error.code === "PGRST205" ? [] : null;
  const groups = await fetchAllRows<{ conversation_id: string }>((from, to) =>
    supabase
      .from("groups")
      .select("conversation_id")
      .eq("status", "visible")
      .not("name", "is", null)
      .order("conversation_id")
      .range(from, to),
  );
  const rows = await fetchAllRows<{ group_id: string; locale: string }>((from, to) =>
    supabase
      .from("group_translations")
      .select("group_id, locale")
      .order("group_id")
      .order("locale")
      .range(from, to),
  );
  return groupsMissingLocales(
    groups.map((g) => g.conversation_id),
    rows,
    TARGET_LOCALES,
  ).slice(0, MAX_ITEMS_PER_KIND);
}

type SweepResult = { done: number; failed: number; remaining: number; lookupError?: string };

async function sweep(
  kind: "post" | "comment" | "group",
  maxAgeDays: number,
  withinBudget: () => boolean,
): Promise<SweepResult> {
  let ids: string[];
  if (kind === "group") {
    const found = await groupIdsMissing();
    if (!found) {
      console.error("group translation sweep lookup failed");
      return { done: 0, failed: 0, remaining: 0, lookupError: "group lookup failed" };
    }
    ids = found;
  } else {
    const { data, error } = await supabase.rpc("items_missing_translations", {
      kind,
      target_locales: TARGET_LOCALES,
      max_items: MAX_ITEMS_PER_KIND,
      max_age_days: maxAgeDays,
    });
    if (error) {
      console.error("items_missing_translations failed", kind, error.message);
      return { done: 0, failed: 0, remaining: 0, lookupError: error.message };
    }
    ids = ((data ?? []) as { id: string }[]).map((row) => row.id);
  }
  const { results, processed } = await runPool(
    ids,
    CONCURRENCY,
    (id) => ensureTranslations(supabase, kind, id),
    withinBudget,
  );
  const done = results.filter((r) => r !== null).length;
  const failed = processed - done;
  const remaining = Math.max(ids.length - processed, ids.length === MAX_ITEMS_PER_KIND ? 1 : 0);
  return { done, failed, remaining };
}

Deno.serve(async (req) => {
  if (TARGET_LOCALES.length === 0) {
    return json({
      posts: 0,
      comments: 0,
      failed: 0,
      note: "COMMUNITY_TRANSLATION_LOCALES not set",
    });
  }
  const started = Date.now();
  const withinBudget = () => Date.now() - started < TIME_BUDGET_MS;
  const body = await req.json().catch(() => ({}));
  const requested = Number(body?.maxAgeDays ?? NaN);
  const maxAgeDays = Number.isFinite(requested) ? Math.trunc(requested) : DEFAULT_MAX_AGE_DAYS;

  const posts = await sweep("post", maxAgeDays, withinBudget);
  const comments = await sweep("comment", maxAgeDays, withinBudget);
  const groups = await sweep("group", maxAgeDays, withinBudget);
  const done = posts.done + comments.done + groups.done;
  const failed = posts.failed + comments.failed + groups.failed;
  const remaining = posts.remaining + comments.remaining + groups.remaining;

  // The endpoint only needs the public anon key, so the caller controls this
  // header: clamp to a non-negative integer so a malicious/garbage value (a
  // large negative number, NaN, -Infinity) can't bypass MAX_CHAIN.
  const depth = Math.max(0, Math.trunc(Number(req.headers.get("x-community-chain"))) || 0);
  let chained = false;
  // Why no chain was started, reported to Slack when items remain.
  let chainFailure = done > 0 ? "depth cap" : "no progress this run";
  if (remaining > 0 && done > 0 && depth < MAX_CHAIN) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2_000);
    try {
      const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/daily-translation`, {
        method: "POST",
        headers: {
          // Forward the caller's own JWT (cron/pg_net sends the anon key the CLI
          // substituted, which passes verify_jwt); the platform's SUPABASE_ANON_KEY
          // env may be a publishable sb_ key that verify_jwt rejects.
          Authorization:
            req.headers.get("authorization") ?? `Bearer ${Deno.env.get("SUPABASE_ANON_KEY")}`,
          "Content-Type": "application/json",
          "x-community-chain": String(depth + 1),
        },
        body: JSON.stringify({ maxAgeDays }),
        signal: controller.signal,
      });
      chained = res.ok;
      if (!res.ok) chainFailure = `chain request failed (${res.status})`;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        // We stopped waiting after 2s; the request was already sent and the
        // chained run continues server-side regardless of our response.
        chained = true;
      } else {
        chainFailure = "chain request failed";
      }
    } finally {
      clearTimeout(timeout);
    }
  }

  // A failed lookup retries nothing at all, so it always reports (a timeout
  // here once left an outage's gaps untranslated for days without a word).
  const lookupErrors = (
    [
      ["posts", posts],
      ["comments", comments],
      ["groups", groups],
    ] as const
  ).flatMap(([name, r]) => (r.lookupError ? [`${name}: ${r.lookupError}`] : []));
  if (lookupErrors.length > 0) {
    await postToSlack({
      text: `Daily translation: ERROR, the lookup of untranslated items failed, so those kinds were not retried (${lookupErrors.join("; ")}). Check the items_missing_translations RPC.`,
    });
  }
  // Only the last link of a chain reports: an item that always fails would
  // otherwise post a warning on every one of up to 200 chained links.
  if (failed > 0 && !chained) {
    await postToSlack({
      text: `Daily translation: WARNING, ${failed} item(s) failed to translate (${posts.done} posts and ${comments.done} comments done, ${remaining} remaining); they will be retried by the next sweep.`,
    });
  }
  if (remaining > 0 && !chained) {
    await postToSlack({
      text: `Translation sweep stopped with ${remaining} items remaining (chain not started: ${chainFailure}); the daily cron continues tomorrow.`,
    });
  }
  return json({
    posts: posts.done,
    comments: comments.done,
    groups: groups.done,
    failed,
    remaining,
    lookupErrors,
    chained,
    depth,
  });
});

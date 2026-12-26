// The address of your own online dashboard. Empty until npm run setup has created one.
export const dashboard = () =>
  (process.env.LAUNCHBASE_URL || "").replace(/\/+$/, "");
export const enabled = () => !!process.env.LAUNCHBASE_READ;
export async function cloud(operation, ids, since = 0, after = 0) {
  const {
    SUPABASE_URL: url,
    SUPABASE_PUBLISHABLE_KEY: key,
    LAUNCHBASE_READ: token,
  } = process.env;
  if (!enabled()) return [];
  if (
    !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) ||
    !key?.startsWith("sb_publishable_")
  )
    throw Error("Check Supabase settings");
  const r = await fetch(url + "/rest/v1/rpc/launchbase_dashboard", {
    method: "POST",
    redirect: "manual",
    signal: AbortSignal.timeout(15000),
    headers: { "content-type": "application/json", apikey: key },
    body: JSON.stringify({
      token,
      operation,
      ids,
      since_ts: new Date(since).toISOString(),
      after_seq: after,
    }),
  });
  if (!r.ok) throw Error("Supabase request failed (" + r.status + ")");
  return r.json();
}
export async function cloudEvents(ids, n) {
  const since = (Math.floor(Date.now() / 86400000) - 2 * n + 1) * 86400000;
  const results = [];
  while (ids.length) {
    const batch = await cloud("report", ids, since, results.at(-1)?.seq || 0);
    results.push(...batch);
    if (batch.length < 2000) break;
  }
  return results;
}

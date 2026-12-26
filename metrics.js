export const day = 86400000,
  fmt = (v) => v.toLocaleString("en-US"),
  pct = (a, b) => (b ? +((100 * a) / b).toFixed(1) : 0);
// A click on the button that matters most: a store, GitHub, a download or a marked link.
export const isMain = (e) => e.action === "play" || e.action === "cta";
export function decode(e) {
  const [tag, name, device, browser, campaign] = String(
    e.source || "Direct",
  ).split("|");
  if (tag === "v3" && e.action === "view") {
    const [, pageID, device, browser, country, source, medium, campaign] =
      e.source.split("|");
    return {
      ...e,
      pageID,
      device,
      browser,
      country,
      source: source || "Direct",
      medium,
      campaign,
    };
  }
  if (tag === "j3") {
    const [, pageID, t, a, s, d, kind, label, to] = e.source.split("|");
    const elapsed = Math.max(0, Math.min(86400000, +t || 0));
    const active = Math.min(elapsed, Math.max(0, +a || 0));
    const action =
      e.action === "link" &&
      /^(goal|cta|click|scroll25|scroll75|scroll100|time|hidden|resume|leave|video|referrer)$/.test(
        kind,
      )
        ? kind
        : e.action;
    return {
      ...e,
      source: "",
      pageID,
      action,
      label,
      to: to || (action === "play" ? "Google Play" : undefined),
      elapsed,
      active,
      scrollMs: Math.min(active, Math.max(0, +s || 0)),
      depth: Math.max(0, Math.min(100, +d || 0)),
    };
  }
  if (tag === "v2" && e.action === "view")
    return { ...e, source: name, device, browser, campaign };
  if (e.action === "link" && ["goal", "click"].includes(tag))
    return { ...e, action: tag, label: name };
  return e;
}
export function stats(events) {
  const users = new Set(),
    converted = new Set(),
    sessions = new Map();
  let views = 0,
    play = 0,
    main = 0,
    goals = 0,
    clicks = 0;
  for (const e of events) {
    const uid = e.app + ":" + e.visitor,
      k = uid + ":" + e.session;
    if (!sessions.has(k)) sessions.set(k, []);
    sessions.get(k).push(e);
    if (e.action === "view") {
      views++;
      users.add(uid);
    }
    if (e.action === "play") play++;
    if (isMain(e)) main++;
    if (isMain(e) || e.action === "goal") {
      converted.add(uid);
      goals++;
    }
    if (
      ["click", "link", "play", "cta", "features", "gallery"].includes(e.action)
    )
      clicks++;
  }
  const paths = [...sessions.values()]
    .filter((s) => s.some((e) => e.action === "view"))
    .sort((a, b) => Date.parse(b.at(-1).ts) - Date.parse(a.at(-1).ts));
  const visits = paths.length,
    returning = new Map();
  for (const s of paths) {
    const k = s[0].app + ":" + s[0].visitor;
    returning.set(k, (returning.get(k) || 0) + 1);
  }
  const count = users.size,
    rate = pct([...converted].filter((x) => users.has(x)).length, count);
  return {
    current: events,
    visitors: count,
    views,
    visits,
    goals,
    rate,
    clicks,
    play,
    main,
    paths,
    repeat: [...returning.values()].filter((x) => x > 1).length,
    bounce: pct(
      paths.filter((s) => s.filter((e) => e.action === "view").length === 1)
        .length,
      visits,
    ),
    depth: visits ? +(views / visits).toFixed(2) : 0,
    deep: pct(
      paths.filter((s) => s.some((e) => e.action === "scroll90")).length,
      visits,
    ),
  };
}
export function report(events, days, now = Date.now()) {
  const start = (Math.floor(now / day) - days + 1) * day;
  const buckets = Array.from({ length: days }, () => []),
    current = [],
    prev = [];
  for (const e of events) {
    const i = Math.floor((Date.parse(e.ts) - start) / day);
    if (i < 0 && i >= -days) prev.push(e);
    if (buckets[i]) {
      current.push(e);
      buckets[i].push(e);
    }
  }
  return {
    current,
    prior: stats(prev),
    ...stats(current),
    series: buckets.map((b, i) => ({
      ...stats(b),
      date: new Date(start + i * day).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      }),
    })),
  };
}
export function rank(values) {
  const m = new Map();
  for (const x of values) if (x) m.set(x, (m.get(x) || 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]);
}

export function journey(session) {
  const pages = new Map();
  for (const e of session) {
    if (!e.pageID) continue;
    const p = pages.get(e.pageID) || {
      active: 0,
      scroll: 0,
      depth: 0,
      measured: false,
    };
    if (e.active != null) {
      p.measured = true;
      p.active = Math.max(p.active, e.active);
      p.scroll = Math.max(p.scroll, e.scrollMs);
      p.depth = Math.max(p.depth, e.depth);
    }
    if (e.action === "view") p.start = Date.parse(e.ts);
    pages.set(e.pageID, p);
  }
  const list = [...pages.values()].filter((p) => p.measured);
  const time = (e) =>
    e.pageID && e.elapsed != null && pages.get(e.pageID)?.start
      ? pages.get(e.pageID).start + e.elapsed
      : Date.parse(e.ts);
  const steps = session
    .filter((e) => !["time", "referrer"].includes(e.action))
    .map((e) => ({ ...e, at: time(e) }))
    .sort((a, b) => a.at - b.at);
  const entry = steps.find((e) => e.action === "view");
  return {
    entry,
    steps,
    measured: list.length > 0,
    active: list.reduce((n, p) => n + p.active, 0),
    scroll: list.reduce((n, p) => n + p.scroll, 0),
    depth: Math.max(0, ...list.map((p) => p.depth)),
    pages,
    referrer: session.find((e) => e.action === "referrer")?.label,
  };
}

// One visit as the pages a person opened, how long they stayed and what they clicked there.
export function visit(session) {
  const j = journey(session),
    pages = [],
    byID = new Map();
  for (const e of j.steps.filter((e) => e.action === "view")) {
    const t = j.pages.get(e.pageID);
    let p = pages.at(-1);
    // A reload continues the same step.
    if (p?.path !== e.path) {
      p = { path: e.path, active: null, depth: 0, at: e.at, actions: [] };
      pages.push(p);
    }
    if (t?.measured) {
      p.active = (p.active || 0) + t.active;
      p.depth = Math.max(p.depth, t.depth);
    }
    if (e.pageID) byID.set(e.pageID, p);
  }
  const page = (e) =>
    byID.get(e.pageID) || pages.findLast((p) => p.at <= e.at) || pages[0];
  const actions = [];
  let looked = pages[1]?.at ?? Infinity,
    clicked = Infinity;
  for (const e of j.steps) {
    const depth = +/^scroll(\d+)$/.exec(e.action)?.[1] || 0;
    if (depth) {
      page(e).depth = Math.max(page(e).depth, depth);
      if (depth >= 50) looked = Math.min(looked, e.at);
    }
    if (["link", "features", "gallery"].includes(e.action)) e.action = "click";
    if (isMain(e) || ["goal", "click", "video"].includes(e.action)) {
      page(e).actions.push(e);
      actions.push(e);
      looked = Math.min(looked, e.at);
    }
    if (isMain(e) || e.action === "goal") clicked = Math.min(clicked, e.at);
  }
  const { entry } = j,
    after = (t) => (t === Infinity ? null : Math.max(0, t - entry.at));
  return {
    key: [entry.app, entry.visitor, entry.session].join(":"),
    person: entry.app + ":" + entry.visitor,
    entry,
    start: entry.at,
    pages,
    actions,
    time: j.measured ? j.active : null,
    looked: looked < Infinity,
    lookedAfter: after(looked),
    clicked: clicked < Infinity,
    clickedAfter: after(clicked),
  };
}
const mean = (list) => {
  const known = list.filter((n) => n != null);
  return known.length ? known.reduce((n, x) => n + x, 0) / known.length : null;
};
const middle = (list) => {
  const known = list.filter((n) => n != null).sort((a, b) => a - b);
  return known.length ? known[Math.floor((known.length - 1) / 2)] : null;
};
// The whole report: how many people reached each step, and how long they stayed.
export function summarize({ paths }) {
  const visits = paths.map(visit),
    count = (list) => new Set(list.map((v) => v.person)).size,
    pages = new Map();
  for (const v of visits)
    for (const p of v.pages) {
      const key = v.entry.app + "|" + p.path;
      if (!pages.has(key))
        pages.set(key, { key, app: v.entry.app, path: p.path, list: [] });
      pages.get(key).list.push(p.active);
    }
  return {
    visits,
    arrived: count(visits),
    looked: count(visits.filter((v) => v.looked)),
    lookedAfter: middle(visits.map((v) => v.lookedAfter)),
    clicked: count(visits.filter((v) => v.clicked)),
    clickedAfter: middle(visits.map((v) => v.clickedAfter)),
    time: mean(visits.map((v) => v.time)),
    pages: [...pages.values()]
      .map(({ list, ...p }) => ({
        ...p,
        visits: list.length,
        time: mean(list),
      }))
      .sort((a, b) => b.visits - a.visits),
  };
}

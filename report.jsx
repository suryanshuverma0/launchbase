import React, { useState } from "react";
import { ArrowRight, ChevronDown, ChartNoAxesColumn } from "lucide-react";
import { fmt, isMain, pct, rank, summarize, visit } from "./metrics";

export function duration(ms) {
  if (ms < 1000) return "under 1s";
  const n = Math.round(ms / 1000);
  return n < 60 ? n + "s" : Math.floor(n / 60) + "m " + (n % 60) + "s";
}
const people = (n) => fmt(n) + (n === 1 ? " person" : " people");
const times = (n) => fmt(n) + (n === 1 ? " visit" : " visits");
const sourceName = (s) => (!s || s === "Direct" ? "Direct link" : s);
const buttonName = (e) =>
  !e.label || e.label === "Google Play" ? "Google Play button" : e.label;
const countryName = (c) => {
  try {
    return c ? new Intl.DisplayNames(["en"], { type: "region" }).of(c) : "";
  } catch {
    return "";
  }
};
export function pageName(path) {
  const s = String(path || "/")
    .replace(/^\/|\/$|\.html$/g, "")
    .replace(/[-_]/g, " ");
  return s && s !== "index" ? s[0].toUpperCase() + s.slice(1) : "Home";
}
function when(t) {
  const d = new Date(t),
    time = d.toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
    }),
    midnight = new Date().setHours(0, 0, 0, 0);
  if (t >= midnight) return "Today, " + time;
  if (t >= new Date(midnight - 1).setHours(0, 0, 0, 0))
    return "Yesterday, " + time;
  return (
    d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) +
    ", " +
    time
  );
}

// One list style for the whole report: a name, a value and a thin bar.
function Bars({ title, note, rows, empty = "Nothing here yet." }) {
  const [all, expand] = useState(false);
  const max = Math.max(1, ...rows.map((r) => r.size));
  return (
    <section>
      <h2>{title}</h2>
      {note && <p>{note}</p>}
      {rows.slice(0, all ? 50 : 5).map((r) => (
        <div className="line" key={r.key || r.name}>
          <span title={r.hint || r.name}>{r.name}</span>
          <b>{r.value}</b>
          {r.extra && <small>{r.extra}</small>}
          <i style={{ width: pct(r.size, max) + "%" }} />
        </div>
      ))}
      {!rows.length && <p className="blank">{empty}</p>}
      {rows.length > 5 && (
        <button className="back" onClick={() => expand(!all)}>
          {all ? "Show less" : "Show more"}
        </button>
      )}
    </section>
  );
}
const counted = (values, unit) =>
  rank(values).map(([name, n]) => ({
    name,
    size: n,
    value: unit ? unit(n) : fmt(n),
  }));

function Days({ series, days }) {
  const [hover, point] = useState(null);
  const values = series.map((x) => x.visitors),
    step = Math.max(1, Math.ceil(Math.max(...values) / 2));
  return (
    <div className="plot">
      <h3>Visitors each day</h3>
      <div className="chart" onMouseLeave={() => point(null)}>
        {[2, 1, 0].map((n) => (
          <div className="axis" key={n} style={{ bottom: n * 50 + "%" }}>
            <span>{fmt(n * step)}</span>
          </div>
        ))}
        {values.map((v, i) => (
          <div
            className="bar"
            key={i}
            onMouseEnter={() => point(i)}
            onClick={() => point(i)}
          >
            {v > 0 && <div style={{ height: (v / (step * 2)) * 100 + "%" }} />}
            {i % Math.ceil(days / 6) === 0 && <small>{series[i].date}</small>}
            {hover === i && (
              <b
                style={{
                  left: i < days / 2 ? 0 : "auto",
                  right: i >= days / 2 ? 0 : "auto",
                }}
              >
                {series[i].date}: {people(v)}
              </b>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function Overview({ result: r, days, apps, a, go, sites }) {
  const now = summarize(r),
    before = summarize(r.prior);
  const site = (id) => apps.find((b) => b.id === id)?.name || "";
  if (!now.arrived)
    return (
      <>
        <section className="nothing">
          <ChartNoAxesColumn />
          <h2>No visitors in the last {days} days</h2>
          <p>
            Your report starts when someone opens your website and allows
            analytics.
          </p>
        </section>
        {sites}
      </>
    );
  const entries = now.visits.map((v) => v.entry);
  const top = rank(entries.map((e) => sourceName(e.source)))[0][0];
  const clicks = now.visits.flatMap((v) => v.actions);
  const main = clicks.filter((e) => isMain(e) || e.action === "goal");
  const other = clicks.filter((e) => !isMain(e) && e.action === "click");
  const campaigns = entries.map((e) => e.campaign).filter(Boolean);
  const steps = [
    ["Arrived", "Opened your website", now.arrived, null],
    [
      "Looked around",
      "Scrolled half a page, opened another page, or clicked",
      now.looked,
      now.lookedAfter,
    ],
    [
      "Clicked a main button",
      "Store, GitHub, download, or a goal you set",
      now.clicked,
      now.clickedAfter,
    ],
  ];
  const clickRate = (x) => Math.round(pct(x.clicked, x.arrived)) + "%";
  const time = (x) => (x.time == null ? "—" : duration(x.time));
  return (
    <>
      <section className="summary">
        <p className="lead">
          <b>{people(now.arrived)}</b> visited in the last {days} days.{" "}
          <b>{now.clicked ? fmt(now.clicked) : "Nobody"}</b> clicked a main
          button{now.clicked ? "" : " yet"}. The top source was <b>{top}</b>.
        </p>
        <div className="numbers">
          {[
            ["Visitors", (x) => fmt(x.arrived)],
            ["Average time on site", time],
            ["Clicked a main button", clickRate],
          ].map(([name, value]) => (
            <div key={name}>
              <span>{name}</span>
              <strong>{value(now)}</strong>
              {before.arrived > 0 && <small>Before: {value(before)}</small>}
            </div>
          ))}
        </div>
        <Days series={r.series} days={days} />
      </section>
      <section>
        <div className="row">
          <h2>The visitor journey</h2>
          <button className="back" onClick={() => go("Journeys", a?.id)}>
            See each visitor <ArrowRight />
          </button>
        </div>
        <ol className="funnel">
          {steps.map(([name, text, n, after]) => (
            <li key={name}>
              <div>
                <b>{name}</b>
                <small>{text}</small>
              </div>
              <div className="track">
                <i style={{ width: pct(n, now.arrived) + "%" }} />
              </div>
              <div>
                <b>{people(n)}</b>
                <small>
                  {Math.round(pct(n, now.arrived))}%
                  {after != null && " · after about " + duration(after)}
                </small>
              </div>
            </li>
          ))}
        </ol>
      </section>
      <div className="grid">
        <Bars
          title="Time on each page"
          note="Average time people stayed."
          rows={now.pages.map((p) => ({
            key: p.key,
            name: (a ? "" : site(p.app) + " · ") + pageName(p.path),
            hint: p.path,
            size: p.time || 0,
            value: p.time == null ? "—" : duration(p.time),
            extra: times(p.visits),
          }))}
        />
        <Bars
          title="Main buttons clicked"
          note="Number of clicks on each button."
          rows={counted(main.map(buttonName))}
          empty="No clicks yet. Store, GitHub and download clicks show here."
        />
      </div>
      {sites}
      <div className="grid">
        <Bars
          title="Where visitors came from"
          rows={counted(
            entries.map((e) => sourceName(e.source)),
            times,
          )}
        />
        <Bars
          title="Devices"
          rows={counted(
            entries.map((e) => e.device || "Unknown"),
            times,
          )}
        />
      </div>
      <details className="more">
        <summary>
          More details <ChevronDown />
        </summary>
        <div className="grid">
          <Bars
            title="Countries"
            rows={counted(
              entries.map((e) => countryName(e.country) || "Unknown"),
              times,
            )}
          />
          <Bars title="Other clicks" rows={counted(other.map(buttonName))} />
          {campaigns.length > 0 && (
            <Bars title="Campaigns" rows={counted(campaigns, times)} />
          )}
        </div>
      </details>
    </>
  );
}

const Click = ({ e }) => (
  <>
    Clicked “{buttonName(e)}”{e.to && e.to !== "Google Play" && " → " + e.to}
  </>
);
function Visitor({ v, nth, site }) {
  const e = v.entry,
    country = countryName(e.country);
  const goals = [
    ...new Set(
      v.actions
        .filter((x) => isMain(x) || x.action === "goal")
        .map((x) => (isMain(x) ? x.to || "Google Play" : x.label || "Goal")),
    ),
  ];
  const longest = Math.max(1, ...v.pages.map((p) => p.active || 0));
  return (
    <details className="visitor">
      <summary>
        <div>
          <b>
            {country ? "Visitor from " + country : "Visitor"}
            {nth > 1 && <em>Visit {nth}</em>}
          </b>
          <small>
            {[when(v.start), e.device, sourceName(e.source), site]
              .filter(Boolean)
              .join(" · ")}
          </small>
        </div>
        <div className="path">
          {v.pages.slice(0, 3).map((p, i) => (
            <React.Fragment key={i}>
              {i > 0 && <ArrowRight />}
              <span title={p.path}>
                {pageName(p.path)}
                {p.active != null && <b>{duration(p.active)}</b>}
              </span>
            </React.Fragment>
          ))}
          {v.pages.length > 3 && <span>+{v.pages.length - 3} more</span>}
          {goals.map((g) => (
            <React.Fragment key={g}>
              <ArrowRight />
              <span className="goal">{g}</span>
            </React.Fragment>
          ))}
        </div>
        <ChevronDown />
      </summary>
      <ol className="steps">
        {v.pages.map((p, i) => (
          <li key={i}>
            <div className="step">
              <b title={p.path}>{pageName(p.path)}</b>
              <span>
                {p.active == null
                  ? "Time not recorded"
                  : "Stayed " + duration(p.active)}
                {p.depth > 0 &&
                  " · saw " +
                    (p.depth >= 95 ? "the whole page" : p.depth + "% of page")}
              </span>
            </div>
            {p.active != null && (
              <div className="track">
                <i style={{ width: pct(p.active, longest) + "%" }} />
              </div>
            )}
            {p.actions.map((x, k) => (
              <p
                key={k}
                className={isMain(x) || x.action === "goal" ? "goal" : ""}
              >
                {x.action === "goal" ? (
                  x.label
                ) : x.action === "video" ? (
                  "Video: " + x.label
                ) : (
                  <Click e={x} />
                )}
                <small>
                  {duration(Math.max(0, x.at - v.start))} after arriving
                </small>
              </p>
            ))}
          </li>
        ))}
      </ol>
    </details>
  );
}
export function Journeys({ result: r, apps, a }) {
  const [only, set] = useState("all"),
    [limit, more] = useState(20);
  // Newest first, so each person's visits are numbered from the end.
  const seen = new Map();
  const list = [...r.paths]
    .reverse()
    .map((s) => {
      const v = visit(s),
        nth = (seen.get(v.person) || 0) + 1;
      seen.set(v.person, nth);
      return { v, nth };
    })
    .reverse();
  const filters = [
    ["all", "Everyone", () => true],
    ["clicked", "Clicked", ({ v }) => v.clicked],
    ["back", "Came back", ({ v }) => seen.get(v.person) > 1],
  ].map(([k, name, test]) => [k, name, list.filter(test)]);
  const shown = filters.find((f) => f[0] === only)[2];
  return (
    <section>
      <div className="segments" role="group" aria-label="Show visitors">
        {filters.map(([k, name, x]) => (
          <button
            key={k}
            aria-pressed={only === k}
            onClick={() => {
              set(k);
              more(20);
            }}
          >
            {name} <small>{fmt(x.length)}</small>
          </button>
        ))}
      </div>
      {shown.slice(0, limit).map(({ v, nth }) => (
        <Visitor
          key={v.key}
          v={v}
          nth={nth}
          site={a ? "" : apps.find((b) => b.id === v.entry.app)?.name}
        />
      ))}
      {!shown.length && <p className="blank">No visits to show yet.</p>}
      {shown.length > limit && (
        <button className="loadMore" onClick={() => more(limit + 20)}>
          Show more
        </button>
      )}
    </section>
  );
}

import React, { useState } from "react";
import {
  Users,
  Eye,
  MousePointerClick,
  ArrowUpRight,
  ArrowDownRight,
  ChartNoAxesCombined,
  ChevronRight,
  AudioLines,
  Leaf,
  NotebookPen,
  Wallet,
  Focus,
  CloudSun,
  Layers,
  ChevronDown,
  ArrowRight,
} from "lucide-react";
export const fmt = (n) => n.toLocaleString("en-US");
const day = 86400000;
const colors = ["#6556ec", "#40b8ae", "#ffa959", "#618df5", "#d4d6e1"];
export function Logo({ a }) {
  const Icon = Layers;
  return a.icon ? (
    <img className="logo" src={a.icon} />
  ) : (
    <span className="logo" style={{ background: a.color }}>
      <Icon size={21} />
    </span>
  );
}
function metrics(events) {
  const views = events.filter((e) => e.action === "view");
  const visitors = new Set(views.map((e) => e.app + ":" + e.visitor)),
    count = visitors.size;
  const clicks = events.filter((e) => e.action === "play").length;
  return [
    count,
    views.length,
    clicks,
    count
      ? (100 *
          new Set(
            events
              .filter((e) => e.action === "play")
              .map((e) => e.app + ":" + e.visitor)
              .filter((k) => visitors.has(k)),
          ).size) /
        count
      : 0,
  ];
}
export function aggregate(apps, events, n) {
  const start = Math.floor(Date.now() / day) - n + 1;
  const current = [],
    previous = [],
    sessions = new Map(),
    bySite = new Map(),
    byDate = new Map();
  const names = new Map(apps.map((a) => [a.id, a.name])),
    sources = new Map(),
    paths = new Map();
  const group = (groups, key, e) => {
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  };
  const inc = (map, key) => map.set(key, (map.get(key) || 0) + 1);
  for (const e of events) {
    if (!names.has(e.app)) continue;
    const date = Math.floor(Date.parse(e.ts) / day);
    if (date < start) {
      if (date >= start - n) previous.push(e);
      continue;
    }
    current.push(e);
    group(sessions, e.app + ":" + e.session, e);
    group(bySite, e.app, e);
    group(byDate, date, e);
    if (e.action === "view") {
      const path = e.path.replace("/site/" + e.app, "") || "/";
      inc(paths, (apps.length > 1 ? names.get(e.app) + " · " : "") + path);
      inc(sources, e.source || "Direct");
    }
  }
  const stats = metrics(current),
    prev = metrics(previous),
    sorted = (m) => [...m].sort((a, b) => b[1] - a[1]);
  return {
    stats,
    current,
    sessions: [...sessions.values()].reverse(),
    paths: sorted(paths),
    sources: sorted(sources),
    trends: stats.map((x, i) => (prev[i] ? 100 * (x / prev[i] - 1) : null)),
    rows: apps
      .map((a) => ({ a, stats: metrics(bySite.get(a.id) || []) }))
      .sort((a, b) => b.stats[0] - a.stats[0]),
    series: Array.from({ length: n }, (_, i) => ({
      date: new Date((start + i) * day).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      }),
      stats: metrics(byDate.get(start + i) || []),
    })),
  };
}
const labels = ["Visitors", "Page views", "Play Store clicks", "Click rate"];
export function Cards({ data }) {
  return (
    <div className="cards">
      {[Users, Eye, MousePointerClick, ChartNoAxesCombined].map((I, i) => {
        const color = ["#6959ee", "#2a93f5", "#15b88a", "#f39b36"][i],
          delta = data.trends[i],
          Arrow = delta < 0 ? ArrowDownRight : ArrowUpRight;
        const vals = data.series
            .slice(-18)
            .map((d, k) =>
              i === 3 ? (d.stats[0] ? d.stats[3] : 0) : d.stats[i],
            ),
          max = Math.max(...vals, 1),
          min = Math.min(...vals);
        const points = vals.map((x, j) => [
          (j * 100) / (vals.length - 1),
          33 - (30 * (x - min)) / (max - min || 1),
        ]);
        const path = points.reduce(
          (s, [x, y], j) =>
            j
              ? s +
                " C" +
                (x - 3) +
                "," +
                points[j - 1][1] +
                " " +
                (x - 3) +
                "," +
                y +
                " " +
                x +
                "," +
                y
              : "M0," + y,
          "",
        );
        return (
          <section
            key={i}
            className={"card" + (!data.stats[1] ? " noTrend" : "")}
          >
            <div className="flex muted">
              <span
                className="metricIcon"
                style={{ background: color + "14", color }}
              >
                <I size={17} />
              </span>
              {labels[i]}
            </div>
            <strong>
              {i === 3 ? data.stats[i].toFixed(2) + "%" : fmt(data.stats[i])}
            </strong>
            <div className={"trend " + (delta < 0 ? "red" : "")}>
              {delta != null ? (
                <>
                  <Arrow size={14} />
                  {Math.abs(delta).toFixed(1)}%
                </>
              ) : (
                "—"
              )}
            </div>
            <svg
              className="spark"
              viewBox="0 0 100 42"
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id={"c" + i} x2="0" y2="1">
                  <stop stopColor={color} stopOpacity=".2" />
                  <stop offset="1" stopColor={color} stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d={path + " L100 42 H0Z"} fill={"url(#c" + i + ")"} />
              <path
                d={path}
                fill="none"
                stroke={color}
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </section>
        );
      })}
    </div>
  );
}
export function Charts({ data }) {
  const [metric, set] = useState(0);
  const { series, sources } = data;
  const peak = Math.max(4, ...series.map((d) => d.stats[metric])),
    unit = 10 ** Math.floor(Math.log10(peak / 4)),
    max = Math.ceil(peak / 4 / unit) * unit * 4;
  const total = sources.reduce((s, x) => s + x[1], 0);
  let top = sources.slice(0, 5);
  if (sources.length > 5)
    top[4] = ["Other", sources.slice(4).reduce((s, x) => s + x[1], 0)];
  let offset = 0;
  return (
    <div className="charts">
      <section>
        <div className="between">
          <h2>Traffic overview</h2>
          <label className="select small">
            {labels[metric]}
            <ChevronDown size={14} />
            <select
              aria-label="Traffic metric"
              value={metric}
              onChange={(e) => set(+e.target.value)}
            >
              {labels.slice(0, 3).map((l, i) => (
                <option key={i} value={i}>
                  {l}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="graph">
          {[4, 3, 2, 1, 0].map((i) => (
            <div className="gridline" key={i}>
              <span>
                {(max * i) / 4 >= 1000 ? (max * i) / 4000 + "k" : (max * i) / 4}
              </span>
            </div>
          ))}
          <div className="bars">
            {series.map(({ date, stats }, i) => (
              <div className="bar" key={i}>
                <div style={{ height: (stats[metric] / max) * 100 + "%" }} />
                <b>
                  {date} · {fmt(stats[metric])}
                </b>
                {i % Math.ceil(series.length / 6) === 0 && (
                  <small>{date}</small>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>
      <section>
        <h2>Traffic sources</h2>
        <div className="donutWrap">
          <svg viewBox="0 0 120 120">
            <circle
              cx="60"
              cy="60"
              r="51"
              fill="none"
              stroke="#f3f4fa"
              strokeWidth="15"
            />
            {top.map(([l, v], i) => {
              const size = (v / total) * 100,
                dash = offset;
              offset += size;
              return (
                <circle
                  key={i}
                  cx="60"
                  cy="60"
                  r="51"
                  fill="none"
                  stroke={colors[i]}
                  strokeWidth="15"
                  pathLength="100"
                  strokeDasharray={Math.max(0.05, size - 0.6) + " 100"}
                  strokeDashoffset={-dash}
                  transform="rotate(-90 60 60)"
                />
              );
            })}
          </svg>
          <div>
            <strong>
              {data.stats[1] >= 10000
                ? (data.stats[1] / 1000).toFixed(1) + "k"
                : fmt(data.stats[1])}
            </strong>
            <small>Page views</small>
          </div>
        </div>
        {top.map(([l, v], i) => (
          <div className="legend" key={i}>
            <i style={{ background: colors[i] }} />
            <span>{l}</span>
            <b>{+((v / total) * 100).toFixed(1)}%</b>
          </div>
        ))}
        {!total && <p className="center">No visits yet</p>}
      </section>
    </div>
  );
}
export function Table({ data, open, edit }) {
  const [q, query] = useState("");
  return (
    <section className="table">
      <div className="between">
        <h2>
          Websites <span className="count">{data.rows.length}</span>
        </h2>
        {data.rows.length > 5 && (
          <input
            placeholder="Search websites"
            value={q}
            onChange={(e) => query(e.target.value)}
          />
        )}
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {[
                "Name",
                "Website",
                "Visitors",
                "Page views",
                "Play Store clicks",
                "Click rate",
                "",
              ].map((l) => (
                <th key={l}>{l}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows
              .filter(({ a }) =>
                (a.name + a.domain).toLowerCase().includes(q.toLowerCase()),
              )

              .map(({ a, stats }) => (
                <tr key={a.id} onClick={() => open(a)}>
                  <td>
                    <button className="plain">
                      <Logo a={a} />
                      {a.name}
                    </button>
                  </td>
                  <td className="muted">
                    {a.domain || a.published || "Domain needed"}
                  </td>
                  {stats.map((x, i) => (
                    <td key={i}>{i === 3 ? x.toFixed(2) + "%" : fmt(x)}</td>
                  ))}
                  <td>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        edit(a);
                      }}
                    >
                      Setup
                    </button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {!data.rows.some(({ a }) =>
        (a.name + a.domain).toLowerCase().includes(q.toLowerCase()),
      ) && <p className="center">No matching websites</p>}
    </section>
  );
}

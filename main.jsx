import React, {
  lazy,
  Suspense,
  useState as use,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { createRoot } from "react-dom/client";
import {
  AppWindow,
  LogOut,
  LayoutDashboard,
  Globe2,
  Workflow,
  Blocks,
  Plus,
  ArrowUpRight,
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  ChevronDown,
  CalendarDays,
  MousePointerClick,
  Eye,
  Users,
  Flag,
  Download,
  RefreshCw,
  CodeXml,
  Pencil,
  Trash2,
  X,
  Check,
  Copy,
  Search,
  Monitor,
  Smartphone,
  Menu,
  ChartNoAxesColumn,
  Package,
  Target,
  FlaskConical,
  Info,
  Activity,
  ExternalLink,
  Database,
  BarChart3,
  Store,
  Layers,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "./dashboard.css";
import { api } from "./api";
import {
  journey,
  report,
  stats,
  isMain,
  mainClicks,
  decode,
  rank,
  fmt,
  pct,
} from "./metrics";
import { example } from "./demo";
const Builder = lazy(() => import("./Builder"));
const tabs = ["Overview", "Journeys", "App analytics", "Search"];
const icons = [LayoutDashboard, Workflow, Smartphone, Search];
const metrics = [
  ["visitors", "Visitors", Users, "Distinct browsers per website"],
  ["views", "Page views", Eye, "Page loads and route changes"],
  [
    "visits",
    "Sessions",
    Layers,
    "Visits separated by 30 minutes of inactivity",
  ],
  [
    "goals",
    "Main clicks",
    Flag,
    "Clicks on store, GitHub or download buttons, and custom goals",
  ],
  [
    "rate",
    "Click rate",
    Target,
    "Share of visitors who clicked a main button or reached a goal",
  ],
];
const stamp = (d) =>
  new Date(d).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
const siteTitle = (a) =>
  a.category === "Android app"
    ? Smartphone
    : a.category === "Product"
      ? Package
      : Globe2;
function Mark({ a }) {
  const I = siteTitle(a);
  return (
    <span
      className={
        "mark " + (I === Smartphone ? "purple" : I === Package ? "amber" : "")
      }
    >
      <I />
    </span>
  );
}
function Button({ icon: I, children, ...props }) {
  return (
    <button {...props}>
      <I />
      {children}
    </button>
  );
}
function Choice({ value, label, options, set, icon: I }) {
  return (
    <label className="choice">
      {I && <I />}
      <span>{options.find((o) => o[0] === value)?.[1]}</span>
      <ChevronDown />
      <select
        aria-label={label}
        value={value}
        onChange={(e) => set(e.target.value)}
      >
        {options.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
const callback = new URLSearchParams(location.search);
const authCode = callback.get("code");
const badLink = callback.has("error") || location.hash.includes("error=");
if (authCode || badLink) history.replaceState(null, "", "/");
function SignIn() {
  const [err, fail] = use(
      badLink ? "This link expired. Request a new email." : "",
    ),
    [stage, set] = use(authCode ? "reset" : badLink ? "forgot" : "login"),
    [busy, wait] = use(false);
  const reset = stage === "reset",
    forgot = stage === "forgot",
    sent = stage === "sent";
  async function submit(e) {
    e.preventDefault();
    fail("");
    const { password, confirm } = Object.fromEntries(
      new FormData(e.currentTarget),
    );
    if (reset && password !== confirm) return fail("Passwords do not match.");
    wait(true);
    try {
      if (forgot) {
        await api("forgot", {});
        set("sent");
      } else if (reset) {
        await api("reset", { code: authCode, password });
        set("done");
      } else {
        await api("login", { password });
        location.reload();
      }
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="login">
      <section>
        <img width="46" src="/launchbase.svg" alt="Launchbase" />
        <h1>
          {reset
            ? "New password"
            : sent
              ? "Check your inbox"
              : forgot
                ? "Forgot password?"
                : "Launchbase"}
        </h1>
        <p aria-live="polite">
          {reset
            ? "Choose a new password for Launchbase."
            : sent
              ? "Open the latest email from Supabase and tap the link within 15 minutes. It may say “Confirm your email address” or “Magic Link”."
              : forgot
                ? "We’ll email a reset link to the dashboard owner."
                : "Sign in to your analytics dashboard."}
        </p>
        {stage === "done" && (
          <p role="status">
            Password reset. All devices signed out. Sign in with your new
            password.
          </p>
        )}
        <form key={stage} onSubmit={submit}>
          {!forgot && !sent && (
            <label>
              {reset ? "New password" : "Password"}
              <input
                name="password"
                type="password"
                autoComplete={reset ? "new-password" : "current-password"}
                minLength={reset ? 15 : 1}
                maxLength={128}
                required
              />
              {reset && <small>Use at least 15 characters.</small>}
            </label>
          )}
          {reset && (
            <label>
              Confirm new password
              <input
                required
                name="confirm"
                type="password"
                autoComplete="new-password"
                maxLength={128}
              />
            </label>
          )}
          {err && <p role="alert">{err}</p>}
          {!sent && (
            <button disabled={busy} className="primary">
              {busy
                ? "Please wait…"
                : forgot
                  ? "Email me a reset link"
                  : reset
                    ? "Reset password"
                    : "Sign in"}{" "}
              <ArrowRight />
            </button>
          )}
        </form>
        {reset && err && (
          <button
            className="forgot"
            onClick={() => {
              set("forgot");
              fail("");
            }}
          >
            Request another link
          </button>
        )}
        <button
          className="forgot"
          disabled={busy}
          onClick={() => {
            fail("");
            set(reset || sent || forgot ? "login" : "forgot");
          }}
        >
          {reset || sent || forgot ? "Back to sign in" : "Forgot password?"}
        </button>
      </section>
    </div>
  );
}
function Dashboard() {
  const [locked, lock] = use(Boolean(authCode || badLink));
  useEffect(() => {
    const handler = () => lock(true);
    window.addEventListener("signin", handler);
    return () => window.removeEventListener("signin", handler);
  }, []);

  const [db, update] = use(null),
    [error, fail] = use(""),
    [busy, wait] = use(false),
    [mobile, menu] = use(false),
    [sample, preview] = use(false),
    [modal, dialog] = use(null);
  const params = new URLSearchParams(location.search);
  const [id, pick] = use(params.get("site") || ""),
    [chosen, show] = use(
      params.get("report") === "Connections"
        ? "Settings"
        : params.get("report") || "",
    ),
    [website, editing] = use(
      params.get("edit")
        ? { id: params.get("edit"), view: params.get("view") || "", key: 0 }
        : null,
    ),
    [days, range] = use(30);
  const seq = useRef(0);
  async function refresh() {
    const n = ++seq.current;
    wait(true);
    try {
      const x = await api("state?days=" + days);
      if (n === seq.current) {
        update(x);
        fail("");
      }
    } catch (e) {
      if (n === seq.current) fail(e.message);
    } finally {
      if (n === seq.current) wait(false);
    }
  }
  useEffect(() => {
    if (locked) return;
    refresh();
    const t = setInterval(() => {
      if (!document.hidden) refresh();
    }, 60000);
    return () => clearInterval(t);
  }, [days, locked]);
  const data = useMemo(() => (sample ? example() : db), [sample, db]);
  const builder = !!data?.builder && !sample;
  const tab = chosen || (builder ? "My products" : "Overview");
  const apps = data?.apps || [],
    a = apps.find((x) => x.id === id);
  const result = useMemo(
    () =>
      report(
        (data?.events || []).filter((e) => !a || e.app === id).map(decode),
        days,
      ),
    [data, id, days],
  );
  if (locked) return <SignIn />;
  function open(id, view = "") {
    editing({ id, view, key: (website?.key || 0) + 1 });
    dialog(null);
    menu(false);
    history.replaceState(
      null,
      "",
      "/?" + new URLSearchParams({ edit: id, ...(view ? { view } : {}) }),
    );
  }
  const builderProps = {
    open,
    close: () => go("My products"),
    stats: (site) => go("Overview", site),
    refresh,
  };
  if (website && builder)
    return (
      <Suspense fallback={<p className="edLoading">Opening the editor…</p>}>
        <Builder edit={website} {...builderProps} />
      </Suspense>
    );
  function go(section = "Overview", site = "") {
    menu(false);
    editing(null);
    pick(site);
    show(section);
    dialog(null);
    window.scrollTo(0, 0);
    history.replaceState(
      null,
      "",
      sample ? "/" : "/?" + new URLSearchParams({ report: section, site }),
    );
  }
  function toggle() {
    go();
    preview(!sample);
    history.replaceState(null, "", "/");
  }
  const nav = (name, I, site = "") => (
    <Button
      key={name}
      className={tab === name && !a ? "active" : ""}
      icon={I}
      onClick={() => go(name, site)}
    >
      {name}
    </Button>
  );
  const edit = (kind, site = a) => dialog({ kind, site });
  // Tracked websites are managed in the online dashboard when both share one database.
  const managed = !!data?.dashboard;
  const tools = {
    refresh,
    a,
    apps,
    data,
    result,
    go,
    edit,
    days,
    sample,
    managed,
  };
  const local = ["Settings", "Websites", "My products"].includes(tab);
  return (
    <div className="shell">
      {mobile && <div className="scrim" onClick={() => menu(false)} />}
      <aside className={mobile ? "open" : ""}>
        <button className="brand" onClick={() => go()}>
          <span>
            <i />
            <i />
            <i />
          </span>
          Launchbase
        </button>
        <nav>
          {builder && nav("My products", AppWindow)}
          {nav("Overview", LayoutDashboard)}
          {nav("Journeys", Workflow)}
          {nav("Settings", Blocks)}
        </nav>
        <div className="sidehead">
          Websites{" "}
          {!sample && !managed && (
            <Button
              title="Add website"
              aria-label="Add another site"
              icon={Plus}
              onClick={() => {
                menu(false);
                edit("add", {});
              }}
            />
          )}
        </div>
        <nav className="sites">
          {apps.map((b) => (
            <button
              key={b.id}
              className={a === b ? "active" : ""}
              onClick={() => go("Overview", b.id)}
            >
              <Mark a={b} />
              <span>{b.name}</span>
            </button>
          ))}
        </nav>
        <div className="bottom">
          {db?.hosted && (
            <Button
              icon={LogOut}
              onClick={async () => {
                await api("logout", {});
                location.replace("/");
              }}
            >
              Sign out
            </Button>
          )}
          <Button icon={FlaskConical} onClick={toggle}>
            {sample ? "Exit sample" : "Explore sample data"}
          </Button>
          <div className="connection">
            <span
              className={sample || error || !db?.tracking ? "dot off" : "dot"}
            />
            {sample
              ? "Sample data"
              : error
                ? "Sync failed"
                : db?.tracking
                  ? "Supabase connected"
                  : db
                    ? "Local tracking"
                    : "Connecting…"}
          </div>
        </div>
      </aside>
      <main>
        <header>
          <div>
            <Button
              className="mobile"
              icon={Menu}
              aria-label="Open navigation"
              onClick={() => menu(true)}
            />
            <span>{tab === "My products" ? "Websites" : "Analytics"}</span>
            <ChevronRight />
            <b>{a?.name || tab}</b>
          </div>
          <div>
            {!sample && (
              <Button
                icon={RefreshCw}
                className={busy ? "spin" : ""}
                title="Refresh data"
                aria-label="Refresh data"
                onClick={refresh}
              />
            )}
            {!local && (
              <Button
                icon={Download}
                title="Export daily report"
                onClick={() => download(result, days, a, sample)}
              >
                <span>Export CSV</span>
              </Button>
            )}
            {managed && !sample && (
              <a
                aria-label="Online dashboard"
                href={data.dashboard}
                target="_blank"
                rel="noreferrer"
              >
                Online dashboard <ArrowUpRight />
              </a>
            )}
            {!sample && (
              <Button
                icon={Plus}
                className="primary"
                onClick={() => (builder ? open("new") : edit("add", {}))}
              >
                {builder ? "New website" : "Add website"}
              </Button>
            )}
          </div>
        </header>
        <article>
          {error && !sample && (
            <div className="alert">
              Sync failed · {error} <button onClick={refresh}>Retry</button>
            </div>
          )}
          {sample && (
            <div className="alert">
              Sample data · These numbers are fictional.
              <button onClick={toggle}>Back to my websites</button>
            </div>
          )}
          {!data ? (
            <p>Loading dashboard…</p>
          ) : (
            <>
              {tab === "My products" && builder && (
                <Suspense fallback={<p>Loading your products…</p>}>
                  <Builder {...builderProps} />
                </Suspense>
              )}
              {tab !== "My products" && (
                <div className="title">
                  <div>
                    {a && (
                      <button className="back" onClick={() => go()}>
                        <ArrowLeft />
                        All websites
                      </button>
                    )}
                    <h1>
                      {a && <Mark a={a} />}
                      {a?.name || tab}
                    </h1>
                    {a ? (
                      <a
                        href={"https://" + a.domain}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {a.domain}
                        <ArrowUpRight />
                      </a>
                    ) : (
                      <p>
                        {
                          {
                            Overview:
                              "Traffic and conversions across all websites.",
                            Websites:
                              "Manage domains, product details and tracking.",
                            Settings:
                              "Tracking and data sources for all websites.",
                            Audience:
                              "Sources, campaigns and devices across all websites.",
                            "Pages & goals":
                              "Page performance and conversions across all websites.",
                            Journeys:
                              "Follow the steps visitors took during each session.",
                          }[tab]
                        }
                      </p>
                    )}
                  </div>
                  <div className="actions">
                    {a && !sample && !managed && (
                      <Actions {...tools} site={a} />
                    )}
                    {!local && (
                      <Choice
                        label="Date range"
                        icon={CalendarDays}
                        value={days}
                        options={[7, 30, 90].map((n) => [
                          n,
                          "Last " + n + " days",
                        ])}
                        set={(n) => range(+n)}
                      />
                    )}
                  </div>
                </div>
              )}
              {a && (
                <div className="tabs">
                  {tabs.map((name, i) => {
                    const Icon = icons[i];
                    return (
                      <button
                        className={tab === name ? "selected" : ""}
                        key={name}
                        onClick={() => go(name, id)}
                      >
                        <Icon />
                        {name}
                      </button>
                    );
                  })}
                </div>
              )}
              {a && !result.views && !sample && tab === "Overview" && (
                <div className="notice">
                  <CodeXml />
                  <div>
                    <b>No visits in this period</b>
                    <p>
                      {data.paused
                        ? "Shared tracking is paused."
                        : "This site uses the shared Supabase connection. Waiting for a visitor who allows analytics."}
                    </p>
                  </div>
                  <button onClick={() => go("Settings")}>
                    Tracking settings
                  </button>
                </div>
              )}
              {tab === "Overview" && (
                <>
                  <Performance key={id} {...tools} />
                  <MainClicks {...tools} />
                  {!a && <Sites {...tools} />}
                  <div className="grid">
                    <Rank
                      title="Traffic sources"
                      values={result.paths.map(
                        (s) => s.find((e) => e.action === "view").source,
                      )}
                      unit="Sessions"
                    />
                    <Rank
                      title="Top pages"
                      values={result.current
                        .filter((e) => e.action === "view")
                        .map(
                          (e) =>
                            (a
                              ? ""
                              : apps.find((b) => b.id === e.app)?.name +
                                " · ") + e.path,
                        )}
                      unit="Views"
                    />
                  </div>
                  <details className="more">
                    <summary>
                      More details <ChevronDown />
                    </summary>
                    <Audience {...tools} />
                    <Pages {...tools} />
                  </details>
                </>
              )}
              {tab === "Websites" && <Sites {...tools} />}
              {tab === "Journeys" && <Journeys {...tools} />}
              {tab === "Settings" && <Connections {...tools} />}
              {tab === "Audience" && <Audience {...tools} />}
              {tab === "Pages & goals" && <Pages {...tools} />}
              {a && ["App analytics", "Search"].includes(tab) && (
                <External
                  key={a.id + tab}
                  {...tools}
                  search={tab === "Search"}
                />
              )}
              {!local && (
                <footer>
                  Website reports use UTC · Visitors are counted separately per
                  domain · Main clicks include store, GitHub and download
                  buttons, and custom goals
                </footer>
              )}
            </>
          )}
        </article>
      </main>
      {modal && (
        <Modal
          {...modal}
          db={db}
          close={() => dialog(null)}
          edit={edit}
          refresh={refresh}
          go={go}
        />
      )}
    </div>
  );
}
function Actions({ site, edit }) {
  return (
    <div className="actions">
      {["edit", "delete"].map((k, i) => {
        const label = ["Edit site", "Delete site"][i];
        return (
          <Button
            key={k}
            aria-label={label + " · " + site.name}
            title={label}
            className={i === 1 ? "danger" : ""}
            icon={[Pencil, Trash2][i]}
            onClick={() => edit(k, site)}
          />
        );
      })}
    </div>
  );
}
function Performance({ result: r, days, a, go, sample }) {
  const [metric, set] = use("visitors"),
    [hover, point] = use(null);
  const values = r.series.map((x) => x[metric]),
    max = Math.max(4, ...values),
    step = Math.ceil(max / 4),
    label = metrics.find((m) => m[0] === metric)[1],
    suffix = metric === "rate" ? "%" : "";
  return (
    <section className="performance">
      <div className="cards">
        {metrics.map(([k, name, I, desc]) => {
          const diff = r.prior[k]
            ? Math.round(100 * (r[k] / r.prior[k] - 1))
            : null;
          return (
            <button
              key={k}
              className={"card " + (metric === k ? "chosen" : "")}
              title={desc}
              onClick={() => {
                set(k);
                point(null);
              }}
            >
              <span>
                <I />
                {name}
              </span>
              <strong>
                {fmt(r[k])}
                {k === "rate" ? "%" : ""}
              </strong>
              <small>
                {diff !== null ? (
                  <em className={diff < 0 ? "down" : ""}>
                    {diff > 0 ? "+" : ""}
                    {diff}%
                  </em>
                ) : (
                  "—"
                )}{" "}
                vs prior {days}d
              </small>
            </button>
          );
        })}
      </div>
      <div className="plot">
        <div className="row">
          <h3>{label} over time</h3>
          <small>
            <i className="key" />
            Daily {label.toLowerCase()}
          </small>
        </div>
        <div className="chart" onMouseLeave={() => point(null)}>
          {[4, 3, 2, 1, 0].map((n) => (
            <div className="axis" key={n} style={{ bottom: n * 25 + "%" }}>
              <span>
                {fmt(n * step)}
                {suffix}
              </span>
            </div>
          ))}
          {values.map((v, i) => (
            <div
              className="bar"
              key={i}
              onMouseEnter={() => point(i)}
              onClick={() => point(i)}
            >
              <div
                style={{ height: Math.max(0.7, (v / (step * 4)) * 100) + "%" }}
              />
              {i % Math.ceil(days / 7) === 0 && (
                <small>{r.series[i].date}</small>
              )}
              {hover === i && (
                <b
                  style={{
                    left: i < days / 2 ? 0 : "auto",
                    right: i >= days / 2 ? 0 : "auto",
                  }}
                >
                  {r.series[i].date} · {fmt(v)}
                  {suffix}
                </b>
              )}
            </div>
          ))}
          {!r.views && (
            <div className="empty">
              <ChartNoAxesColumn />
              <b>No traffic recorded</b>
              <span>Visits will appear here once tracking is active.</span>
              {!a && !sample && (
                <button onClick={() => go("Settings")}>
                  Tracking settings <ArrowRight />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
function Sites({ apps, result, sample, managed, edit, go }) {
  const [q, filter] = use("");
  const rows = apps
    .map((b) => [b, stats(result.current.filter((e) => e.app === b.id))])
    .filter(([b]) =>
      (b.name + " " + b.domain).toLowerCase().includes(q.toLowerCase()),
    )
    .sort((a, b) => b[1].visitors - a[1].visitors);
  return (
    <section className="table">
      <div className="row">
        <h2>
          Websites <small>{apps.length}</small>
        </h2>
        <label className="filter">
          <Search />
          <input
            type="search"
            value={q}
            placeholder="Find a website"
            onChange={(e) => filter(e.target.value)}
          />
        </label>
      </div>
      <div className="listing">
        <div className="site headings">
          {[
            "Website",
            "Last event",
            "Visitors",
            "Views",
            "Main clicks",
            "Click rate",
            "Actions",
          ].map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
        {rows.map(([b, r]) => (
          <div className="site" key={b.id}>
            <button className="sitename" onClick={() => go("Overview", b.id)}>
              <Mark a={b} />
              <div>
                {b.name}
                <small>{b.domain}</small>
              </div>
            </button>
            <span className="status">
              <i className={r.current.length ? "dot" : "dot off"} />
              {r.current.length ? stamp(r.current.at(-1).ts) : "No events"}
            </span>
            {[r.visitors, r.views, r.goals, r.rate + "%"].map((v, i) => (
              <span key={i}>{fmt(v)}</span>
            ))}
            {sample || managed ? (
              <div className="actions">
                {managed && !b.built && (
                  <Button
                    aria-label={"Remove site · " + b.name}
                    title="Remove site"
                    className="danger"
                    icon={Trash2}
                    onClick={() => edit("delete", b)}
                  />
                )}
                <button
                  className="reportLink"
                  onClick={() => go("Overview", b.id)}
                >
                  Report <ArrowRight />
                </button>
              </div>
            ) : (
              <Actions site={b} edit={edit} />
            )}
          </div>
        ))}
        {!rows.length && (
          <p className="blank">
            {apps.length
              ? "No matching websites"
              : "Add your first website to get started."}
          </p>
        )}
      </div>
    </section>
  );
}
function Rank({ title, values, unit }) {
  const rows = rank(values),
    [more, expand] = use(false);
  return (
    <section>
      <div className="row">
        <h2>{title}</h2>
        <small>{unit}</small>
      </div>
      {rows.slice(0, more ? 100 : 6).map(([name, n]) => (
        <div className="rank" key={name}>
          <div style={{ width: pct(n, rows[0][1]) + "%" }} />
          <span title={name}>{name}</span>
          <b>{fmt(n)}</b>
          <small>{pct(n, values.length)}%</small>
        </div>
      ))}
      {!rows.length && <p className="blank">No data for this period</p>}
      {rows.length > 6 && (
        <button className="back" onClick={() => expand(!more)}>
          {more ? "Show less" : "Show top " + Math.min(rows.length, 100)}
        </button>
      )}
    </section>
  );
}
function Mini({ items }) {
  return (
    <div className="mini">
      {items.map(([name, v]) => (
        <div key={name}>
          <small>{name}</small>
          <strong>{v}</strong>
        </div>
      ))}
    </div>
  );
}
const button = (e) =>
  !e.label || e.label === "Google Play" ? "Google Play button" : e.label;
const goesTo = (e) => e.to || "Google Play";
function MainClicks({ result: r, apps, a, go }) {
  const x = mainClicks(r.paths);
  return (
    <section className="mainClicks">
      <div className="row">
        <h2>Main button clicks</h2>
        <button className="back" onClick={() => go("Journeys")}>
          See full journeys <ArrowRight />
        </button>
      </div>
      <Mini
        items={[
          ["Clicks", fmt(x.clicks.length)],
          ["People who clicked", fmt(x.people)],
          ["Share of visitors", x.rate + "%"],
          [
            "Typical time to first click",
            x.typical == null ? "—" : duration(x.typical),
          ],
        ]}
      />
      {x.clicks.length ? (
        <>
          <div className="grid">
            <Rank
              title="Which button"
              unit="Clicks"
              values={x.clicks.map(button)}
            />
            <Rank
              title="Where they came from"
              unit="Sessions"
              values={x.entries.map((e) => e.source)}
            />
          </div>
          <h3>Latest clicks</h3>
          {x.clicks.slice(0, 5).map((e, i) => (
            <div className="moment" key={i}>
              <time>{stamp(e.at)}</time>
              <div>
                <b>{button(e)}</b>
                <small>
                  {[
                    "To " + e.to,
                    !a && apps.find((b) => b.id === e.app)?.name,
                    "Visitor " + e.visitor.slice(0, 8),
                    e.entry?.source,
                    countryName(e.entry?.country),
                    e.entry?.device,
                    e.after != null && duration(e.after) + " after arriving",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </div>
            </div>
          ))}
        </>
      ) : (
        <p className="blank">
          No clicks yet. Clicks on your store, GitHub or download buttons will
          appear here.
        </p>
      )}
    </section>
  );
}
function Engagement({ result: r }) {
  return (
    <section>
      <h2>Engagement</h2>
      <Mini
        items={[
          ["Pages / session", r.depth],
          ["Single-page sessions", r.bounce + "%"],
          ["Repeat visitors", fmt(r.repeat)],
          ["Reached 90% scroll", r.deep + "%"],
        ]}
      />
    </section>
  );
}
function Audience({ result: r }) {
  const entries = r.paths.map((s) => s.find((e) => e.action === "view"));
  return (
    <>
      <Engagement result={r} />
      <div className="grid">
        {[
          ["Referrers & sources", "source"],
          ["Campaigns", "campaign"],
          ["Devices", "device"],
          ["Browsers", "browser"],
        ].map(([label, k]) => (
          <Rank
            key={k}
            title={label}
            values={entries.map(
              (e) => e[k] || (k === "campaign" ? "Untagged" : "Unknown"),
            )}
            unit="Sessions"
          />
        ))}
      </div>
    </>
  );
}
function Pages({ result: r, apps, a }) {
  const views = r.paths.map((s) =>
    s
      .filter((e) => e.action === "view")
      .map((e) =>
        a
          ? e
          : {
              ...e,
              path: apps.find((b) => b.id === e.app)?.name + " · " + e.path,
            },
      ),
  );
  return (
    <>
      <section>
        <h2>Clicks and goals</h2>
        <Mini
          items={[
            ["Main button clicks", r.main],
            ["Custom goals", r.goals - r.main],
            ["Visitors who clicked", r.rate + "%"],
            [
              "Reached 50% scroll",
              pct(
                r.paths.filter((p) => p.some((e) => e.action === "scroll50"))
                  .length,
                r.visits,
              ) + "%",
            ],
          ]}
        />
        <p>
          Store clicks measure interest. Check a site’s App analytics report for
          installs.
        </p>
      </section>
      <div className="grid">
        <Rank
          title="Goals"
          unit="Events"
          values={r.current
            .map((e) =>
              isMain(e) ? button(e) : e.action === "goal" ? e.label : null,
            )
            .filter(Boolean)}
        />
        <Rank
          title="Links & buttons"
          unit="Clicks"
          values={r.current
            .filter((e) =>
              ["link", "click", "features", "gallery"].includes(e.action),
            )
            .map((e) => e.label || e.action)}
        />
        <Rank
          title="Entry pages"
          unit="Sessions"
          values={views.map((s) => s[0].path)}
        />
        <Rank
          title="Last pages"
          unit="Sessions"
          values={views.map((s) => s.at(-1).path)}
        />
      </div>
    </>
  );
}
function duration(ms) {
  if (!ms) return "0s";
  if (ms < 1000) return "<1s";
  const n = Math.floor(ms / 1000);
  return (n >= 60 ? Math.floor(n / 60) + "m " : "") + (n % 60) + "s";
}
const clockAt = (t) =>
  new Date(t).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
const countryName = (c) => {
  try {
    return c ? new Intl.DisplayNames(["en"], { type: "region" }).of(c) : "";
  } catch {
    return "";
  }
};
function Journey({ s, apps, visit, visits }) {
  const {
    entry: v,
    steps,
    active,
    scroll,
    depth,
    measured,
    referrer,
    pages,
  } = journey(s);
  const site = apps.find((b) => b.id === v.app);
  const info = [
    v.source,
    referrer && referrer !== v.source ? referrer : "",
    v.medium,
    v.campaign,
    countryName(v.country),
    v.device,
    v.browser,
  ].filter(Boolean);
  const convert = s.some((e) => e.action === "goal");
  const clicks = s.filter(isMain);
  return (
    <details className="session">
      <summary>
        <div>
          <b>
            {site?.name} · {stamp(v.ts)}
          </b>{" "}
          {clicks.length ? (
            <em>
              Clicked {[...new Set(clicks.map(goesTo))].join(", ")}
              {clicks.length > 1 && " × " + clicks.length}
            </em>
          ) : (
            convert && <em>Goal reached</em>
          )}
          <small>{info.join(" · ")}</small>
        </div>
        <div className="times">
          {[
            ["Active", duration(active)],
            ["Scrolling", duration(scroll)],
            ["Max depth", depth + "%"],
          ].map(([name, val]) => (
            <div key={name}>
              <small>{name}</small>
              <b>{measured ? val : "—"}</b>
            </div>
          ))}
        </div>
        <ChevronDown />
      </summary>
      <p>
        Visitor {v.visitor.slice(0, 8)} · Visit {visit} of {visits} in this
        period · {steps.filter((e) => e.action === "view").length} page views ·{" "}
        {v.source === "Direct"
          ? "No external referrer reported"
          : "Arrived from " + v.source}
      </p>
      {steps.map((e, i) => {
        const p = pages.get(e.pageID);
        const name =
          {
            view: "Viewed",
            play: goesTo(e) + " click",
            cta: goesTo(e) + " click",
            click: "Clicked",
            link: "Link click",
            goal: "Goal",
            video: "Video",
            hidden: "Page hidden or closed",
            resume: "Returned to page",
            leave: "Left page",
          }[e.action] || e.action.replace(/^scroll(\d+)$/, "Reached $1%");
        return (
          <div className="moment" key={i}>
            <time>{clockAt(e.at)}</time>
            <div>
              <b>{name}</b>{" "}
              {e.action === "view" ? e.path : isMain(e) ? button(e) : e.label}
              {e.action === "view" && p?.measured && (
                <small>
                  {duration(p.active)} active · {duration(p.scroll)} scrolling ·{" "}
                  {p.depth}% depth
                </small>
              )}
            </div>
          </div>
        );
      })}
    </details>
  );
}
function Journeys({ result: r, apps, a }) {
  const [only, set] = use("all"),
    [q, find] = use(""),
    [limit, more] = use(20);
  const person = (s) => s[0].app + ":" + s[0].visitor;
  // r.paths is newest first, so number each person's visits from the end.
  const history = new Map(),
    visit = new Map();
  for (const s of [...r.paths].reverse()) {
    history.set(person(s), (history.get(person(s)) || 0) + 1);
    visit.set(s, history.get(person(s)));
  }
  const paths = r.paths.filter(
    (s) =>
      (only === "all" ||
        s.some((e) => (only === "main" ? isMain(e) : e.action === only)) ||
        (only === "return" && history.get(person(s)) > 1)) &&
      (!q ||
        s.some((e) =>
          [
            apps.find((b) => b.id === e.app)?.name,
            e.visitor.slice(0, 8),
            e.source,
            e.path,
            e.device,
            e.campaign,
            e.label,
            e.country,
          ]
            .join(" ")
            .toLowerCase()
            .includes(q.toLowerCase()),
        )),
  );
  const totals = paths.map(journey).filter((j) => j.measured);
  const mean = (k) =>
    totals.length
      ? duration(totals.reduce((n, j) => n + j[k], 0) / totals.length)
      : "—";
  return (
    <section>
      <div className="row journeyFilters">
        <h2>Visitor journeys</h2>
        <input
          type="search"
          aria-label="Filter journeys"
          placeholder="Site, source, path or visitor"
          value={q}
          onChange={(e) => find(e.target.value)}
        />
        <Choice
          label="Show journeys"
          value={only}
          options={[
            ["all", "All visitors"],
            ["main", "Clicked main button"],
            ["goal", "Reached a goal"],
            ["return", "Returning visitors"],
          ]}
          set={set}
        />
      </div>
      <Mini
        items={[
          ["Sessions", paths.length],
          ["Timed sessions", totals.length],
          ["Avg. active time", mean("active")],
          ["Avg. scrolling", mean("scroll")],
        ]}
      />
      <p>
        Open a visit to see every step. A dash means timing was not available.
      </p>
      {paths.slice(0, limit).map((s) => (
        <Journey
          key={s[0].app + s[0].session + s[0].visitor}
          s={s}
          apps={apps}
          visit={visit.get(s)}
          visits={history.get(person(s))}
        />
      ))}
      {!paths.length && <p className="blank">No matching sessions yet.</p>}
      {paths.length > limit && (
        <button onClick={() => more(limit + 20)}>Load more</button>
      )}
    </section>
  );
}
function Connections({ data: d, sample, refresh, go }) {
  const [msg, notify] = use(""),
    [busy, wait] = use(false);
  const tag =
    '<script defer crossorigin="anonymous" src="' +
    (d.dashboard || location.origin) +
    '/tracker.js"></script>';
  async function change() {
    wait(true);
    notify("");
    try {
      await api("tracking", { paused: !d.paused });
      await refresh();
    } catch (e) {
      notify(e.message);
    } finally {
      wait(false);
    }
  }

  if (sample)
    return <section>Exit the sample to manage real connections.</section>;
  return (
    <>
      <section className="globalSettings">
        <div className="row">
          <h2>Shared analytics</h2>
          <span className="status">
            <i className={d.tracking ? "dot" : "dot off"} />{" "}
            {d.tracking ? "Supabase connected" : "Local mode"}
          </span>
        </div>
        <p>
          One Supabase project stores visits for all current and future
          websites. Overview combines your traffic. Select any website for its
          individual report.
        </p>
        {d.hosted && (
          <>
            <div className="provider">
              <div>
                <h3>Automatic tracking</h3>
                <p>
                  {d.paused
                    ? "Paused for all sites. Resume to collect visits on new page loads."
                    : "Enabled across all sites using your shared tracker. Each domain is matched automatically after consent."}
                </p>
              </div>
              <button
                className={"toggle " + (d.paused ? "" : "on")}
                role="switch"
                aria-label="Automatic tracking"
                aria-checked={!d.paused}
                disabled={busy}
                onClick={change}
              >
                <i />
              </button>
            </div>
            <details>
              <summary>How new sites connect</summary>
              <p>
                Publish with the Launchbase Pages command to register the domain
                and include analytics automatically. No separate database or
                website key is needed.
              </p>
              <code>npm run publish:site -- folder</code>
              <p>
                For other hosts, include this same tag in your shared layout and
                add each domain in Launchbase. A URL alone cannot send visitor
                activity.
              </p>
              <code>{tag}</code>
              <button
                onClick={() =>
                  navigator.clipboard
                    .writeText(tag)
                    .then(() => notify("Shared tag copied"))
                    .catch(() => notify("Select the tag to copy it manually."))
                }
              >
                <Copy />
                Copy shared tag
              </button>
              <p>
                Use <code>data-goal="Start trial"</code> on a button to track a
                custom goal. Settings changes apply on future page loads after
                the tracker cache refreshes.
              </p>
            </details>
            {msg && <p role="status">{msg}</p>}
          </>
        )}
      </section>
      <section>
        <div className="row">
          <h2>Website activity</h2>
          <button className="back" onClick={() => go("Overview")}>
            All websites <ArrowRight />
          </button>
        </div>
        {d.apps.map((site) => {
          const last = d.events.findLast((e) => e.app === site.id);
          return (
            <button
              key={site.id}
              className="siteActivity"
              onClick={() => go("Overview", site.id)}
            >
              <Mark a={site} />
              <span>
                {site.name}
                <small>{site.domain}</small>
              </span>
              <small>
                {last ? "Last event · " + stamp(last.ts) : "No recent events"}
              </small>
              <ChevronRight />
            </button>
          );
        })}
      </section>
      <section>
        <h2>Optional Google reports</h2>
        {[
          [
            "Google Search Console",
            d.google ? "Credentials configured" : "Setup needed",
            "Verify each domain and grant the service account access. Enable the Search Console API for organic search queries, impressions and position.",
            "https://search.google.com/search-console",
          ],
          [
            "Google Analytics 4 / Firebase",
            d.google ? "Check property access" : "Setup needed",
            "Link your Android app to Analytics. Enable the Analytics Data API, grant the service account Viewer access and enter the dedicated numeric property ID under Edit site.",
            "https://analytics.google.com/",
          ],
          [
            "Google Play Console",
            d.google && d.play ? "Check report access" : "Setup needed",
            "Give the service account access to download reports. Set PLAY_REPORT_BUCKET to the pubsite_prod_rev_… bucket name and add the package name under Edit site.",
            "https://play.google.com/console",
          ],
        ].map(([name, state, text, url]) => (
          <div className="provider" key={name}>
            <div>
              <h3>{name}</h3>
              <small>{state}</small>
              <p>{text}</p>
            </div>
            <a href={url} target="_blank" rel="noreferrer">
              Open <ExternalLink />
            </a>
          </div>
        ))}
      </section>
      <section>
        <h2>Google account setup</h2>
        {d.hosted ? (
          <p>
            Use Cloudflare Worker secrets to set GOOGLE_SERVICE_ACCOUNT to the
            Google Cloud service account JSON and PLAY_REPORT_BUCKET to the
            report bucket name. Never paste credentials into a website.
          </p>
        ) : (
          <p>
            Use one Google Cloud service account for all three reports. Store
            its JSON file privately on this computer. In the Launchbase .env
            file, set GOOGLE_APPLICATION_CREDENTIALS to its file path, then
            restart Launchbase. Keep credentials out of your website code.
          </p>
        )}
        <a
          href="https://console.cloud.google.com/iam-admin/serviceaccounts"
          target="_blank"
          rel="noreferrer"
        >
          Google Cloud <ArrowUpRight />
        </a>
      </section>
    </>
  );
}
function External({ a, search, data: d, go, edit, sample }) {
  const [reports, save] = use({});
  useEffect(() => {
    if (sample || !d.google) return;
    const keys = search
      ? ["search"]
      : [a.pkg && d.play && "play", a.property && "ga"].filter(Boolean);
    keys.forEach((k) =>
      api(k + "/" + a.id)
        .then((x) => save((z) => ({ ...z, [k]: x })))
        .catch((e) => save((z) => ({ ...z, [k]: { error: e.message } }))),
    );
  }, [a.pkg, a.property, a.domain, d.google, d.play]);
  if (sample)
    return <section>External accounts are unavailable in the sample.</section>;
  const q = reports.search,
    ga = reports.ga,
    p = reports.play;
  function setup(text) {
    return (
      <>
        <p>{text}</p>
        <div className="actions">
          <button onClick={() => go("Settings")}>Connection details</button>
          <button onClick={() => edit("edit")}>Edit site</button>
        </div>
      </>
    );
  }
  if (search)
    return (
      <section>
        <h2>Google Search · Last 28 days</h2>
        {!d.google || q?.error ? (
          setup(
            q?.error ||
              "Connect Google Search Console to see this domain’s organic search performance.",
          )
        ) : !q ? (
          <p>Loading…</p>
        ) : q.queries?.length ? (
          <div className="overflow">
            <table>
              <thead>
                <tr>
                  {[
                    "Top queries",
                    "Clicks",
                    "Impressions",
                    "CTR",
                    "Avg. position",
                  ].map((t) => (
                    <th key={t}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {q.queries.map((x) => (
                  <tr key={x.keys[0]}>
                    <td>{x.keys[0]}</td>
                    <td>{fmt(x.clicks)}</td>
                    <td>{fmt(x.impressions)}</td>
                    <td>{(x.ctr * 100).toFixed(1)}%</td>
                    <td>{x.position.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No search terms reported.</p>
        )}
      </section>
    );
  const rows =
    p && !p.error
      ? Object.entries(p).sort(([a], [b]) => b.localeCompare(a))
      : [];
  const sum = (k) => rows.reduce((n, [, v]) => n + v[k], 0);
  return (
    <>
      <section>
        <h2>Google Play · This month</h2>
        <p>{a.pkg || "No Android package linked"}</p>
        {!a.pkg || !d.google || !d.play || p?.error ? (
          setup(
            p?.error ||
              "Connect Play Console and add a package to see actual device installs and removals from all sources.",
          )
        ) : !p ? (
          <p>Loading…</p>
        ) : !rows.length ? (
          <p>No install report yet.</p>
        ) : (
          <>
            <Mini
              items={[
                ["Device installs", sum("installs")],
                ["Uninstalls", sum("uninstalls")],
                ["Net installs", sum("installs") - sum("uninstalls")],
              ]}
            />
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Installs</th>
                  <th>Uninstalls</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([day, x]) => (
                  <tr key={day}>
                    <td>{day}</td>
                    <td>{x.installs}</td>
                    <td>{x.uninstalls}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </section>
      <section>
        <h2>GA4 property · Last 30 days</h2>
        {!a.property || !d.google || ga?.error ? (
          setup(
            ga?.error ||
              "Link a Firebase or Google Analytics property to monitor active users and app engagement.",
          )
        ) : !ga ? (
          <p>Loading…</p>
        ) : (
          <Mini
            items={[
              "Active users",
              "New users",
              "Screen & page views",
              "Events",
            ].map((x, i) => [x, fmt(+ga[i])])}
          />
        )}
      </section>
    </>
  );
}
function Modal({ kind, site: a, db, close, edit, refresh, go }) {
  const [err, fail] = use(""),
    [busy, wait] = use(false),
    [category, set] = use(a.category || "Website");
  const ref = useRef();
  useEffect(() => {
    ref.current.showModal();
  }, []);
  async function submit(e) {
    e.preventDefault();
    wait(true);
    fail("");
    try {
      if (kind === "delete") {
        await api("apps/" + a.id, undefined, "DELETE");
        await refresh();
        go(db.dashboard ? "Websites" : "Overview");
        return;
      }
      const x = Object.fromEntries(new FormData(e.currentTarget));
      const next = await api("apps", {
        ...x,
        id: a.id,
        name:
          x.name.trim() ||
          new URL(/^https?:\/\//i.test(x.url) ? x.url : "https://" + x.url)
            .hostname,
        category,
        pkg: category === "Android app" ? x.pkg.trim() : "",
      });
      await refresh();
      if (kind === "add") go("Overview", next.id);
      else close();
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <dialog ref={ref} onCancel={close}>
      <div className="row">
        <h2>
          {
            {
              add: "Add website",
              edit: "Edit site",
              delete: "Delete site?",
            }[kind]
          }
        </h2>
        <Button aria-label="Close" icon={X} onClick={close} />
      </div>
      <form onSubmit={submit}>
        {kind === "delete" && db.dashboard ? (
          <p>
            This removes{" "}
            <b>
              {a.name} ({a.domain})
            </b>{" "}
            from this computer's list. Your real website stays online. To also
            delete its visits, delete it in your{" "}
            <a href={db.dashboard} target="_blank" rel="noreferrer">
              online dashboard
            </a>
            .
          </p>
        ) : kind === "delete" ? (
          <p>
            This permanently removes{" "}
            <b>
              {a.name} ({a.domain})
            </b>{" "}
            and its tracking history from Launchbase and Supabase. Your deployed
            website and Google accounts stay unchanged.
          </p>
        ) : (
          <>
            <label>
              Website URL
              <input
                required
                name="url"
                placeholder="your-product.pages.dev"
                defaultValue={a.domain}
              />
            </label>
            {kind === "add" && (
              <p>
                All websites use your shared Supabase connection. Sites with the
                shared tracker start reporting automatically.
              </p>
            )}
            <details open={kind === "edit"}>
              <summary>Website and app details</summary>
              <label>
                Display name
                <input
                  name="name"
                  defaultValue={a.name}
                  placeholder="Use domain name"
                />
              </label>
              <label>
                Site type
                <select value={category} onChange={(e) => set(e.target.value)}>
                  {["Website", "Product", "Android app"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              {category === "Android app" && (
                <label>
                  Android package
                  <input
                    name="pkg"
                    placeholder="com.example.app"
                    defaultValue={a.pkg}
                  />
                </label>
              )}
              <label>
                GA4 property ID (optional)
                <input
                  name="property"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  defaultValue={a.property}
                />
              </label>
            </details>
          </>
        )}
        <div className="actions">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button
            disabled={busy}
            className={kind === "delete" ? "destructive" : "primary"}
          >
            {busy
              ? "Working…"
              : kind === "delete"
                ? "Delete site"
                : kind === "add"
                  ? "Add to dashboard"
                  : "Save changes"}
          </button>
        </div>
      </form>
      {err && <p role="alert">{err}</p>}
    </dialog>
  );
}
function download(r, days, a, sample) {
  const cols = metrics
    .map(([k]) => k)
    .concat(["main", "play", "repeat", "depth", "deep", "bounce"]);
  const text = [
    "Date UTC," + cols.join(","),
    ...r.series.map((v, i) =>
      [
        new Date(Date.now() - (days - i - 1) * 86400000)
          .toISOString()
          .slice(0, 10),
        ...cols.map((k) => v[k]),
      ].join(","),
    ),
  ].join("\n");
  const link = document.createElement("a");
  link.download =
    (sample ? "sample-" : "") +
    (a?.domain || "all-sites") +
    "-" +
    days +
    "d.csv";
  link.href = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
createRoot(document.getElementById("root")).render(<Dashboard />);

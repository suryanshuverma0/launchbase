import React, { useState, useEffect } from "react";
import {
  Check,
  Plus,
  ArrowUpRight,
  Sparkles,
  ChevronDown,
  RefreshCw,
  ChartColumn,
  PenLine,
  Eye,
  Trash2,
} from "lucide-react";
import { api } from "./api";
import "./home.css";
function Logo({ a }) {
  const [broken, fail] = useState(false);
  return a.icon && !broken ? (
    <img
      className="logo"
      crossOrigin="anonymous"
      src={a.icon}
      alt=""
      onError={() => fail(true)}
    />
  ) : (
    <span className="logo" style={{ background: a.color }}>
      {a.name[0]}
    </span>
  );
}
const labels = {
  claude: "Claude",
  codex: "ChatGPT (Codex)",
  agy: "Gemini (Antigravity)",
};
export const deleteQuestion = (a) =>
  "Delete " +
  a.name +
  " from My products?" +
  (a.published
    ? " The live website stays online until you delete it in Cloudflare."
    : "");
export function Accounts({ notify }) {
  const [accounts, set] = useState({}),
    [expanded, open] = useState(false);
  const load = () =>
    api("accounts")
      .then(set)
      .catch((e) => notify(e.message));
  useEffect(() => {
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, []);
  return (
    <div className="providers">
      <button className="providerButton" onClick={() => open(!expanded)}>
        <Sparkles />
        AI accounts <ChevronDown />
      </button>
      {expanded && (
        <div className="providerPopover">
          <div className="between">
            <b>AI accounts</b>
            <button className="plain" title="Refresh sign-ins" onClick={load}>
              <RefreshCw />
            </button>
          </div>
          <p className="providerNote">
            Launchbase is free. Use your own paid Claude, ChatGPT or Gemini
            plan. No API key needed.
          </p>
          {["claude", "codex", "agy"].map((name) => {
            const x = accounts[name];
            return (
              <div className="accountRow" key={name}>
                <div>
                  <b>{labels[name]}</b>
                  <small>
                    {x?.connected
                      ? name === "claude"
                        ? "Claude " + x.plan
                        : x.plan
                      : x?.installed
                        ? "Use your subscription"
                        : "Not installed on this computer"}
                  </small>
                </div>
                {x?.connected ? (
                  <span className="connected">
                    <Check size={14} />
                    Signed in
                  </span>
                ) : (
                  <button
                    disabled={!x?.installed}
                    onClick={async () => {
                      try {
                        await api("connect/" + name, {});
                        notify(
                          "Finish signing in through the official CLI, then refresh.",
                        );
                      } catch (e) {
                        notify(e.message);
                      }
                    }}
                  >
                    Sign in
                  </button>
                )}
              </div>
            );
          })}
          <small>
            Uses your existing sign-ins on this computer. Each provider has its
            own usage limits.
          </small>
        </div>
      )}
    </div>
  );
}
export function Home({ drafts, open, stats, notify, refresh }) {
  const [query, set] = useState("");
  async function remove(a) {
    if (!confirm(deleteQuestion(a))) return;
    try {
      await api("drafts/" + a.id, undefined, "DELETE");
      await refresh();
      notify(a.name + " was deleted.");
    } catch (e) {
      notify(e.message);
    }
  }
  const list = drafts.filter((a) =>
    (a.name + " " + a.published).toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <div className="appHome">
      <div className="between wrap">
        <h1>
          My products <span className="count">{drafts.length}</span>
        </h1>
        <div className="flex">
          {drafts.length > 3 && (
            <input
              placeholder="Find a product"
              value={query}
              onChange={(e) => set(e.target.value)}
            />
          )}
          <Accounts notify={notify} />
        </div>
      </div>
      <div className="homeGrid">
        {list.map((a) => (
          <section className="homeTile" key={a.id}>
            <div className="between">
              <div className="flex">
                <Logo a={a} />
                <div>
                  <h2>{a.name}</h2>
                  <small>{a.published || "Draft, not published"}</small>
                </div>
              </div>
              <a
                title={(a.published ? "Open live site " : "Preview ") + a.name}
                aria-label={
                  (a.published ? "Open live site " : "Preview ") + a.name
                }
                href={a.published ? "https://" + a.published : "/site/" + a.id}
                target="_blank"
                rel="noreferrer"
              >
                {a.published ? <ArrowUpRight /> : <Eye />}
              </a>
            </div>
            <button
              className="homeArt"
              aria-label={"Open " + a.name + " chat"}
              onClick={() => open(a.id, "Chat")}
              style={{
                "--ink": a.color,
                backgroundColor: a.dark ? "#101122" : "#eeefff",
                color: a.dark ? "white" : "#181a34",
              }}
            >
              <div>
                <strong>{a.headline || a.name}</strong>
                <span>
                  {a.pages} {a.pages > 1 ? "pages" : "page"}
                </span>
              </div>
              {a.shot && <img crossOrigin="anonymous" src={a.shot} alt="" />}
            </button>
            <div className="tileActions">
              <button className="primary" onClick={() => open(a.id, "Chat")}>
                <Sparkles />
                Design with AI
              </button>
              <button onClick={() => open(a.id)}>
                <PenLine />
                Edit
              </button>
              <button
                disabled={!a.published}
                title={a.published ? "" : "Publish to see visitors"}
                onClick={() => stats(a.analyticsId)}
              >
                <ChartColumn />
                Visitors
              </button>
              <button
                className="danger tileDelete"
                title="Delete"
                aria-label={"Delete " + a.name}
                onClick={() => remove(a)}
              >
                <Trash2 />
              </button>
            </div>
          </section>
        ))}
        <button className="addTile" onClick={() => open("new")}>
          <span>
            <Plus />
          </span>
          <b>Add a product</b>
          <small>Play Store, GitHub, website or a folder</small>
        </button>
      </div>
    </div>
  );
}

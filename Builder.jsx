import React, { useState, useEffect } from "react";
import { api } from "./api";
import { Editor } from "./Editor";
import { Home } from "./Home";
import "./builder.css";
// My products and the website editor. Runs only on the owner's computer, where the AI sign-ins are.
export default function Builder({ edit, open, close, stats, refresh }) {
  const [drafts, list] = useState(null),
    [initial, load] = useState(null),
    [msg, notify] = useState("");
  const reload = () => api("drafts").then(list);
  const fail = (e) => notify(e.message);
  useEffect(() => {
    reload().catch(fail);
  }, [edit?.id]);
  useEffect(() => {
    load(edit?.id === "new" ? {} : null);
    if (!edit || edit.id === "new") return;
    let stale = false;
    api("drafts/" + edit.id)
      .then((x) => !stale && load(x))
      .catch((e) => {
        if (stale) return;
        fail(e);
        close();
      });
    return () => (stale = true);
  }, [edit?.id, edit?.key]);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => notify(""), 8000);
    return () => clearTimeout(t);
  }, [msg]);
  const ctx = { drafts: drafts || [], open, close, stats, notify };
  return (
    <>
      {!edit ? (
        drafts ? (
          <Home {...ctx} refresh={() => Promise.all([reload(), refresh()])} />
        ) : (
          <p>Loading your products…</p>
        )
      ) : initial ? (
        <Editor
          {...ctx}
          key={edit.id + edit.key}
          initial={initial}
          view={edit.view}
          refresh={() => Promise.all([reload(), refresh()])}
        />
      ) : (
        <p className="edLoading">Opening the editor…</p>
      )}
      {msg && (
        <button className="toast" role="alert" onClick={() => notify("")}>
          {msg}
        </button>
      )}
    </>
  );
}

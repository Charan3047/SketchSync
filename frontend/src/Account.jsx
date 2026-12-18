import React, { useState, useEffect } from "react";
import { api, go } from "./api";
import App from "./App";
import { Logo } from "./BoardControls";
import { newBoard } from "./model";
import { initialTheme } from "./theme";
import { Copy, UserPlus, Trash2 } from "lucide-react";

document.documentElement.dataset.bsTheme = initialTheme();
export default function Account() {
  const [user, setUser] = useState(),
    [selected, choose] = useState(),
    [busy, wait] = useState(true),
    [error, warn] = useState(""),
    [signup, toggle] = useState(false);
  const link = location.hash.match(/^#join=([0-9a-f-]{72})$/)?.[1];
  async function load(afterAuth = false) {
    const s = await api("/session");
    window.sketchSyncIce = s.ice || [];
    setUser(s.user);
    if (!s.user) {
      if (afterAuth)
        throw Error(
          "Drawn couldn't keep you signed in. Allow cookies for this site and sign in again.",
        );
      return;
    }
    if (link) return;
    const list = await api("/boards");
    const id = new URLSearchParams(location.search).get("board");
    const match = list.find((b) => b.id === id);
    if (id && !match)
      throw Error("This board is unavailable. Ask its owner for access.");
    if (match || list.length) choose(match || list[0]);
    else {
      const blank = newBoard();
      const created = await api("/boards", blank);
      choose({ ...created, title: blank.title, permission: "owner" });
    }
  }
  useEffect(() => {
    load()
      .catch((e) => warn(e.message))
      .finally(() => wait(false));
  }, []);
  async function submit(e) {
    e.preventDefault();
    warn("");
    wait(true);
    const body = Object.fromEntries(new FormData(e.currentTarget));
    try {
      if (user && link) {
        const result = await api("/redeem", { token: link });
        location.replace("/?board=" + result.id);
        return;
      }
      await api(signup ? "/signup" : "/login", body);
      await load(true);
    } catch (err) {
      warn(err.message);
    } finally {
      wait(false);
    }
  }
  if (selected && user) return <App account={user} initialBoard={selected} />;
  return (
    <main className="accountPage">
      <section className="accountCard">
        <Logo full />
        {busy ? (
          <p role="status">Opening workspace…</p>
        ) : user && !link ? (
          <>
            <h1>Board unavailable</h1>
            <button className="control primary" onClick={() => go()}>
              Open my workspace
            </button>
          </>
        ) : (
          <form onSubmit={submit}>
            <h1>
              {user
                ? "Board invitation"
                : signup
                  ? "Create your account"
                  : "Sign in to Drawn"}
            </h1>
            {link && (
              <p>
                {user
                  ? "Join as @" +
                    user.username +
                    " using this one-time invitation."
                  : "Sign in or create an account to accept your invitation."}
              </p>
            )}
            {!user && (
              <>
                {signup && (
                  <label>
                    Display name
                    <input
                      name="name"
                      maxLength="28"
                      className="form-control"
                      required
                      autoComplete="name"
                    />
                  </label>
                )}
                <label>
                  Username
                  <input
                    name="username"
                    className="form-control"
                    required
                    minLength={3}
                    maxLength={32}
                    autoComplete="username"
                    placeholder="username"
                  />
                </label>
                <label>
                  Password
                  <input
                    name="password"
                    className="form-control"
                    required
                    minLength={8}
                    type="password"
                    placeholder="8 characters or more"
                    autoComplete={signup ? "new-password" : "current-password"}
                  />
                </label>
              </>
            )}
            <button className="control primary w-100 mt-3">
              {user ? "Join board" : signup ? "Create account" : "Sign in"}
            </button>
            {user ? (
              <button
                type="button"
                className="control w-100"
                onClick={() => go()}
              >
                Decline
              </button>
            ) : (
              <button
                type="button"
                className="control w-100 mt-2"
                onClick={() => {
                  toggle(!signup);
                  warn("");
                }}
              >
                {signup ? "Sign in instead" : "Create an account"}
              </button>
            )}
          </form>
        )}
        {error && (
          <p className="danger" role="alert">
            {error}
          </p>
        )}
      </section>
    </main>
  );
}

export function Access({ board, peers, profile }) {
  const [members, show] = useState([]),
    [username, setName] = useState(""),
    [role, grant] = useState("viewer"),
    [url, setUrl] = useState(""),
    [message, tell] = useState("");
  const base = "/boards/" + board.id,
    owner = board.permission === "owner";
  async function refresh() {
    if (owner) show(await api(base + "/members"));
  }
  useEffect(() => {
    refresh().catch((e) => tell(e.message));
  }, []);
  async function perform(task) {
    tell("");
    try {
      await task();
    } catch (e) {
      tell(e.message);
    }
  }
  function manage(name, r) {
    perform(async () => {
      await api(base + "/members", { username: name, role: r });
      setName("");
      await refresh();
      tell("Board access updated.");
    });
  }
  return (
    <>
      {owner ? (
        <>
          <label>
            Permission
            <select
              value={role}
              onChange={(e) => {
                grant(e.target.value);
                setUrl("");
              }}
            >
              <option value="viewer">Viewer</option>
              <option value="editor">Editor</option>
            </select>
          </label>
          <form
            className="d-flex gap-2 my-2"
            onSubmit={(e) => {
              e.preventDefault();
              manage(username, role);
            }}
          >
            <input
              className="form-control"
              placeholder="Existing username"
              aria-label="Username to invite"
              required
              value={username}
              onChange={(e) => setName(e.target.value)}
            />
            <button className="control primary">
              <UserPlus size={16} />
              Add
            </button>
          </form>
          <p>
            Viewers can chat and join voice. Editors can also change drawings
            and restore checkpoints.
          </p>
          <button
            className="control primary w-100"
            onClick={() =>
              perform(async () => {
                const { token } = await api(base + "/links", { role });
                setUrl(location.origin + "/#join=" + token);
              })
            }
          >
            Create one-time {role} link
          </button>
          {url && (
            <div className="d-flex gap-1 mt-2">
              <input
                aria-label="Invitation link"
                className="form-control"
                onFocus={(e) => e.target.select()}
                value={url}
                readOnly
              />
              <button
                className="control"
                aria-label="Copy invitation link"
                onClick={() =>
                  perform(async () => {
                    if (!navigator.clipboard)
                      return tell("Select the link and copy it manually.");
                    await navigator.clipboard.writeText(url);
                    tell("Copied.");
                  })
                }
              >
                <Copy size={18} />
              </button>
            </div>
          )}
          <p>
            Links expire in 24 hours.{" "}
            <button
              className="text-decoration-underline"
              onClick={() =>
                perform(async () => {
                  await api(base + "/links", undefined, "DELETE");
                  setUrl("");
                  tell("Unused links cancelled.");
                })
              }
            >
              Cancel unused links
            </button>
          </p>
          {message && <p role="status">{message}</p>}
          <h3>Board members</h3>
          {members.map((m) => (
            <label key={m.id}>
              <span className="text-truncate me-auto">@{m.username}</span>
              {m.permission === "owner" ? (
                <small>Owner</small>
              ) : (
                <>
                  <select
                    aria-label={"Permission for " + m.username}
                    value={m.permission}
                    onChange={(e) => manage(m.username, e.target.value)}
                  >
                    <option value="editor">Editor</option>
                    <option value="viewer">Viewer</option>
                  </select>
                  <button
                    aria-label={"Remove " + m.username}
                    className="control danger"
                    onClick={() => manage(m.username, "remove")}
                  >
                    <Trash2 size={17} />
                  </button>
                </>
              )}
            </label>
          ))}
        </>
      ) : (
        <p>Ask the board owner to add people or change permissions.</p>
      )}
      <hr />
      <h3>Online now</h3>
      <label>
        {profile} (you)<small>{board.permission}</small>
      </label>
      {Object.entries(peers).map(([id, p]) => (
        <label key={id}>
          {p.name || "Member"}
          <small>{p.viewer ? "viewer" : "editor"}</small>
        </label>
      ))}
    </>
  );
}

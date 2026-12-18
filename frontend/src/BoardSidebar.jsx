import React, { useEffect, useRef } from "react";
import { Send, X } from "lucide-react";
import { sessionId } from "./model.js";
import { participantColour } from "./presence.js";

export default function BoardSidebar({
  tab,
  setTab,
  close,
  account,
  profile,
  peers,
  showNames,
  messages,
  draft,
  setDraft,
  online,
  send,
}) {
  const log = useRef(null);
  const atBottom = useRef(true);
  useEffect(() => {
    if (tab === "chat" && log.current && atBottom.current)
      log.current.scrollTop = log.current.scrollHeight;
  }, [tab, messages]);
  const members = [
    [sessionId, { name: profile }],
    ...Object.entries(peers).filter(([, p]) => p.name),
  ];
  return (
    <aside className="board-sidebar" aria-label="Board conversation">
      <div className="sidebar-tabs">
        {["chat", "people"].map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={tab === value}
            onClick={() => {
              atBottom.current = true;
              setTab(value);
            }}
          >
            {value === "chat" ? "Chat" : "People"}
          </button>
        ))}
        <button
          type="button"
          className="control"
          aria-label="Close chat"
          title="Close chat"
          onClick={close}
        >
          <X size={17} />
        </button>
      </div>
      {tab === "people" ? (
        <ul className="online-members" aria-label="People online">
          {members.map(([id, member]) => (
            <li key={id}>
              <span
                aria-hidden="true"
                style={{ background: participantColour(id) }}
              >
                {Array.from(member.name)[0]}
              </span>
              {member.name}
              {id === sessionId && <small>You</small>}
            </li>
          ))}
        </ul>
      ) : (
        <>
          <div
            className="chat-log"
            role="log"
            aria-label="Messages"
            ref={log}
            onScroll={(e) => {
              const el = e.currentTarget;
              atBottom.current =
                el.scrollHeight - el.clientHeight - el.scrollTop < 36;
            }}
          >
            {!messages.length && <p className="nochat">No messages yet</p>}
            {messages.map((m) => (
              <article
                className={m.authorId === account.id ? "outgoing" : ""}
                key={m.id}
              >
                <div className="message-meta">
                  {showNames && <b>{m.name}</b>}
                  <time>
                    {new Date(m.time).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </time>
                </div>
                <div className="bubble">{m.text}</div>
              </article>
            ))}
          </div>
          <form
            className="chat-compose"
            onSubmit={(e) => {
              e.preventDefault();
              if (online && draft.trim()) {
                atBottom.current = true;
                send(draft.trim());
                setDraft("");
              }
            }}
          >
            <input
              aria-label="Message"
              placeholder="Message…"
              maxLength={2000}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <button
              type="submit"
              className="control"
              aria-label="Send message"
              disabled={!online || !draft.trim()}
            >
              <Send size={18} />
            </button>
          </form>
        </>
      )}
    </aside>
  );
}

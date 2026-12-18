import { normalizeShape } from "./model";
import { api, go } from "./api";
import BoardSidebar from "./BoardSidebar";
import { importImage } from "./images";
import { Access } from "./Account";
import React, { useState, useEffect, useRef } from "react";
import {
  Sun,
  Moon,
  ImagePlus,
  Scan,
  Minimize,
  ChevronDown,
  Undo2,
  Redo2,
  Plus,
  Minus,
  Maximize,
  MousePointer2,
  Hand,
  Pencil,
  Highlighter,
  Eraser,
  Square,
  Circle,
  MoveUpRight,
  Type,
  StickyNote,
  Download,
  Share2,
  MessageCircle,
  Mic,
  MicOff,
  HelpCircle,
  X,
  Trash2,
  Copy,
  FolderOpen,
  FilePlus2,
  Upload,
  Check,
  CloudCheck,
  CloudOff,
  PanelTop,
  History,
  PenLine,
  SlidersHorizontal,
} from "lucide-react";
import { darkPaper, visibleInk, initialTheme, themeKey } from "./theme.js";
import Canvas from "./Canvas";
import { newBoard, uid, validateImport, translate, sessionId } from "./model";
import { starter, withoutTemplate } from "./starter";
import { brushStyle, changeBrush, loadBrush, rememberBrush } from "./brush";
import StrokePanel from "./StrokePanel";
import { createTransport } from "./transport";
import useVoice from "./useVoice";
import { download, region } from "./export";
import { wrappedLines } from "./drawing";

const tools = [
  ["select", MousePointer2, "Select", "V"],
  ["pan", Hand, "Pan", "H"],
  ["pen", Pencil, "Pen", "P"],
  ["highlighter", Highlighter, "Highlighter", "M"],
  ["eraser", Eraser, "Eraser", "E"],
  ["rectangle", Square, "Rectangle", "R"],
  ["ellipse", Circle, "Ellipse", "O"],
  ["line", Minus, "Line", "L"],
  ["arrow", MoveUpRight, "Arrow", "A"],
  ["text", Type, "Text", "T"],
  ["note", StickyNote, "Sticky note", "N"],
];
const swatches = [
  ["Charcoal", "#282835"],
  ["Violet", "#7849ed"],
  ["Blue", "#3981ef"],
  ["Green", "#29b581"],
  ["Yellow", "#ffbf35"],
  ["Orange", "#fb7251"],
  ["Pink", "#ed659a"],
];
const paper = ["#ffea93", "#fbc8dc", "#bfead9", "#c3dfff", "#dacbff"];
const clamp = (z) => Math.min(4, Math.max(0.1, z));
function Btn({ label, active, icon: I, children, className = "", ...rest }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={"control " + className + (active ? " active" : "")}
      {...rest}
    >
      {I && <I size={20} strokeWidth={1.9} />}
      {children}
    </button>
  );
}
function Modal({ title, children, close }) {
  const ref = useRef();
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section>
        <div className="rowbar">
          <h2>{title}</h2>
          <Btn icon={X} label="Close" onClick={close} />
        </div>
        {children}
      </section>
    </dialog>
  );
}
export function Logo() {
  return (
    <svg
      width="35"
      height="35"
      viewBox="0 0 38 38"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M8 17C12 10 26 2 28 6C31 11 3 21 5 27C7 32 31 12 33 18C35 23 16 35 13 32C11 30 20 26 27 26"
        stroke="#7247ef"
        strokeWidth="4.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
export default function App({ account, initialBoard }) {
  const [theme, setTheme] = useState(initialTheme);
  const isDark = theme === "dark";
  function toggleTheme() {
    const next = isDark ? "light" : "dark";
    setTheme(next);
    try {
      localStorage.setItem(themeKey, next);
    } catch {
      /* Local preference only. */
    }
  }
  React.useLayoutEffect(() => {
    document.documentElement.dataset.bsTheme = theme;
    document.querySelector('meta[name="theme-color"]').content = isDark
      ? "#181923"
      : "#ffffff";
  }, [theme, isDark]);
  useEffect(() => {
    function syncTheme(e) {
      if (e.key === themeKey) setTheme(initialTheme());
    }
    window.addEventListener("storage", syncTheme);
    return () => window.removeEventListener("storage", syncTheme);
  }, []);
  const [board, setBoard] = useState(() => ({
      ...newBoard(),
      ...initialBoard,
    })),
    [tool, setTool] = useState("select"),
    [zoom, setZoom] = useState(1),
    [grid, setGrid] = useState(true),
    [selected, select] = useState(null);
  const [chatOpen, setChatOpen] = useState(true);
  const [chatTab, setChatTab] = useState("chat");
  const [focusMode, setFocusMode] = useState(false);
  const chatVisible = chatOpen && !focusMode;
  const readingChat = chatVisible && chatTab === "chat";
  useEffect(() => {
    if (readingChat) setUnread(0);
  }, [readingChat]);
  const [settings, setSettings] = useState(loadBrush);
  const [preview, setPreview] = useState(null);
  const config = brushStyle(settings, tool);
  const firstLoad = useRef(true);
  useEffect(() => {
    rememberBrush(settings);
  }, [settings]);
  const cleaned = React.useMemo(
    () => withoutTemplate(board.objects),
    [board.objects],
  );
  const hasTemplate = cleaned.length < board.objects.length;
  const [panel, open] = useState(""),
    [modal, show] = useState(""),
    [toast, setToast] = useState(""),
    [saved, setSaved] = useState(false),
    [online, setOnline] = useState(false),
    [boards, setBoards] = useState([]),
    [device, setDevice] = useState(""),
    [search, setSearch] = useState("");
  const [profile, setProfile] = useState(account.name),
    [draft, setDraft] = useState(""),
    [edit, setEdit] = useState(null),
    [peers, setPeers] = useState({}),
    [msg, setMsg] = useState(""),
    [unread, setUnread] = useState(0);
  const [format, fmt] = useState("png"),
    [scope, setScope] = useState("all"),
    [scale, setScale] = useState(2),
    [transparent, setTransparent] = useState(false),
    [busy, setBusy] = useState(false);
  const viewOnly = board.permission === "viewer" || !online;
  const base = "/boards/" + board.id;
  async function refreshVersions() {
    try {
      setSnapshots(await api(base + "/versions"));
    } catch (e) {
      notify(e.message);
    }
  }
  async function logout() {
    if (!saved && !confirm("Changes may still be pending. Sign out?")) return;
    voice.leave();
    try {
      await api("/logout", {});
      location.replace("/");
    } catch (e) {
      notify(e.message);
    }
  }
  const [snapshots, setSnapshots] = useState([]);
  const transport = useRef(),
    canvas = useRef(),
    undo = useRef([]),
    redo = useRef([]),
    file = useRef(),
    timer = useRef(),
    events = useRef(),
    lastMove = useRef(0),
    cursorTimer = useRef(),
    imageFile = useRef(),
    panelRef = useRef(),
    copied = useRef();
  const current = board.objects.find((o) => o.id === selected);
  const notify = (text) => {
    setToast(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(""), 3200);
  };
  const cfg = (patch) => setSettings((c) => ({ ...c, ...patch }));
  const visiblePreview =
    panel === "stroke" && preview?.id === (current?.id || tool)
      ? preview.patch
      : null;
  const styled = { ...(current || config), ...visiblePreview };
  const displayBoard =
    current && visiblePreview
      ? {
          ...board,
          objects: board.objects.map((o) => (o === current ? styled : o)),
        }
      : board;
  function styleChange(patch) {
    setPreview(null);
    if (current) {
      if (Object.keys(patch).some((k) => current[k] !== patch[k]))
        update({ ...current, ...patch });
    } else {
      setSettings((c) => changeBrush(c, tool, patch));
      if (["pan", "select", "eraser"].includes(tool)) setTool("pen");
    }
  }
  useEffect(() => {
    setPreview(null);
  }, [panel, selected, tool]);
  const send = (...args) => transport.current?.send(...args);
  const voice = useVoice(send, board.id, notify);
  const menu = (p) => {
    open(panel === p ? "" : p);
  };
  function toggleFocus() {
    open("");
    setFocusMode((active) => !active);
  }
  const close = () => {
    show("");
    open("");
  };
  const dialog = (m, value = "") => {
    open("");
    show(m);
    if (m === "Export board") setScope("all");
    if (m === "My boards")
      api("/boards")
        .then(setBoards)
        .catch((e) => notify(e.message));
    if (m === "Version history") refreshVersions();
    setDraft(value);
  };
  const choose = (t) => {
    if (viewOnly && t !== "pan") return;
    setTool(t);
    select(null);
    open("");
  };
  const apply = (op) => {
    if (!online) {
      notify("Waiting for the server.");
      return;
    }
    send("op", op);
  };
  function commit(op, inverse) {
    if (viewOnly) return;
    undo.current = [...undo.current.slice(-79), [op, inverse]];
    redo.current = [];
    apply(op);
  }
  function step(back = true) {
    if (viewOnly) return;
    const from = back ? undo : redo,
      to = back ? redo : undo,
      item = from.current.pop();
    if (!item) return;
    apply(item[back ? 1 : 0]);
    to.current.push(item);
    select(null);
  }
  function meta(patch) {
    commit(
      { type: "meta", patch },
      {
        type: "meta",
        patch: Object.fromEntries(Object.keys(patch).map((k) => [k, board[k]])),
      },
    );
  }
  function update(o) {
    commit({ type: "update", object: o }, { type: "update", object: current });
  }
  function del() {
    if (current) {
      commit(
        { type: "remove", id: current.id },
        { type: "add", object: current },
      );
      select(null);
    }
  }
  function duplicate(o) {
    if (!o || viewOnly) return;
    const obj = { ...translate(o, 30, 30), id: uid() };
    commit({ type: "add", object: obj }, { type: "remove", id: obj.id });
    setTool("select");
    select(obj.id);
  }
  async function changeBoard(next) {
    if (!saved) {
      notify("Wait for the board to finish saving.");
      return;
    }
    try {
      if (next.permission && !next.objects) return go(next.id);
      const created = await api("/boards", {
        title: next.title.slice(0, 120),
        objects: next.objects,
        background: next.background,
      });
      go(created.id);
    } catch (e) {
      notify(e.message);
    }
  }
  useEffect(() => {
    document.title = board.title + " · SketchSync";
    history.replaceState(null, "", "/?board=" + board.id);
  }, [board.id, board.title]);
  useEffect(() => {
    if (saved) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saved]);
  events.current = (v) => {
    if (v.target && v.target !== sessionId) return;
    if (v.type.startsWith("voice:")) {
      voice.event(v);
      return;
    }
    if (v.type === "render") {
      if (firstLoad.current) {
        firstLoad.current = false;
        if (!v.board.objects.length && v.board.permission !== "viewer")
          setTool("pen");
        if (v.board.objects.some((o) => o.type === "art")) {
          const area = region(v.board.objects);
          const viewport = canvas.current.viewport();
          const initial = clamp(
            Math.min(
              1,
              (viewport.width - 118) / area.width,
              (viewport.height - 112) / area.height,
            ),
          );
          if (initial < 1) setZoom(initial);
        }
      }
      setBoard(v.board);
      return;
    }
    if (v.type === "status") {
      setSaved(v.saved);
      setOnline(v.online);
      if (!v.online) {
        setPeers({});
        voice.leave();
      }
      return;
    }
    if (v.type === "rejected") {
      undo.current = [];
      redo.current = [];
      notify(v.error);
      return;
    }
    if (["expired", "revoked", "deleted", "changed"].includes(v.type)) {
      voice.leave();
      setSaved(true);
      setTimeout(
        () =>
          location.replace(v.type === "changed" ? "/?board=" + board.id : "/"),
        120,
      );
      return;
    }
    if (v.type === "op") {
      if (v.payload.type === "chat" && !readingChat) setUnread((n) => n + 1);
      if (v.payload.type !== "chat") {
        redo.current = [];
        undo.current = undo.current.filter(([op]) => op.type !== "replace");
      }
    }
    if (["hello", "here", "cursor"].includes(v.type)) {
      setPeers((list) => ({
        ...list,
        [v.sender]: { ...list[v.sender], ...v.payload, last: Date.now() },
      }));
      if (v.type === "hello")
        send("here", { name: profile, viewer: viewOnly }, v.sender);
    }
    if (v.type === "bye")
      voice.event({ type: "voice:leave", sender: v.sender });
    if (v.type === "bye")
      setPeers((list) => {
        let p = { ...list };
        delete p[v.sender];
        return p;
      });
  };
  useEffect(() => {
    const channel = createTransport(board.id, (e) => events.current(e));
    transport.current = channel;
    const bye = () => channel.send("bye");
    window.addEventListener("pagehide", bye);
    const heartbeat = setInterval(() => {
      channel.send("here", { name: profile, viewer: viewOnly });
      setPeers((list) =>
        Object.fromEntries(
          Object.entries(list).filter(([, p]) => Date.now() - p.last < 30000),
        ),
      );
    }, 10000);
    return () => {
      clearInterval(heartbeat);
      clearTimeout(cursorTimer.current);
      bye();
      channel.close();
      window.removeEventListener("pagehide", bye);
    };
  }, [board.id]);
  useEffect(() => {
    const outside = (e) => {
      if (!panelRef.current?.contains(e.target) && !e.target.closest("button"))
        open("");
    };
    const shortcuts = (e) => {
      if (modal || e.target.closest("input,textarea,select,[contenteditable]"))
        return;
      const k = e.key.toLowerCase(),
        cmd = e.ctrlKey || e.metaKey;
      if (cmd && ["z", "y", "d", "s", "c", "v"].includes(k)) {
        e.preventDefault();
        if (k === "z" || k === "y") step(k === "z" && !e.shiftKey);
        if (k === "d") duplicate(current);
        if (k === "c") copied.current = current;
        if (k === "v") duplicate(copied.current);
        if (k === "s") dialog("Export board", board.title);
      } else if (!cmd && !e.altKey && k === "f") {
        if (!e.repeat) toggleFocus();
      } else if (k === "escape" && focusMode) {
        setFocusMode(false);
      } else if (k === "escape") {
        select(null);
        open("");
        choose("select");
      } else if (k === "delete" || k === "backspace") del();
      else if (!cmd && !e.altKey) {
        const t = tools.find((t) => t[3].toLowerCase() === k);
        if (t) choose(t[0]);
        if (k === "0") canvas.current.fit();
        if (k === "?") dialog("Keyboard shortcuts");
      }
    };
    window.addEventListener("keydown", shortcuts);
    window.addEventListener("pointerdown", outside);
    return () => {
      window.removeEventListener("keydown", shortcuts);
      window.removeEventListener("pointerdown", outside);
    };
  });
  function textEditor(type, p, obj) {
    setEdit(
      obj || {
        id: uid(),
        type,
        x: p.x,
        y: p.y,
        w: type === "note" ? 274 : 380,
        h: 180,
        color: config.color,
        fill: type === "note" ? paper[0] : null,
        width: config.width,
        opacity: config.opacity,
        fontSize: 32,
      },
    );
    dialog(type === "note" ? "Sticky note" : "Text", obj?.text || "");
  }
  function saveText() {
    const o = { ...edit, text: draft.trim() },
      old = board.objects.find((a) => a.id === o.id);
    const ctx = document.createElement("canvas").getContext("2d");
    ctx.font = o.fontSize + 'px "Patrick Hand"';
    if (o.hand) o.text = o.text.replace(/\n/g, " ");
    if (o.tape) o.h = Math.max(222, 110 + 45 * (o.text.split("\n").length - 1));
    else if (!o.hand) {
      const note = o.type === "note";
      o.h = Math.max(
        note ? 165 : 45,
        Math.ceil(
          wrappedLines(ctx, o.text, o.w - (note ? 40 : 0)).length *
            o.fontSize *
            1.35,
        ) + (note ? 40 : 0),
      );
    }
    commit(
      { type: old ? "update" : "add", object: o },
      old ? { type: "update", object: old } : { type: "remove", id: o.id },
    );
    choose("select");
    select(o.id);
    close();
  }
  async function exportBoard() {
    setBusy(true);
    try {
      const b =
        scope === "selection" && current && format !== "json"
          ? { ...board, objects: [current] }
          : board;
      const area =
        scope === "visible" ? canvas.current.visibleArea() : region(b.objects);
      await download(b, format, draft, area, scale, transparent);
      close();
      notify("Download prepared");
    } catch (err) {
      notify(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function insertImage(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file || viewOnly) return;
    try {
      const image = await importImage(file);
      if (!canvas.current) return;
      const area = canvas.current.visibleArea();
      const factor = Math.min(
        1,
        (area.width * 0.55) / image.width,
        (area.height * 0.55) / image.height,
      );
      const w = image.width * factor,
        h = image.height * factor;
      const o = {
        id: uid(),
        type: "image",
        src: image.src,
        x: area.x + (area.width - w) / 2,
        y: area.y + (area.height - h) / 2,
        w,
        h,
        color: "#282835",
        width: 1,
        opacity: 1,
      };
      commit({ type: "add", object: o }, { type: "remove", id: o.id });
      choose("select");
      select(o.id);
    } catch (err) {
      notify(err.message || "Could not open this image.");
    }
  }
  async function importBoard(e) {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try {
      if (f.size > 4500000) throw Error("Use a JSON file under 4.5 MB.");
      changeBoard(validateImport(JSON.parse(await f.text())));
      notify("Imported as a new board");
    } catch (err) {
      notify("Could not import. " + err.message);
    }
  }
  async function submit(e) {
    e.preventDefault();
    if (modal === "New board")
      changeBoard(newBoard(draft.trim() || "Untitled board"));
    if (modal === "Rename board")
      meta({ title: draft.trim() || "Untitled board" });
    if (modal === "Your profile") {
      try {
        const u = await api("/profile", { name: draft.trim() });
        setProfile(u.name);
        send("here");
      } catch (err) {
        notify(err.message);
        return;
      }
    }
    if (["Text", "Sticky note"].includes(modal)) saveText();
    if (modal === "Clear board" || modal === "Remove template") {
      const objects = modal === "Clear board" ? [] : cleaned;
      if (objects.length !== board.objects.length) {
        commit(
          { type: "replace", objects },
          { type: "replace", objects: board.objects },
        );
        choose("pen");
        if (!objects.length || modal === "Remove template")
          canvas.current.reset();
      }
    }
    if (modal === "Delete board") {
      try {
        await api(base, undefined, "DELETE");
        location.replace("/");
        return;
      } catch (e) {
        notify(e.message);
      }
    }
    if (modal === "Export board") {
      exportBoard();
      return;
    }
    close();
  }
  const ink = current && current.type !== "art" ? current.color : config.color;
  const color = (c) => {
    if (["art", "image"].includes(current?.type)) return;
    styleChange({ color: c });
    if (!current && ["select", "eraser", "pan"].includes(tool)) choose("pen");
  };
  const selectedText = current && ["text", "note"].includes(current.type);
  function toolButton([id, Icon, name, key]) {
    return (
      <Btn
        key={id}
        icon={Icon}
        disabled={viewOnly && id !== "pan"}
        active={tool === id}
        aria-pressed={tool === id}
        label={name + " (" + key + ")"}
        onClick={() => {
          if (tool === id && ["pen", "highlighter"].includes(id))
            menu("stroke");
          else choose(id);
        }}
      />
    );
  }
  return (
    <main
      className={
        "workspace" +
        (focusMode ? " focused" : "") +
        (chatVisible ? " with-chat" : "")
      }
    >
      <Canvas
        theme={theme}
        ref={canvas}
        board={displayBoard}
        peers={peers}
        profile={profile}
        readonly={viewOnly}
        tool={tool}
        config={config}
        zoom={zoom}
        setZoom={setZoom}
        grid={grid}
        selected={selected}
        setSelected={select}
        commit={commit}
        onText={textEditor}
        onDevice={setDevice}
        onCursor={(pos, drawing, force) => {
          function publish() {
            lastMove.current = Date.now();
            let preview = null;
            if (drawing) {
              preview = normalizeShape({ ...drawing });
              if (drawing.points) {
                const nth = Math.max(1, Math.ceil(drawing.points.length / 225));
                preview.points = drawing.points.filter(
                  (_, i) => i % nth === 0 || i === drawing.points.length - 1,
                );
              }
            }
            send("cursor", { pos, preview });
          }
          clearTimeout(cursorTimer.current);
          const delay = 50 - (Date.now() - lastMove.current);
          if (force || delay <= 0) publish();
          else cursorTimer.current = setTimeout(publish, delay);
        }}
      />
      <input
        type="file"
        hidden
        ref={file}
        accept=".json,application/json"
        onChange={importBoard}
      />
      <input
        ref={imageFile}
        type="file"
        hidden
        accept="image/png,image/jpeg,image/webp"
        onChange={insertImage}
      />
      <header>
        <div className="dock brand">
          <Btn
            label="Board menu"
            active={panel === "menu"}
            aria-expanded={panel === "menu"}
            onClick={() => menu("menu")}
          >
            <Logo />
            <ChevronDown size={12} />
          </Btn>
          <Btn
            className="titleBtn"
            label="My boards"
            onClick={() => dialog("My boards")}
          >
            <span>{board.title}</span>
          </Btn>
          <span
            className="save"
            title={saved ? "Saved to server" : "Waiting for the server"}
          >
            {saved ? (
              <CloudCheck size={19} />
            ) : (
              <CloudOff color="#cb3e44" size={19} />
            )}
          </span>
        </div>
        <div className="dock connect">
          <Btn
            label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            icon={isDark ? Sun : Moon}
            className="theme-toggle"
            onClick={toggleTheme}
          />
          <Btn
            label="Voice call"
            icon={voice.muted ? MicOff : Mic}
            active={panel === "voice" || voice.joined}
            onClick={() => menu("voice")}
          />
          <Btn
            label="Board chat"
            icon={MessageCircle}
            active={chatVisible}
            aria-expanded={chatVisible}
            onClick={() => {
              open("");
              setChatOpen(!chatOpen);
            }}
          >
            {unread > 0 && <i className="unread" />}
          </Btn>
          <Btn
            label="Share board"
            icon={Share2}
            className="primary"
            onClick={() => dialog("Share board")}
          >
            <span>Share</span>
          </Btn>
        </div>
      </header>
      {focusMode && (
        <Btn
          label="Exit focus mode (F)"
          icon={Minimize}
          className="dock exit-focus"
          onClick={toggleFocus}
        />
      )}
      <nav className="dock tools" aria-label="Drawing tools">
        {viewOnly ? (
          <>
            {toolButton(tools.find(([id]) => id === "pan"))}
            <small className="viewer-label">Viewer</small>
          </>
        ) : (
          <>
            {tools.map(toolButton)}
            <Btn
              label="Insert image"
              icon={ImagePlus}
              onClick={() => imageFile.current.click()}
            />
            <span className="divider" />
            <Btn
              label="Stroke and fill"
              className="stroke-toggle"
              active={panel === "stroke"}
              onClick={() => menu("stroke")}
            >
              <span
                style={{
                  height: Math.min(14, styled.width),
                  background: visibleInk(
                    styled.color,
                    darkPaper(theme, board.background),
                  ),
                  opacity: styled.opacity,
                }}
              />
              {!selectedText && !["art", "image"].includes(current?.type) && (
                <small>{styled.width} px</small>
              )}
              <ChevronDown size={15} />
            </Btn>
          </>
        )}
      </nav>
      <div className="dock view-controls">
        <Btn
          label="Undo (Ctrl Z)"
          icon={Undo2}
          disabled={viewOnly || !undo.current.length}
          onClick={() => step()}
        />
        <Btn
          label="Redo (Ctrl Shift Z)"
          icon={Redo2}
          disabled={viewOnly || !redo.current.length}
          onClick={() => step(false)}
        />
        <span className="divider" />
        <Btn
          label="Zoom out"
          icon={Minus}
          onClick={() => setZoom(clamp(zoom - 0.1))}
        />
        <Btn
          className="zoom-value"
          label="Reset zoom"
          onClick={() => setZoom(1)}
        >
          {Math.round(zoom * 100)}%
        </Btn>
        <Btn
          label="Zoom in"
          icon={Plus}
          onClick={() => setZoom(clamp(zoom + 0.1))}
        />
        <Btn
          label="Fit drawing to view"
          icon={Maximize}
          onClick={() => canvas.current.fit()}
        />
      </div>
      {current && (
        <div className="dock selection">
          {selectedText && (
            <Btn
              label="Edit text"
              icon={PenLine}
              onClick={() => textEditor(current.type, null, current)}
            />
          )}
          <Btn
            label="Duplicate"
            icon={Copy}
            onClick={() => duplicate(current)}
          />
          <Btn label="Delete element" icon={Trash2} onClick={del} />
        </div>
      )}
      {panel && (
        <aside ref={panelRef} className={"popoverBox " + panel}>
          {panel === "menu" ? (
            <>
              <Btn
                icon={FilePlus2}
                label="New board"
                onClick={() => dialog("New board")}
              >
                New board
              </Btn>
              {hasTemplate && !viewOnly && (
                <Btn
                  icon={Eraser}
                  label="Remove template"
                  onClick={() => dialog("Remove template")}
                >
                  Remove template
                </Btn>
              )}
              <Btn
                icon={FolderOpen}
                label="My boards"
                onClick={() => dialog("My boards")}
              >
                My boards
              </Btn>
              <Btn
                icon={PenLine}
                label="Rename board"
                disabled={viewOnly}
                onClick={() => dialog("Rename board", board.title)}
              >
                Rename board
              </Btn>
              <Btn
                icon={Copy}
                label="Duplicate board"
                onClick={() =>
                  changeBoard({
                    ...board,
                    id: uid(),
                    title: board.title + " copy",
                    messages: [],
                  })
                }
              >
                Duplicate board
              </Btn>
              <Btn
                icon={PanelTop}
                label="New from template"
                onClick={() => changeBoard(starter())}
              >
                New from template
              </Btn>
              <hr />
              <Btn
                icon={Upload}
                label="Import JSON"
                onClick={() => file.current.click()}
              >
                Import JSON
              </Btn>
              <Btn
                icon={Download}
                label="Export"
                onClick={() => dialog("Export board", board.title)}
              >
                Export board
              </Btn>
              <Btn
                icon={History}
                label="Version history"
                onClick={() => dialog("Version history")}
              >
                Version history
              </Btn>
              <Btn icon={Scan} label="Focus mode (F)" onClick={toggleFocus}>
                Focus mode <kbd>F</kbd>
              </Btn>
              <Btn
                icon={SlidersHorizontal}
                label="Settings"
                onClick={() => open("settings")}
              >
                Canvas settings
              </Btn>
              <Btn
                icon={HelpCircle}
                label="Shortcuts"
                onClick={() => dialog("Keyboard shortcuts")}
              >
                Keyboard shortcuts
              </Btn>
              <Btn
                label="Account"
                icon={PenLine}
                onClick={() => dialog("Your profile", profile)}
              >
                My profile · @{account.username}
              </Btn>
              <Btn label="Sign out" icon={X} onClick={logout}>
                Sign out
              </Btn>
              <hr />
              <Btn
                icon={Eraser}
                label="Clear board"
                disabled={viewOnly}
                onClick={() => dialog("Clear board")}
              >
                Clear board
              </Btn>
              <Btn
                icon={Trash2}
                label="Delete board"
                disabled={viewOnly || board.permission !== "owner"}
                className="danger"
                onClick={() => dialog("Delete board")}
              >
                Delete board
              </Btn>
            </>
          ) : (
            <>
              <div className="rowbar">
                <h2>
                  {
                    {
                      settings: "Canvas settings",
                      stroke: "Stroke and fill",
                      voice: "Voice call",
                    }[panel]
                  }
                </h2>
                <Btn icon={X} label="Close panel" onClick={() => open("")} />
              </div>
              {panel === "settings" && (
                <>
                  <label>
                    Dark mode
                    <input
                      type="checkbox"
                      role="switch"
                      checked={isDark}
                      onChange={toggleTheme}
                    />
                  </label>
                  <label>
                    Canvas colour
                    <input
                      type="color"
                      disabled={viewOnly}
                      value={board.background}
                      onChange={(e) => meta({ background: e.target.value })}
                    />
                  </label>
                  <label>
                    Dot grid
                    <input
                      type="checkbox"
                      checked={grid}
                      onChange={() => setGrid(!grid)}
                    />
                  </label>
                  <hr />
                  <h3>Pen and tablet</h3>
                  {[
                    ["pressure", "Pressure sensitivity"],
                    ["smoothing", "Smooth strokes"],
                    ["penOnly", "Pen-only drawing"],
                  ].map(([k, l]) => (
                    <label key={k}>
                      {l}
                      <input
                        type="checkbox"
                        checked={config[k]}
                        onChange={() => cfg({ [k]: !config[k] })}
                      />
                    </label>
                  ))}
                  <p>
                    {device
                      ? "Last input was " + device + "."
                      : "Draw to detect your input device."}{" "}
                    Pen-only mode blocks drawing with a mouse or finger.
                  </p>
                </>
              )}
              {panel === "stroke" && (
                <>
                  {!["art", "image"].includes(current?.type) && (
                    <div
                      className="ink-colours"
                      role="group"
                      aria-label="Stroke colour"
                    >
                      {swatches.map(([name, c]) => (
                        <button
                          key={c}
                          title={name}
                          aria-label={name}
                          aria-pressed={c === ink}
                          className={"swatch " + (c === ink ? "picked" : "")}
                          style={{
                            "--color": visibleInk(
                              c,
                              darkPaper(theme, board.background) &&
                                current?.type !== "note",
                            ),
                          }}
                          onClick={() => color(c)}
                        />
                      ))}
                      <label className="custom" title="Custom colour">
                        <input
                          aria-label="Custom colour"
                          type="color"
                          value={ink}
                          onChange={(e) => color(e.target.value)}
                        />
                      </label>
                    </div>
                  )}
                  <StrokePanel
                    key={current?.id || tool}
                    selected={current}
                    tool={tool}
                    style={styled}
                    config={config}
                    dark={darkPaper(theme, board.background)}
                    settings={cfg}
                    apply={styleChange}
                    preview={(patch) =>
                      setPreview(
                        patch ? { id: current?.id || tool, patch } : null,
                      )
                    }
                  />
                </>
              )}
              {panel === "voice" && (
                <>
                  <p>
                    Join the board audio call. Microphone access requires HTTPS
                    or localhost.
                  </p>
                  {voice.joined ? (
                    <>
                      <h3>{voice.count} connected peers</h3>
                      <Btn
                        icon={voice.muted ? MicOff : Mic}
                        label="Toggle microphone"
                        onClick={voice.toggleMute}
                      >
                        {voice.muted ? "Unmute" : "Mute"}
                      </Btn>
                      <Btn
                        className="danger"
                        label="Leave"
                        onClick={voice.leave}
                      >
                        Leave call
                      </Btn>
                    </>
                  ) : (
                    <Btn
                      icon={Mic}
                      label="Join call"
                      disabled={voice.busy || !online}
                      className="primary"
                      onClick={voice.join}
                    >
                      {voice.busy ? "Connecting…" : "Join call"}
                    </Btn>
                  )}
                </>
              )}
            </>
          )}
        </aside>
      )}
      {chatVisible && (
        <BoardSidebar
          tab={chatTab}
          setTab={setChatTab}
          close={() => setChatOpen(false)}
          account={account}
          profile={profile}
          peers={peers}
          messages={board.messages}
          draft={msg}
          setDraft={setMsg}
          online={online}
          send={(text) =>
            apply({
              type: "chat",
              message: {
                id: uid(),
                authorId: account.id,
                name: profile,
                text,
                time: Date.now(),
              },
            })
          }
        />
      )}
      {modal && (
        <Modal title={modal} close={close}>
          {toast && <p role="status">{toast}</p>}
          {modal === "Share board" ? (
            <Access board={board} profile={profile} peers={peers} />
          ) : modal === "My boards" ? (
            <>
              <input
                placeholder="Search boards"
                aria-label="Search boards"
                value={search}
                className="form-control mb-3"
                onChange={(e) => setSearch(e.target.value)}
              />
              <div className="boards">
                {boards
                  .filter((b) =>
                    b.title.toLowerCase().includes(search.toLowerCase()),
                  )
                  .map((b) => (
                    <Btn
                      key={b.id}
                      icon={PanelTop}
                      label={b.title}
                      onClick={() => changeBoard(b)}
                    >
                      <span>
                        {b.title} · {b.permission}
                      </span>
                      {b.id === board.id && <Check size={16} />}
                    </Btn>
                  ))}
              </div>
              <div className="actions">
                <Btn
                  icon={Upload}
                  label="Import"
                  onClick={() => file.current.click()}
                >
                  Import JSON
                </Btn>
                <Btn
                  icon={Plus}
                  label="New board"
                  className="primary"
                  onClick={() => dialog("New board")}
                >
                  New board
                </Btn>
              </div>
            </>
          ) : modal === "Keyboard shortcuts" ? (
            <>
              <div className="keys">
                {tools.map(([k, I, l, s]) => (
                  <label key={k}>
                    {l}
                    <kbd>{s}</kbd>
                  </label>
                ))}
                <label>
                  Focus mode<kbd>F</kbd>
                </label>
                <label>
                  Reset view<kbd>0</kbd>
                </label>
              </div>
              <hr />
              <p>
                Double-click a note or text to edit it. Use the scroll wheel to
                zoom. Scroll sideways on a trackpad or hold Shift while
                scrolling to move horizontally. The hand tool pans in any
                direction.
              </p>
              <p>
                Ctrl or ⌘ with Z undoes, Shift Z redoes, D duplicates and S
                opens export. Delete removes the selected object.
              </p>
            </>
          ) : modal === "Version history" ? (
            <>
              <p>
                The server keeps the latest 12 drawing checkpoints. Restoring
                one replaces the drawing for everyone.
              </p>
              <Btn
                icon={Plus}
                label="Save checkpoint"
                className="primary"
                disabled={viewOnly || !saved}
                onClick={async () => {
                  try {
                    await api(base + "/versions", {});
                    await refreshVersions();
                  } catch (e) {
                    notify(e.message);
                  }
                }}
              >
                Save checkpoint
              </Btn>
              {snapshots.map((s) => (
                <label key={s.id}>
                  {new Date(s.stamp).toLocaleString()} · {s.items} items
                  <Btn
                    disabled={viewOnly || !saved}
                    label="Restore"
                    onClick={async () => {
                      try {
                        const objects = await api(base + "/versions/" + s.id);
                        commit(
                          { type: "replace", objects },
                          { type: "replace", objects: board.objects },
                        );
                        close();
                      } catch (e) {
                        notify(e.message);
                      }
                    }}
                  >
                    Restore
                  </Btn>
                </label>
              ))}
            </>
          ) : (
            <form onSubmit={submit}>
              {[
                "New board",
                "Rename board",
                "Your profile",
                "Export board",
              ].includes(modal) && (
                <>
                  <h3>
                    {modal === "Your profile"
                      ? "Display name"
                      : modal === "Export board"
                        ? "File name"
                        : "Board name"}
                  </h3>
                  <input
                    autoFocus
                    aria-label="Name"
                    placeholder="Untitled board"
                    className="form-control mb-3"
                    maxLength={modal === "Your profile" ? 28 : 95}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                  />
                </>
              )}
              {modal === "Remove template" && (
                <p>
                  Remove the sample artwork and original labels for everyone on
                  this board? Your strokes, edited notes and chat will stay. You
                  can undo this change.
                </p>
              )}
              {modal === "Clear board" && (
                <p>
                  Remove every drawing from this board? You can undo this
                  change.
                </p>
              )}
              {modal === "Delete board" && (
                <p>
                  Delete “{board.title}” and its chat for all members? This
                  cannot be undone.
                </p>
              )}
              {modal === "Export board" && (
                <>
                  <div className="formats">
                    {["png", "jpg", "svg", "pdf", "json"].map((k) => (
                      <Btn
                        key={k}
                        label={k.toUpperCase()}
                        active={format === k}
                        onClick={() => fmt(k)}
                      >
                        {k.toUpperCase()}
                      </Btn>
                    ))}
                  </div>
                  {format !== "json" ? (
                    <>
                      <label>
                        Area
                        <select
                          aria-label="Export area"
                          value={scope}
                          onChange={(e) => setScope(e.target.value)}
                        >
                          <option value="all">Entire drawing</option>
                          <option value="visible">Visible area</option>
                          {current && (
                            <option value="selection">Selected item</option>
                          )}
                        </select>
                      </label>
                      {format !== "svg" && (
                        <label>
                          Resolution
                          <select
                            aria-label="Resolution"
                            value={scale}
                            onChange={(e) => setScale(+e.target.value)}
                          >
                            {[1, 2, 3].map((n) => (
                              <option key={n} value={n}>
                                {n}×
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      {["png", "svg"].includes(format) && (
                        <label>
                          Transparent background
                          <input
                            type="checkbox"
                            checked={transparent}
                            onChange={() => setTransparent(!transparent)}
                          />
                        </label>
                      )}
                    </>
                  ) : (
                    <p>
                      Includes editable objects and the board background. Chat
                      is excluded.
                    </p>
                  )}
                </>
              )}
              {["Text", "Sticky note"].includes(modal) && (
                <>
                  <textarea
                    aria-label="Content"
                    className="form-control"
                    autoFocus
                    required
                    placeholder="Write something…"
                    maxLength={edit.hand ? 80 : edit.tape ? 350 : 1500}
                    rows="5"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                  />
                  {edit.type === "note" && (
                    <div className="d-flex gap-3 my-3">
                      {paper.map((c) => (
                        <button
                          type="button"
                          key={c}
                          className={
                            "swatch " + (c === edit.fill ? "picked" : "")
                          }
                          aria-label={"Paper " + c}
                          style={{ "--color": c }}
                          onClick={() => setEdit({ ...edit, fill: c })}
                        />
                      ))}
                    </div>
                  )}
                  {!edit.tape && (
                    <label>
                      Font size
                      <input
                        type="range"
                        min="16"
                        max="80"
                        value={edit.fontSize}
                        onChange={(e) =>
                          setEdit({ ...edit, fontSize: +e.target.value })
                        }
                      />
                      {edit.fontSize}
                    </label>
                  )}
                </>
              )}
              <div className="actions">
                <Btn label="Cancel" onClick={close}>
                  Cancel
                </Btn>
                <button
                  className={
                    "control primary " +
                    (["Delete board", "Clear board"].includes(modal)
                      ? "destructive"
                      : "")
                  }
                  disabled={
                    busy ||
                    (["Text", "Sticky note"].includes(modal) && !draft.trim())
                  }
                >
                  {busy
                    ? "Preparing…"
                    : {
                        "New board": "Create board",
                        "Export board": "Download",
                        "Delete board": "Delete",
                        "Clear board": "Clear board",
                        "Remove template": "Remove template",
                      }[modal] || "Save"}
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}
      {(!online || toast) && (
        <div className="notice" role="status">
          {toast || "Connecting to SketchSync…"}
        </div>
      )}
    </main>
  );
}

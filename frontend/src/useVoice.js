import { useEffect, useRef, useState } from "react";
import { sessionId } from "./model.js";
// WebRTC uses the authenticated board WebSocket for signaling.
export default function useVoice(send, boardId, notify) {
  const [joined, setJoined] = useState(false),
    [muted, setMuted] = useState(false),
    [busy, setBusy] = useState(false),
    [count, setCount] = useState(0);
  const stream = useRef(null),
    peers = useRef(new Map()),
    audio = useRef(new Map()),
    queues = useRef(new Map()),
    generation = useRef(0),
    sendRef = useRef(send);
  sendRef.current = send;
  const update = () =>
    setCount(
      [...peers.current.values()].filter(
        (p) => p.connectionState === "connected",
      ).length,
    );
  const disconnect = (id) => {
    peers.current.get(id)?.close();
    peers.current.delete(id);
    const a = audio.current.get(id);
    if (a) {
      a.srcObject = null;
      a.remove();
    }
    audio.current.delete(id);
    queues.current.delete(id);
    update();
  };
  function peer(id) {
    if (peers.current.has(id)) return peers.current.get(id);
    const pc = new RTCPeerConnection({
      iceServers: window.sketchSyncIce || [],
    });
    peers.current.set(id, pc);
    for (const track of stream.current.getTracks())
      pc.addTrack(track, stream.current);
    pc.onicecandidate = (e) => {
      if (e.candidate)
        sendRef.current("voice:ice", { candidate: e.candidate.toJSON() }, id);
    };
    pc.onconnectionstatechange = () => {
      update();
      if (pc.connectionState === "failed") disconnect(id);
    };
    pc.ontrack = (e) => {
      let a = audio.current.get(id);
      if (!a) {
        a = document.createElement("audio");
        a.autoplay = true;
        a.playsInline = true;
        document.body.append(a);
        audio.current.set(id, a);
      }
      a.srcObject = e.streams[0];
      a.play().catch(() =>
        notify(
          "Browser blocked remote audio; interact with the page and rejoin.",
        ),
      );
    };
    return pc;
  }
  async function offer(id) {
    if (sessionId > id || !stream.current || peers.current.has(id)) return;
    const pc = peer(id);
    await pc.setLocalDescription(await pc.createOffer());
    sendRef.current(
      "voice:description",
      { description: pc.localDescription },
      id,
    );
  }
  async function event(v) {
    if (!v.type.startsWith("voice:") || (v.target && v.target !== sessionId))
      return;
    if (v.type === "voice:leave") {
      disconnect(v.sender);
      return;
    }
    if (!stream.current) return;
    try {
      if (v.type === "voice:join") {
        sendRef.current("voice:present", {}, v.sender);
        await offer(v.sender);
      } else if (v.type === "voice:present") await offer(v.sender);
      else if (v.type === "voice:description") {
        const pc = peer(v.sender);
        await pc.setRemoteDescription(v.payload.description);
        for (const ice of queues.current.get(v.sender) || [])
          await pc.addIceCandidate(ice);
        queues.current.delete(v.sender);
        if (v.payload.description.type === "offer") {
          await pc.setLocalDescription(await pc.createAnswer());
          sendRef.current(
            "voice:description",
            { description: pc.localDescription },
            v.sender,
          );
        }
      } else if (v.type === "voice:ice") {
        const pc = peers.current.get(v.sender);
        if (pc?.remoteDescription)
          await pc.addIceCandidate(v.payload.candidate);
        else
          queues.current.set(v.sender, [
            ...(queues.current.get(v.sender) || []),
            v.payload.candidate,
          ]);
      }
    } catch {
      notify("Could not connect a voice peer. Rejoin to retry.");
    }
  }
  async function join() {
    if (stream.current || busy) return;
    const attempt = ++generation.current;
    setBusy(true);
    try {
      if (
        !navigator.mediaDevices?.getUserMedia ||
        !globalThis.RTCPeerConnection
      )
        throw new Error(
          "Microphone access requires localhost or HTTPS and a supported browser.",
        );
      const s = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: false,
      });
      if (attempt !== generation.current) {
        s.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = s;
      setJoined(true);
      setMuted(false);
      sendRef.current("voice:join");
    } catch (e) {
      if (attempt === generation.current)
        notify(
          e.name === "NotAllowedError"
            ? "Microphone permission was denied."
            : e.message || "Microphone unavailable.",
        );
    } finally {
      if (attempt === generation.current) setBusy(false);
    }
  }
  function leave() {
    generation.current++;
    if (stream.current) sendRef.current("voice:leave");
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    for (const id of [...peers.current.keys()]) disconnect(id);
    queues.current.clear();
    setJoined(false);
    setMuted(false);
    setBusy(false);
  }
  function toggleMute() {
    if (!stream.current) return;
    const next = !muted;
    stream.current.getAudioTracks().forEach((t) => (t.enabled = !next));
    setMuted(next);
  }
  useEffect(() => () => leave(), [boardId]);
  return { joined, muted, busy, count, join, leave, toggleMute, event };
}

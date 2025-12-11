// src/hooks/useVideoCall.ts
import {
  useEffect,
  useRef,
  useState,
} from 'react';

import { useAuth } from './use-auth';
import { useSocket } from './use-socket';

/**
 * Hook quản lý video call (1-1) dựa trên:
 * - socket events: call:request, call:accepted, call:rejected, call:signal, call:ended
 * - backend: onlineUsers map (your backend already maps userId->socketId)
 *
 * API:
 *  - callUser(targetUserId)
 *  - acceptCall()
 *  - rejectCall()
 *  - endCall()
 *  - refs: localVideoRef, remoteVideoRef
 *  - state: callState, remoteUserId, incomingFrom
 */


type CallState = "idle" | "outgoing" | "incoming" | "in-call";

const STUN_SERVERS = [{ urls: "stun:stun.l.google.com:19302" }];

export const useVideoCall = () => {
  const socket = useSocket((s) => s.socket);
  const user = useAuth((s) => s.user);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);

  const [callState, setCallState] = useState<CallState>("idle");
  const [remoteUserId, setRemoteUserId] = useState<string | null>(null);
  const [incomingFrom, setIncomingFrom] = useState<string | null>(null);

  // prepare media
  const getLocalMedia = async () => {
    if (localStreamRef.current) return localStreamRef.current;
    const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    localStreamRef.current = s;
    if (localVideoRef.current) localVideoRef.current.srcObject = s;
    return s;
  };

  const createPeer = (targetUserId: string) => {
    const pc = new RTCPeerConnection({ iceServers: STUN_SERVERS });

    pc.onicecandidate = (ev) => {
      if (ev.candidate && socket && targetUserId) {
        socket.emit("call:signal", { toUserId: targetUserId, data: { candidate: ev.candidate } });
      }
    };

    pc.ontrack = (ev) => {
      if (remoteVideoRef.current) {
        // some browsers deliver streams as event.streams[0]
        const stream = ev.streams && ev.streams[0] ? ev.streams[0] : new MediaStream([ev.track]);
        remoteVideoRef.current.srcObject = stream;
      }
    };

    pc.onconnectionstatechange = () => {
      const state = pc.connectionState;
      if (state === "connected") {
        setCallState("in-call");
      } else if (state === "disconnected" || state === "failed" || state === "closed") {
        // keep endCall to cleanup
      }
    };

    pcRef.current = pc;
    return pc;
  };

  // Caller flow: emit request -> wait for accepted -> create offer -> emit signal offer
  const callUser = async (targetUserId: string) => {
    if (!socket) throw new Error("Socket not connected");
    if (!user) throw new Error("User not authenticated");

    setRemoteUserId(targetUserId);
    setCallState("outgoing");

    // send request (server will forward to target)
    socket.emit("call:request", { toUserId: targetUserId });
  };

  // Callee accepts: send accept then prepare pc and wait for offer (server will forward offer via call:signal)
  const acceptCall = async () => {
    if (!socket || !incomingFrom) return;
    socket.emit("call:accept", { toUserId: incomingFrom });
    setRemoteUserId(incomingFrom);
    setIncomingFrom(null);
    setCallState("outgoing"); // after accept, this side will act similar to caller/establish flow
  };

  const rejectCall = () => {
    if (!socket || !incomingFrom) return;
    socket.emit("call:reject", { toUserId: incomingFrom });
    setIncomingFrom(null);
    setCallState("idle");
  };

  const endCall = () => {
    if (socket && remoteUserId) {
      socket.emit("call:end", { toUserId: remoteUserId });
    }
    cleanup();
  };

  const cleanup = () => {
    setCallState("idle");
    setRemoteUserId(null);
    setIncomingFrom(null);

    try {
      pcRef.current?.getSenders().forEach((s) => {
        try {
          pcRef.current?.removeTrack(s);
        } catch {}
      });
      pcRef.current?.close();
    } catch {}
    pcRef.current = null;

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }

    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
  };

  // handle incoming socket events
  useEffect(() => {
    if (!socket) return;

    const onIncoming = (payload: { fromUserId: string }) => {
      // payload.fromUserId is caller userId
      setIncomingFrom(payload.fromUserId);
      setCallState("incoming");
    };

    const onAccepted = async (payload: { fromUserId: string }) => {
      // target accepted: this side should create peer, add tracks, createOffer and send offer via call:signal
      const target = payload.fromUserId;
      setRemoteUserId(target);

      const stream = await getLocalMedia();
      const pc = createPeer(target);
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      socket.emit("call:signal", { toUserId: target, data: { offer } });
      // waiting for answer via call:signal
    };

    const onRejected = (_: { fromUserId: string }) => {
      cleanup();
      // optional: show toast
    };

    const onSignal = async (payload: { fromUserId: string; data: any }) => {
      const from = payload.fromUserId;
      const data = payload.data;

      // If data.offer -> callee receives offer
      if (data?.offer) {
        const stream = await getLocalMedia();
        const pc = createPeer(from);
        stream.getTracks().forEach((t) => pc.addTrack(t, stream));

        await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);

        socket.emit("call:signal", { toUserId: from, data: { answer } });
        // after this both sides will exchange candidates
      } else if (data?.answer) {
        if (pcRef.current) {
          await pcRef.current.setRemoteDescription(new RTCSessionDescription(data.answer));
        }
      } else if (data?.candidate) {
        try {
          if (pcRef.current) await pcRef.current.addIceCandidate(data.candidate);
        } catch (err) {
          console.warn("Add ICE candidate failed:", err);
        }
      }
    };

    const onEnded = (_: { fromUserId: string }) => {
      cleanup();
    };

    socket.on("call:incoming", onIncoming);
    socket.on("call:accepted", onAccepted);
    socket.on("call:rejected", onRejected);
    socket.on("call:signal", onSignal);
    socket.on("call:ended", onEnded);

    return () => {
      socket.off("call:incoming", onIncoming);
      socket.off("call:accepted", onAccepted);
      socket.off("call:rejected", onRejected);
      socket.off("call:signal", onSignal);
      socket.off("call:ended", onEnded);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket, incomingFrom]);

  // Expose
  return {
    // refs to bind to video elements
    localVideoRef,
    remoteVideoRef,

    // state
    callState,
    remoteUserId,
    incomingFrom,

    // actions
    callUser,
    acceptCall,
    rejectCall,
    endCall,
    cleanup,
  };
};

export default useVideoCall;

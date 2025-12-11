// src/components/video-call/VideoCallModal.tsx
import React from 'react';

import {
  Phone,
  PhoneOff,
} from 'lucide-react';

import useVideoCall from '@/hooks/useVideoCall';

const VideoCallModal: React.FC = () => {
  const {
    localVideoRef,
    remoteVideoRef,
    callState,
    incomingFrom,
    callUser,
    acceptCall,
    rejectCall,
    endCall,
  } = useVideoCall();

  if (callState === "idle") return null;

  return (
    <div className="fixed inset-0 bg-black/90 z-[9999] flex items-center justify-center">
      {/* remote video full */}
      <video
        ref={remoteVideoRef}
        autoPlay
        playsInline
        className="absolute inset-0 w-full h-full object-cover bg-black"
      />

      {/* local small */}
      <video
        ref={localVideoRef}
        autoPlay
        muted
        playsInline
        className="absolute bottom-6 right-6 w-36 h-28 rounded-lg border border-white/30 object-cover"
      />

      {/* overlay actions */}
      <div className="absolute bottom-12 left-0 right-0 flex flex-col items-center gap-4">
        {callState === "incoming" && incomingFrom && (
          <>
            <p className="text-white text-lg">Cuộc gọi từ {incomingFrom}</p>
            <div className="flex gap-8">
              <button
                onClick={acceptCall}
                className="p-4 bg-green-500 rounded-full"
                aria-label="Accept"
              >
                <Phone className="w-6 h-6 text-white" />
              </button>

              <button
                onClick={rejectCall}
                className="p-4 bg-red-500 rounded-full"
                aria-label="Reject"
              >
                <PhoneOff className="w-6 h-6 text-white" />
              </button>
            </div>
          </>
        )}

        {callState === "outgoing" && (
          <>
            <p className="text-white text-lg">Đang gọi…</p>
            <div className="flex gap-8">
              <button
                onClick={endCall}
                className="p-4 bg-red-500 rounded-full"
                aria-label="End call"
              >
                <PhoneOff className="w-6 h-6 text-white" />
              </button>
            </div>
          </>
        )}

        {callState === "in-call" && (
          <div className="flex gap-8">
            <button
              onClick={endCall}
              className="p-4 bg-red-500 rounded-full"
              aria-label="End call"
            >
              <PhoneOff className="w-6 h-6 text-white" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default VideoCallModal;

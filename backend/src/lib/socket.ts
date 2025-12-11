import { Server as HTTPServer } from 'http';
import jwt from 'jsonwebtoken';
import {
  Server,
  type Socket,
} from 'socket.io';

import { Env } from '../config/env.config';
import { validateChatParticipant } from '../services/chat.service';

interface AuthenticatedSocket extends Socket {
  userId?: string;
}

let io: Server | null = null;

const onlineUsers = new Map<string, string>();

export const initializeSocket = (httpServer: HTTPServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: Env.FRONTEND_ORIGIN,
      methods: ["GET", "POST"],
      credentials: true,
    },
  });

  io.use(async (socket: AuthenticatedSocket, next) => {
    try {
      const rawCookie = socket.handshake.headers.cookie;

      console.log("Socket Handshake Cookie:", rawCookie);

      if (!rawCookie) return next(new Error("Unauthorized: No cookie"));

      const token = rawCookie
        .split(";")
        .find((str) => str.trim().startsWith("accessToken="))
        ?.split("=")[1]
        ?.trim();

      if (!token) {
        console.log("Token not found in cookie");
        return next(new Error("Unauthorized: Token missing"));
      }

      const decodedToken = jwt.verify(token, Env.JWT_SECRET) as {
        userId: string;
      };

      if (!decodedToken) return next(new Error("Unauthorized: Invalid token"));

      socket.userId = decodedToken.userId;
      next();
    } catch (error) {
      console.error("Socket Auth Error:", error);
      next(new Error("Internal server error"));
    }
  });

  io.on("connection", (socket: AuthenticatedSocket) => {
    const userId = socket.userId!;
    const newSocketId = socket.id;
    if (!socket.userId) {
      socket.disconnect(true);
      return;
    }

    onlineUsers.set(userId, newSocketId);

    io?.emit("online:users", Array.from(onlineUsers.keys()));

    socket.join(`user:${userId}`);

    socket.on(
      "chat:join",
      async (chatId: string, callback?: (err?: string) => void) => {
        try {
          await validateChatParticipant(chatId, userId);
          socket.join(`chat:${chatId}`);
          console.log(`User ${userId} join room chat:${chatId}`);

          callback?.();
        } catch (error) {
          callback?.("Error joining chat");
        }
      }
    );

    socket.on("chat:leave", (chatId: string) => {
      if (chatId) {
        socket.leave(`chat:${chatId}`);
        console.log(`User ${userId} left room chat:${chatId}`);
      }
    });

    socket.on("disconnect", () => {
      if (onlineUsers.get(userId) === newSocketId) {
        if (userId) onlineUsers.delete(userId);

        io?.emit("online:users", Array.from(onlineUsers.keys()));

        console.log("socket disconnected", {
          userId,
          newSocketId,
        });
      }
    });
    socket.on("call:request", ({ toUserId }) => {
  const targetSocketId = onlineUsers.get(toUserId);

  if (!targetSocketId) {
    return;
  }

  io!.to(targetSocketId).emit("call:incoming", {
    fromUserId: userId,
  });
});

// B đồng ý
socket.on("call:accept", ({ toUserId }) => {
  const targetSocketId = onlineUsers.get(toUserId);
  if (targetSocketId) {
    io!.to(targetSocketId).emit("call:accepted", { fromUserId: userId });
  }
});

// B từ chối
socket.on("call:reject", ({ toUserId }) => {
  const targetSocketId = onlineUsers.get(toUserId);
  if (targetSocketId) {
    io!.to(targetSocketId).emit("call:rejected", { fromUserId: userId });
  }
});

// Trao đổi WebRTC offer/answer/ICE
socket.on("call:signal", ({ toUserId, data }) => {
  const targetSocketId = onlineUsers.get(toUserId);
  if (targetSocketId) {
    io!.to(targetSocketId).emit("call:signal", {
      fromUserId: userId,
      data,
    });
  }
});

// Kết thúc cuộc gọi
socket.on("call:end", ({ toUserId }) => {
  const targetSocketId = onlineUsers.get(toUserId);
  if (targetSocketId) {
    io!.to(targetSocketId).emit("call:ended", { fromUserId: userId });
  }
});
  });
};

function getIO() {
  if (!io) throw new Error("Socket.IO not initialized");
  return io;
}

export const emitNewChatToParticpants = (
  participantIds: string[] = [],
  chat: any
) => {
  const io = getIO();
  for (const participantId of participantIds) {
    io.to(`user:${participantId}`).emit("chat:new", chat);
  }
};

export const emitNewMessageToChatRoom = (
  senderId: string,
  chatId: string,
  message: any
) => {
  const io = getIO();
  const senderSocketId = onlineUsers.get(senderId?.toString());

  console.log(senderId, "senderId");
  console.log(senderSocketId, "sender socketid exist");
  console.log("All online users:", Object.fromEntries(onlineUsers));

  if (senderSocketId) {
    io.to(`chat:${chatId}`).except(senderSocketId).emit("message:new", message);
  } else {
    io.to(`chat:${chatId}`).emit("message:new", message);
  }
};

export const emitLastMessageToParticipants = (
  participantIds: string[],
  chatId: string,
  lastMessage: any
) => {
  const io = getIO();
  const payload = { chatId, lastMessage };

  for (const participantId of participantIds) {
    io.to(`user:${participantId}`).emit("chat:update", payload);
  }
};

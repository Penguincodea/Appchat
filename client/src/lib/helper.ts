import {
  format,
  isThisWeek,
  isToday,
  isYesterday,
} from 'date-fns';
import { v4 as uuidv4 } from 'uuid';

import { useSocket } from '@/hooks/use-socket';
import type { ChatType } from '@/types/chat.type';

// ---------------------
// UUID GENERATOR
// ---------------------
export function generateUUID(): string {
  return uuidv4();
}

// ---------------------
// CHECK USER ONLINE
// ---------------------
export const isUserOnline = (userId?: string) => {
  if (!userId) return false;
  const { onlineUsers } = useSocket.getState();
  return onlineUsers.includes(userId);
};

// ---------------------
// GET OTHER USER OR GROUP INFO
// ---------------------
export const getOtherUserAndGroup = (
  chat: ChatType,
  currentUserId: string | null
) => {
  const isGroup = chat?.isGroup;

  if (isGroup) {
    return {
      name: chat.groupName || "Unnamed Group",
      subheading: `${chat.participants.length} members`,
      avatar: "",
      isGroup,
      isOnline: false,
      isAI: false,
      otherUserId: null,
    };
  }

  const other = chat?.participants.find((p) => p._id !== currentUserId);
  const isOnline = isUserOnline(other?._id ?? "");

  return {
    name: other?.name || "Unknown",
    subheading: isOnline ? "Online" : "Offline",
    avatar: other?.avatar || "",
    isGroup: false,
    isOnline,
    isAI: other?.isAI || false,
    otherUserId: other?._id || null,
  };
};

// ---------------------
// FORMAT CHAT TIME (FIX IMPORT ERROR)
// ---------------------
export const formatChatTime = (date: string | Date) => {
  if (!date) return "";
  const newDate = new Date(date);
  if (isNaN(newDate.getTime())) return "Invalid date";

  if (isToday(newDate)) return format(newDate, "h:mm a");
  if (isYesterday(newDate)) return "Yesterday";
  if (isThisWeek(newDate)) return format(newDate, "EEEE");

  return format(newDate, "M/d");
};

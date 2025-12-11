import {
  ArrowLeft,
  Video,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import useVideoCall from '@/hooks/useVideoCall';
import { getOtherUserAndGroup } from '@/lib/helper';
import { PROTECTED_ROUTES } from '@/routes/routes';
import type { ChatType } from '@/types/chat.type';

import AvatarWithBadge from '../avatar-with-badge';

interface Props {
  chat: ChatType;
  currentUserId: string | null;
}

const ChatHeader = ({ chat, currentUserId }: Props) => {
  const navigate = useNavigate();
  const { callUser } = useVideoCall();

  const {
    name,
    subheading,
    avatar,
    isOnline,
    isGroup,
    otherUserId,       // 👈 THÊM: helper của bạn có trường này
  } = getOtherUserAndGroup(chat, currentUserId);

  return (
    <div
      className="sticky top-0
      flex items-center justify-between
      border-b border-border
      bg-card px-3 h-16 z-50
    "
    >
      {/* Left Section */}
      <div className="flex items-center gap-4">
        <ArrowLeft
          className="w-5 h-5 inline-block lg:hidden
          text-muted-foreground cursor-pointer"
          onClick={() => navigate(PROTECTED_ROUTES.CHAT)}
        />

        <AvatarWithBadge
          name={name}
          src={avatar}
          isGroup={isGroup}
          isOnline={isOnline}
        />

        <div>
          <h5 className="font-semibold">{name}</h5>
          <p
            className={`text-sm ${
              isOnline ? "text-green-500" : "text-muted-foreground"
            }`}
          >
            {subheading}
          </p>
        </div>
      </div>

      {/* Right Actions */}
      <div className="flex items-center gap-4 pr-2">
        {!isGroup && otherUserId && (
          <button
            onClick={() => callUser(otherUserId)}
            className="p-2 rounded-full hover:bg-muted transition"
            aria-label="Video call"
          >
            <Video className="w-6 h-6 text-primary" />
          </button>
        )}
      </div>
    </div>
  );
};

export default ChatHeader;

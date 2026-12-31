import { MessageSquareText, Lock, Users, Image } from "lucide-react";

const EmptyState = ({ onNewGroup }) => {
  return (
    <div className="empty-state">
      <div className="empty-state-card">
        <div className="empty-state-icon">
          <MessageSquareText size={44} strokeWidth={1.6} />
        </div>
        <h2>ClumpChat Web</h2>
        <p>
          Send and receive messages in real time with instant read receipts, typing indicators,
          file sharing, and group conversations.
        </p>

        <div className="empty-state-features">
          <div className="empty-feature">
            <Users size={16} />
            <span>1-to-1 &amp; Group Chats</span>
          </div>
          <div className="empty-feature">
            <Image size={16} />
            <span>Photos, Files &amp; Emojis</span>
          </div>
        </div>

        <button type="button" className="btn-secondary" onClick={onNewGroup}>
          <Users size={16} />
          Create a Group Chat
        </button>

        <div className="empty-state-footer">
          <Lock size={13} />
          <span>Authenticated with JWT &amp; secured with bcrypt</span>
        </div>
      </div>
    </div>
  );
};

export default EmptyState;

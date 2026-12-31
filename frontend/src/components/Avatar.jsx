import { Users } from "lucide-react";
import { getAvatarColor, getInitials, resolveAssetUrl } from "../utils/formatters";

const Avatar = ({
  name = "",
  src = "",
  size = 42,
  isOnline = false,
  showStatus = false,
  isGroup = false,
  className = "",
}) => {
  const bg = getAvatarColor(name || "clump");
  const fontSize = Math.max(12, Math.round(size * 0.38));

  return (
    <div
      className={`avatar-wrapper ${className}`}
      style={{ width: size, height: size, minWidth: size }}
    >
      {src ? (
        <img
          src={resolveAssetUrl(src)}
          alt={name}
          className="avatar-img"
          style={{ width: size, height: size }}
        />
      ) : (
        <div
          className="avatar-fallback"
          style={{
            width: size,
            height: size,
            backgroundColor: isGroup ? "var(--accent-primary)" : bg,
            fontSize,
          }}
          aria-label={name}
        >
          {isGroup ? <Users size={Math.round(size * 0.48)} /> : getInitials(name)}
        </div>
      )}
      {showStatus && (
        <span
          className={`status-dot ${isOnline ? "online" : "offline"}`}
          title={isOnline ? "Online" : "Offline"}
        />
      )}
    </div>
  );
};

export default Avatar;

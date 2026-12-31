import { useState } from "react";
import { X, Mail, Calendar, Info, Check, Loader2 } from "lucide-react";
import Avatar from "./Avatar";
import { useAuth } from "../context/AuthContext";
import { extractErrorMessage } from "../api/client";
import { formatLastSeen } from "../utils/formatters";

const ProfileModal = ({ profileUser, isOnline = false, lastSeen = null, onClose }) => {
  const { user: currentUser, updateProfile } = useAuth();
  const isSelf = !profileUser || profileUser._id === currentUser?._id;
  const target = isSelf ? currentUser : profileUser;

  const [name, setName] = useState(target?.name || "");
  const [bio, setBio] = useState(target?.bio || "");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const handleSave = async (e) => {
    e.preventDefault();
    if (!name.trim() || name.trim().length < 2) {
      setFeedback({ type: "error", text: "Name must be at least 2 characters." });
      return;
    }

    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      await updateProfile({ name: name.trim(), bio: bio.trim() });
      setFeedback({ type: "success", text: "Profile updated successfully." });
    } catch (err) {
      setFeedback({
        type: "error",
        text: extractErrorMessage(err, "Failed to update profile."),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={isSelf ? "Your profile" : `${target?.name}'s profile`}
      >
        <div className="modal-header">
          <h3>{isSelf ? "My Profile" : "Contact Info"}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className="profile-hero">
          <Avatar
            name={target?.name}
            src={target?.avatar}
            size={84}
            isOnline={isSelf ? true : isOnline}
            showStatus
          />
          <h4>{isSelf ? target?.name : target?.username || target?.name}</h4>
          {target?.username && (
            <span className="muted-text">@{target.username}</span>
          )}
          <span className={`presence-pill ${isSelf || isOnline ? "online" : ""}`}>
            {isSelf ? "Online (You)" : isOnline ? "Online" : formatLastSeen(lastSeen || target?.lastSeen)}
          </span>
        </div>

        {isSelf ? (
          <form onSubmit={handleSave} className="modal-body">
            {feedback.text && (
              <div className={`form-alert ${feedback.type}`}>{feedback.text}</div>
            )}

            <div className="form-group">
              <label htmlFor="profile-name">Display Name</label>
              <input
                id="profile-name"
                type="text"
                className="text-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={60}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="profile-bio">About / Bio</label>
              <textarea
                id="profile-bio"
                className="text-input"
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={160}
                placeholder="Write something about yourself..."
              />
              <span className="char-counter">{bio.length}/160</span>
            </div>

            <div className="info-row">
              <Mail size={16} />
              <span>{target?.email}</span>
            </div>

            <div className="modal-actions">
              <button type="button" className="btn-ghost" onClick={onClose}>
                Close
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 size={16} className="spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Check size={16} />
                    Save Changes
                  </>
                )}
              </button>
            </div>
          </form>
        ) : (
          <div className="modal-body">
            <div className="info-card">
              <div className="info-row">
                <Info size={16} />
                <div>
                  <div className="info-label">About</div>
                  <div className="info-value">
                    {target?.bio || "Hey there! I am using ClumpChat."}
                  </div>
                </div>
              </div>
              <div className="info-row">
                <Mail size={16} />
                <div>
                  <div className="info-label">Email</div>
                  <div className="info-value">{target?.email}</div>
                </div>
              </div>
              {target?.createdAt && (
                <div className="info-row">
                  <Calendar size={16} />
                  <div>
                    <div className="info-label">Joined</div>
                    <div className="info-value">
                      {new Date(target.createdAt).toLocaleDateString([], {
                        month: "long",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="modal-actions">
              <button type="button" className="btn-primary" onClick={onClose}>
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ProfileModal;

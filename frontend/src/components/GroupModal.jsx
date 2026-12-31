import { useMemo, useRef, useState } from "react";
import {
  X,
  Search,
  Users,
  Check,
  Loader2,
  UserPlus,
  LogOut,
  Shield,
  Trash2,
  Camera,
} from "lucide-react";
import Avatar from "./Avatar";
import api, { extractErrorMessage } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useSocket } from "../context/SocketContext";

const GroupModal = ({
  mode = "create", // "create" | "info"
  conversation = null,
  allUsers = [],
  onClose,
  onGroupCreated,
  onGroupUpdated,
  onGroupLeft,
}) => {
  const { user: currentUser } = useAuth();
  const { onlineUserIds } = useSocket();

  const [groupName, setGroupName] = useState(
    mode === "info" ? conversation?.groupName || "" : ""
  );
  const [groupDescription, setGroupDescription] = useState(
    mode === "info" ? conversation?.groupDescription || "" : ""
  );
  const [selectedIds, setSelectedIds] = useState([]);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const avatarInputRef = useRef(null);

  const isAdmin =
    mode === "info" &&
    (conversation?.groupAdmin?._id === currentUser?._id ||
      conversation?.groupAdmin === currentUser?._id);

  const memberIdSet = useMemo(() => {
    if (!conversation) return new Set();
    return new Set((conversation.participants || []).map((p) => p._id));
  }, [conversation]);

  const filteredCandidates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allUsers.filter((u) => {
      if (mode === "info" && memberIdSet.has(u._id)) return false;
      if (!q) return true;
      return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    });
  }, [allUsers, search, mode, memberIdSet]);

  const toggleSelect = (userId) => {
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    setError("");

    if (groupName.trim().length < 2) {
      setError("Please enter a group name (at least 2 characters).");
      return;
    }
    if (selectedIds.length < 2) {
      setError("Select at least 2 members to create a group chat.");
      return;
    }

    setBusy(true);
    try {
      const { data } = await api.post("/chats/group", {
        groupName: groupName.trim(),
        groupDescription: groupDescription.trim(),
        memberIds: selectedIds,
      });
      onGroupCreated?.(data.conversation);
      onClose();
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to create group chat."));
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateGroup = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      const { data } = await api.put(`/chats/group/${conversation._id}`, {
        groupName: groupName.trim(),
        groupDescription: groupDescription.trim(),
      });
      onGroupUpdated?.(data.conversation);
      setSuccess("Group details updated.");
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to update group details."));
    } finally {
      setBusy(false);
    }
  };

  const handleAddMember = async (memberId) => {
    setError("");
    setBusy(true);
    try {
      const { data } = await api.post(`/chats/group/${conversation._id}/members`, {
        memberId,
      });
      onGroupUpdated?.(data.conversation);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to add member."));
    } finally {
      setBusy(false);
    }
  };

  const handleGroupAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";

    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file for the group picture.");
      return;
    }

    setError("");
    setSuccess("");
    setUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append("avatar", file);
      const { data } = await api.put(
        `/chats/group/${conversation._id}/avatar`,
        formData,
        { headers: { "Content-Type": "multipart/form-data" } }
      );
      onGroupUpdated?.(data.conversation);
      setSuccess("Group profile picture updated.");
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to update group picture."));
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleMakeAdmin = async (memberId) => {
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      const { data } = await api.put(`/chats/group/${conversation._id}/admin`, {
        memberId,
      });
      onGroupUpdated?.(data.conversation);
      setSuccess("Group admin updated.");
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to assign group admin."));
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveMember = async (memberId) => {
    setError("");
    setBusy(true);
    try {
      const { data } = await api.delete(
        `/chats/group/${conversation._id}/members/${memberId}`
      );
      if (memberId === currentUser._id) {
        onGroupLeft?.(conversation._id);
        onClose();
      } else {
        onGroupUpdated?.(data.conversation);
      }
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to remove member."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal-card modal-wide"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={mode === "create" ? "Create group chat" : "Group info"}
      >
        <div className="modal-header">
          <h3 className="modal-title-icon">
            <Users size={19} />
            {mode === "create" ? "New Group Chat" : "Group Info"}
          </h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className="modal-body modal-scroll">
          {error && <div className="form-alert error">{error}</div>}
          {success && <div className="form-alert success">{success}</div>}

          {mode === "create" ? (
            <form onSubmit={handleCreateGroup}>
              <div className="form-group">
                <label htmlFor="group-name">Group Name</label>
                <input
                  id="group-name"
                  type="text"
                  className="text-input"
                  placeholder="e.g. Project Alpha"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  maxLength={80}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="group-desc">Description (optional)</label>
                <input
                  id="group-desc"
                  type="text"
                  className="text-input"
                  placeholder="What is this group about?"
                  value={groupDescription}
                  onChange={(e) => setGroupDescription(e.target.value)}
                  maxLength={200}
                />
              </div>

              <div className="form-group">
                <label>
                  Select Members ({selectedIds.length} selected, min. 2)
                </label>
                <div className="input-with-icon">
                  <Search size={16} />
                  <input
                    type="text"
                    placeholder="Filter users by name or email..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
              </div>

              <div className="member-picker-list">
                {filteredCandidates.length === 0 ? (
                  <p className="muted-center">No matching users found.</p>
                ) : (
                  filteredCandidates.map((u) => {
                    const selected = selectedIds.includes(u._id);
                    return (
                      <button
                        key={u._id}
                        type="button"
                        className={`member-pick-row ${selected ? "selected" : ""}`}
                        onClick={() => toggleSelect(u._id)}
                      >
                        <Avatar
                          name={u.name}
                          src={u.avatar}
                          size={36}
                          isOnline={onlineUserIds.has(u._id)}
                          showStatus
                        />
                        <div className="member-pick-info">
                          <span className="member-pick-name">{u.name}</span>
                          <span className="member-pick-email">{u.email}</span>
                        </div>
                        <span className={`checkbox-dot ${selected ? "checked" : ""}`}>
                          {selected && <Check size={13} />}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="modal-actions">
                <button type="button" className="btn-ghost" onClick={onClose}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={busy || selectedIds.length < 2 || groupName.trim().length < 2}
                >
                  {busy ? (
                    <>
                      <Loader2 size={16} className="spin" />
                      Creating...
                    </>
                  ) : (
                    "Create Group"
                  )}
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="profile-hero compact">
                <div className="group-avatar-upload-wrap">
                  <Avatar
                    name={conversation?.groupName}
                    src={conversation?.groupAvatar}
                    size={76}
                    isGroup
                  />
                  {isAdmin && (
                    <>
                      <button
                        type="button"
                        className="group-avatar-edit-btn"
                        onClick={() => avatarInputRef.current?.click()}
                        disabled={uploadingAvatar}
                        title="Change group picture"
                        aria-label="Change group picture"
                      >
                        {uploadingAvatar ? (
                          <Loader2 size={14} className="spin" />
                        ) : (
                          <Camera size={14} />
                        )}
                      </button>
                      <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={handleGroupAvatarChange}
                      />
                    </>
                  )}
                </div>
                <h4>{conversation?.groupName}</h4>
                <span className="muted-text">
                  {conversation?.participants?.length || 0} participants
                </span>
              </div>

              {isAdmin && (
                <form onSubmit={handleUpdateGroup} className="group-edit-form">
                  <div className="form-group">
                    <label htmlFor="edit-group-name">Group Name</label>
                    <input
                      id="edit-group-name"
                      type="text"
                      className="text-input"
                      value={groupName}
                      onChange={(e) => setGroupName(e.target.value)}
                      maxLength={80}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="edit-group-desc">Description</label>
                    <input
                      id="edit-group-desc"
                      type="text"
                      className="text-input"
                      value={groupDescription}
                      onChange={(e) => setGroupDescription(e.target.value)}
                      maxLength={200}
                    />
                  </div>
                  <button type="submit" className="btn-secondary" disabled={busy}>
                    Save Group Info
                  </button>
                </form>
              )}

              {!isAdmin && conversation?.groupDescription && (
                <p className="group-desc-readonly">{conversation.groupDescription}</p>
              )}

              <div className="group-section">
                <h5>Participants</h5>
                <div className="member-picker-list">
                  {(conversation?.participants || []).map((member) => {
                    const memberIsAdmin =
                      conversation?.groupAdmin?._id === member._id ||
                      conversation?.groupAdmin === member._id;
                    const online =
                      member._id === currentUser._id || onlineUserIds.has(member._id);
                    return (
                      <div key={member._id} className="member-pick-row static">
                        <Avatar
                          name={member.name}
                          src={member.avatar}
                          size={36}
                          isOnline={online}
                          showStatus
                        />
                        <div className="member-pick-info">
                          <span className="member-pick-name">
                            {member.name}
                            {member._id === currentUser._id ? " (You)" : ""}
                          </span>
                          <span className="member-pick-email">{member.email}</span>
                        </div>
                        {memberIsAdmin && (
                          <span className="admin-badge">
                            <Shield size={12} /> Admin
                          </span>
                        )}
                        {isAdmin && member._id !== currentUser._id && (
                          <>
                            <button
                              type="button"
                              className="btn-small"
                              title="Assign as group admin"
                              onClick={() => handleMakeAdmin(member._id)}
                              disabled={busy}
                            >
                              <Shield size={12} /> Make Admin
                            </button>
                            <button
                              type="button"
                              className="icon-btn danger"
                              title="Remove member"
                              onClick={() => handleRemoveMember(member._id)}
                              disabled={busy}
                            >
                              <Trash2 size={16} />
                            </button>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {isAdmin && filteredCandidates.length > 0 && (
                <div className="group-section">
                  <h5>Add Members</h5>
                  <div className="input-with-icon mb-8">
                    <Search size={16} />
                    <input
                      type="text"
                      placeholder="Search users to add..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </div>
                  <div className="member-picker-list short">
                    {filteredCandidates.map((u) => (
                      <div key={u._id} className="member-pick-row static">
                        <Avatar name={u.name} src={u.avatar} size={34} />
                        <div className="member-pick-info">
                          <span className="member-pick-name">{u.name}</span>
                          <span className="member-pick-email">{u.email}</span>
                        </div>
                        <button
                          type="button"
                          className="btn-small"
                          onClick={() => handleAddMember(u._id)}
                          disabled={busy}
                        >
                          <UserPlus size={14} /> Add
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="modal-actions split">
                <button
                  type="button"
                  className="btn-danger"
                  onClick={() => handleRemoveMember(currentUser._id)}
                  disabled={busy}
                >
                  <LogOut size={15} />
                  Leave Group
                </button>
                <button type="button" className="btn-primary" onClick={onClose}>
                  Done
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default GroupModal;

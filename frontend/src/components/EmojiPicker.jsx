import { useEffect, useRef, useState } from "react";

const EMOJI_CATEGORIES = [
  {
    id: "smileys",
    label: "😀",
    title: "Smileys",
    emojis: [
      "😀", "😃", "😄", "😁", "😆", "😅", "🤣", "😂", "🙂", "😉",
      "😊", "😇", "🥰", "😍", "🤩", "😘", "😋", "😛", "😜", "🤪",
      "😎", "🤓", "🧐", "🤔", "🤗", "🤭", "🤫", "😌", "😴", "🥳",
      "😮", "😲", "😳", "🥺", "😢", "😭", "😤", "😡", "🤯", "😱",
    ],
  },
  {
    id: "gestures",
    label: "👍",
    title: "Hands & People",
    emojis: [
      "👍", "👎", "👌", "🤌", "✌️", "🤞", "🤟", "🤘", "👏", "🙌",
      "🫶", "🤝", "🙏", "💪", "👋", "🤚", "🖐️", "✋", "🫡", "👀",
      "💯", "🔥", "✨", "⭐", "🎉", "🎊", "🏆", "❤️", "🧡", "💛",
      "💚", "💙", "💜", "🖤", "🤍", "💔", "❤️‍🔥", "💕", "💖", "💬",
    ],
  },
  {
    id: "objects",
    label: "☕",
    title: "Life & Work",
    emojis: [
      "☕", "🍕", "🍔", "🍟", "🍩", "🎂", "🍿", "🥂", "🚀", "💻",
      "📱", "⌨️", "🎧", "📷", "🎬", "🎵", "🎨", "📚", "📝", "📌",
      "📅", "⏰", "💡", "🔑", "🔒", "🛠️", "⚙️", "📦", "🌍", "☀️",
      "🌙", "🌈", "⚡", "☁️", "🌧️", "❄️", "🍀", "🌸", "🐶", "🐱",
    ],
  },
];

const EmojiPicker = ({ onSelect, onClose }) => {
  const [activeCategory, setActiveCategory] = useState(EMOJI_CATEGORIES[0].id);
  const pickerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (pickerRef.current && !pickerRef.current.contains(event.target)) {
        onClose();
      }
    };
    const handleEsc = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [onClose]);

  const current =
    EMOJI_CATEGORIES.find((cat) => cat.id === activeCategory) || EMOJI_CATEGORIES[0];

  return (
    <div className="emoji-picker" ref={pickerRef} role="dialog" aria-label="Emoji picker">
      <div className="emoji-tabs">
        {EMOJI_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            className={`emoji-tab ${cat.id === activeCategory ? "active" : ""}`}
            onClick={() => setActiveCategory(cat.id)}
            title={cat.title}
          >
            {cat.label}
          </button>
        ))}
      </div>
      <div className="emoji-category-title">{current.title}</div>
      <div className="emoji-grid">
        {current.emojis.map((emoji) => (
          <button
            key={emoji}
            type="button"
            className="emoji-btn"
            onClick={() => onSelect(emoji)}
            aria-label={emoji}
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
};

export default EmojiPicker;

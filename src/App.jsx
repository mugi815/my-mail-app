import React, { useEffect, useMemo, useRef, useState } from "react";
import RemoteApp from "./RemoteApp";
import { isSupabaseConfigured, supabase } from "./supabaseClient";

const Icon = ({ name, size = 20 }) => {
  const paths = {
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    plus: <path d="M12 5v14m-7-7h14" />,
    back: <path d="m15 18-6-6 6-6" />,
    send: <path d="m22 2-7 20-4-9-9-4Z" />,
    more: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
    smile: <><circle cx="12" cy="12" r="9" /><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01" /></>,
    sticker: <><path d="M12 3H6a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h7l8-8V6a3 3 0 0 0-3-3Z" /><path d="M13 21v-5a3 3 0 0 1 3-3h5" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.6.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.6-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.9l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.6-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.6.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1-.1 1.9Z" /></>,
    attach: <path d="m21.4 11.1-8.5 8.5a5 5 0 0 1-7.1-7.1l9.2-9.2a3.5 3.5 0 0 1 5 5l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5" />,
    link: <><path d="M10 13a5 5 0 0 0 7.1 0l3-3A5 5 0 0 0 13 2.9l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.1 0l-3 3A5 5 0 0 0 11 21.1l1.7-1.7" /></>,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" /><path d="M14 2v6h6" /></>,
    video: <><rect x="3" y="5" width="13" height="14" rx="2" /><path d="m16 10 5-3v10l-5-3Z" /></>,
    friendAdd: <><circle cx="9" cy="8" r="4" /><path d="M3 21v-2a6 6 0 0 1 12 0v2M19 8v6m-3-3h6" /></>,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
};

const initialChats = [
  {
    id: "asuka", name: "田中 明日香", avatar: "田", color: "#ee9b74", online: true, unread: 2,
    messages: [
      { id: 1, text: "お疲れさま！来週の打ち合わせ、月曜日で大丈夫そう？", time: "10:18", date: "今日", own: false },
      { id: 2, text: "大丈夫です！午後ならいつでも空いています 🙌", time: "10:20", date: "今日", own: true, read: true },
      { id: 3, text: "じゃあ14時からにしよう！資料は週末までに共有するね。", time: "10:24", date: "今日", own: false },
    ],
  },
  {
    id: "design", name: "デザインチーム", avatar: "👥", color: "#72a1cc", online: false, unread: 0, kind: "group",
    members: ["田中 明日香", "佐藤 健", "自分"],
    messages: [
      { id: 1, text: "新しいモックアップをアップしました！", time: "09:32", date: "今日", own: false, sender: "田中 明日香" },
      { id: 2, text: "確認します。共有ありがとう！", time: "09:41", date: "今日", own: true, read: true },
    ],
  },
  {
    id: "ken", name: "佐藤 健", avatar: "佐", color: "#7fb59d", online: true, unread: 0,
    messages: [
      { id: 1, text: "プロジェクトの進捗、月曜日に報告します。", time: "昨日", date: "昨日", own: false },
      { id: 2, text: "了解です！よろしくお願いします。", time: "昨日", date: "昨日", own: true, read: true },
    ],
  },
  {
    id: "hanako", name: "山田 花子", avatar: "山", color: "#d39b8c", online: false, unread: 0,
    messages: [
      { id: 1, text: "この前のカフェ、すごくよかったね☕", time: "11/26", date: "11月26日", own: false },
      { id: 2, text: "ね！また一緒に行こう〜", time: "11/26", date: "11月26日", own: true, read: true },
    ],
  },
];
const contacts = initialChats.filter((chat) => chat.kind !== "group");
const initialFriends = contacts.map(({ id, name, avatar, color }) => ({
  id,
  userId: `ID-${id.toUpperCase()}`,
  name,
  avatar,
  color,
}));

const latestMessage = (chat) => chat.messages[chat.messages.length - 1];
const messagePreview = (message) => {
  if (!message) return "メッセージを送信しましょう";
  if (message.text) return message.text;
  const count = message.attachments?.length ?? 0;
  return count ? `ファイルを${count}件送信しました` : "";
};
const quickReactions = ["❤️", "👍", "😂", "😮", "😢", "🙏"];
const emojiOptions = ["😀", "😂", "🥹", "😍", "😊", "🤔", "🎉", "👍", "🙏", "❤️", "✨", "🌸"];
const stickerCategories = ["すべて", "あいさつ", "リアクション", "気持ち", "日常", "季節"];
const stickerOptions = [
  { emoji: "👋", label: "こんにちは", category: "あいさつ" },
  { emoji: "🌅", label: "おはよう", category: "あいさつ" },
  { emoji: "🙏", label: "ありがとう", category: "あいさつ" },
  { emoji: "🙇", label: "よろしく", category: "あいさつ" },
  { emoji: "☕", label: "おつかれさま", category: "あいさつ" },
  { emoji: "🌙", label: "おやすみ", category: "あいさつ" },
  { emoji: "👋", label: "またね", category: "あいさつ" },
  { emoji: "🫡", label: "了解です", category: "あいさつ" },
  { emoji: "🎉", label: "やったー！", category: "リアクション" },
  { emoji: "👏", label: "拍手！", category: "リアクション" },
  { emoji: "👍", label: "いいね", category: "リアクション" },
  { emoji: "👌", label: "OK！", category: "リアクション" },
  { emoji: "😳", label: "すごい！", category: "リアクション" },
  { emoji: "🤔", label: "考え中", category: "リアクション" },
  { emoji: "🐱", label: "ねこパンチ", category: "リアクション" },
  { emoji: "🐸", label: "ぴょん！", category: "リアクション" },
  { emoji: "🥰", label: "うれしい", category: "気持ち" },
  { emoji: "💖", label: "大好き", category: "気持ち" },
  { emoji: "🥺", label: "ごめんね", category: "気持ち" },
  { emoji: "😭", label: "かなしい", category: "気持ち" },
  { emoji: "😊", label: "にっこり", category: "気持ち" },
  { emoji: "🥹", label: "感動…", category: "気持ち" },
  { emoji: "🐻‍❄️", label: "ぎゅー", category: "気持ち" },
  { emoji: "🐰", label: "ぴえん", category: "気持ち" },
  { emoji: "🍙", label: "ごはん！", category: "日常" },
  { emoji: "🛋️", label: "ひと休み", category: "日常" },
  { emoji: "💪", label: "がんばる", category: "日常" },
  { emoji: "😴", label: "ねむい…", category: "日常" },
  { emoji: "🌸", label: "さくら", category: "季節" },
  { emoji: "🌻", label: "夏だ！", category: "季節" },
  { emoji: "🍁", label: "秋ですね", category: "季節" },
  { emoji: "⛄", label: "ゆきだるま", category: "季節" },
  { emoji: "🎂", label: "おめでとう", category: "季節" },
  { emoji: "🌈", label: "いい日だね", category: "季節" },
];
const defaultPreferences = {
  displayName: "A",
  userId: "",
  profileImage: "",
  theme: "mint",
  wallpaper: "mist",
  fontSize: "normal",
  linkifyUrls: true,
  customStickers: [],
  friends: initialFriends,
};
const settingsStorageKey = "my-chat-app.user-settings";

const createDemoUserId = () => `CHAT-${Math.random().toString(36).slice(2, 9).toUpperCase()}`;

const loadPreferences = () => {
  try {
    const saved = window.localStorage.getItem(settingsStorageKey);
    if (!saved) return { preferences: { ...defaultPreferences, userId: createDemoUserId() }, error: "" };
    const value = JSON.parse(saved);
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("設定データが不正です");

    return {
      preferences: {
        displayName: typeof value.displayName === "string" ? value.displayName : defaultPreferences.displayName,
        userId: typeof value.userId === "string" && value.userId ? value.userId : createDemoUserId(),
        profileImage: typeof value.profileImage === "string" && value.profileImage.startsWith("data:image/")
          ? value.profileImage
          : defaultPreferences.profileImage,
        theme: ["mint", "lavender", "blue"].includes(value.theme) ? value.theme : defaultPreferences.theme,
        wallpaper: ["mist", "sky", "peach"].includes(value.wallpaper) ? value.wallpaper : defaultPreferences.wallpaper,
        fontSize: ["small", "normal", "large"].includes(value.fontSize) ? value.fontSize : defaultPreferences.fontSize,
        linkifyUrls: typeof value.linkifyUrls === "boolean" ? value.linkifyUrls : defaultPreferences.linkifyUrls,
        customStickers: Array.isArray(value.customStickers)
          ? value.customStickers.filter((item) => item
            && typeof item.id === "string"
            && (typeof item.emoji === "string" && item.emoji.length > 0
              || typeof item.image === "string" && item.image.startsWith("data:image/"))
            && typeof item.label === "string"
            && stickerCategories.slice(1).includes(item.category))
          : [],
        friends: Array.isArray(value.friends)
          ? value.friends.filter((friend) => friend
            && typeof friend.id === "string"
            && typeof friend.userId === "string"
            && typeof friend.name === "string"
            && typeof friend.avatar === "string"
            && typeof friend.color === "string")
          : initialFriends,
      },
      error: "",
    };
  } catch {
    return {
      preferences: { ...defaultPreferences, userId: createDemoUserId() },
      error: "保存済み設定を読み込めませんでした。設定を変更すると再保存できます。",
    };
  }
};

const renderTextWithLinks = (text, linkify) => {
  if (!linkify) return text;
  return text.split(/(https?:\/\/[^\s<]+)/gi).map((part, index) => {
    if (!/^https?:\/\//i.test(part)) return part;
    const punctuation = part.match(/[.,!?;:，。！？、）)\]]+$/u)?.[0] ?? "";
    const url = part.slice(0, part.length - punctuation.length);
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return part;
      return <React.Fragment key={`${url}-${index}`}><a href={url} target="_blank" rel="noopener noreferrer">{url}</a>{punctuation}</React.Fragment>;
    } catch {
      return part;
    }
  });
};

const formatFileSize = (bytes) => {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

function DemoApp() {
  const [loadedPreferences] = useState(loadPreferences);
  const [preferences, setPreferences] = useState(loadedPreferences.preferences);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [friendNameDraft, setFriendNameDraft] = useState("");
  const [friendIdDraft, setFriendIdDraft] = useState("");
  const [friendSearch, setFriendSearch] = useState("");
  const [friendError, setFriendError] = useState("");
  const [stickerDraft, setStickerDraft] = useState({ emoji: "", image: "", label: "", category: "あいさつ" });
  const [settingsError, setSettingsError] = useState(loadedPreferences.error);
  const [chats, setChats] = useState(initialChats);
  const [selectedId, setSelectedId] = useState("asuka");
  const [groupCreateOpen, setGroupCreateOpen] = useState(false);
  const [groupNameDraft, setGroupNameDraft] = useState("");
  const [groupMemberIds, setGroupMemberIds] = useState([]);
  const [groupError, setGroupError] = useState("");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [pendingAttachments, setPendingAttachments] = useState([]);
  const [attachmentError, setAttachmentError] = useState("");
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [replyingTo, setReplyingTo] = useState(null);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [reactionPickerId, setReactionPickerId] = useState(null);
  const [composerPicker, setComposerPicker] = useState(null);
  const [stickerCategory, setStickerCategory] = useState("すべて");
  const [linkifyForNext, setLinkifyForNext] = useState(null);
  const messagesEndRef = useRef(null);
  const composerRef = useRef(null);
  const attachmentInputRef = useRef(null);
  const profileImageInputRef = useRef(null);
  const stickerImageInputRef = useRef(null);
  const sendLockRef = useRef(false);
  const attachmentUrlsRef = useRef(new Set());
  const canSaveSettingsRef = useRef(!loadedPreferences.error);
  const allStickers = useMemo(() => [...stickerOptions, ...preferences.customStickers], [preferences.customStickers]);
  const visibleFriends = useMemo(() => preferences.friends.filter((friend) =>
    `${friend.name} ${friend.userId}`.toLowerCase().includes(friendSearch.toLowerCase())), [preferences.friends, friendSearch]);

  const selectedChat = chats.find((chat) => chat.id === selectedId);
  const visibleChats = useMemo(() => chats.filter((chat) => {
    const last = latestMessage(chat);
    return `${chat.name} ${last?.text ?? ""}`.toLowerCase().includes(query.toLowerCase());
  }), [chats, query]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [selectedId, selectedChat?.messages.length]);

  useEffect(() => {
    if (!draft.trim()) sendLockRef.current = false;
  }, [draft, pendingAttachments.length]);

  useEffect(() => () => {
    attachmentUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    attachmentUrlsRef.current.clear();
  }, []);

  useEffect(() => {
    if (!canSaveSettingsRef.current) return;
    try {
      window.localStorage.setItem(settingsStorageKey, JSON.stringify(preferences));
      setSettingsError("");
    } catch {
      setSettingsError("設定をこのブラウザーに保存できませんでした。");
    }
  }, [preferences]);

  const updatePreferences = (changes) => {
    canSaveSettingsRef.current = true;
    setPreferences((current) => ({ ...current, ...changes }));
  };

  const addCustomSticker = (event) => {
    event.preventDefault();
    const emoji = stickerDraft.emoji.trim();
    const label = stickerDraft.label.trim();
    if ((!emoji && !stickerDraft.image) || !label) {
      setSettingsError("スタンプ画像または絵文字と、スタンプ名を入力してください。");
      return;
    }
    updatePreferences({
      customStickers: [...preferences.customStickers, {
        id: `custom-${Date.now()}`,
        emoji,
        image: stickerDraft.image,
        label,
        category: stickerDraft.category,
      }],
    });
    setStickerDraft({ emoji: "", image: "", label: "", category: "あいさつ" });
  };

  const handleStickerImageChange = (event) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setSettingsError("スタンプ画像には画像ファイルを選択してください。");
      return;
    }
    if (file.size > 512 * 1024) {
      setSettingsError("スタンプ画像は512 KB以下のファイルを選択してください。");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setStickerDraft((value) => ({ ...value, image: reader.result }));
        setSettingsError("");
      }
    };
    reader.onerror = () => setSettingsError("スタンプ画像を読み込めませんでした。");
    reader.readAsDataURL(file);
  };

  const removeCustomSticker = (id) => {
    updatePreferences({ customStickers: preferences.customStickers.filter((sticker) => sticker.id !== id) });
  };

  const addFriend = (event) => {
    event.preventDefault();
    const name = friendNameDraft.trim();
    const userId = friendIdDraft.trim().toUpperCase();
    if (!name || !userId) {
      setFriendError("友だちの名前とIDを入力してください。");
      return;
    }
    if (preferences.friends.some((friend) => friend.userId.toLowerCase() === userId.toLowerCase())) {
      setFriendError("このIDはすでに友だちに登録されています。");
      return;
    }
    const colors = ["#d39b8c", "#879fc4", "#a491c7", "#7fb59d", "#ee9b74"];
    updatePreferences({
      friends: [...preferences.friends, {
        id: `friend-${Date.now()}`,
        userId,
        name,
        avatar: Array.from(name)[0],
        color: colors[preferences.friends.length % colors.length],
      }],
    });
    setFriendNameDraft("");
    setFriendIdDraft("");
    setFriendError("");
  };

  const removeFriend = (id) => {
    updatePreferences({ friends: preferences.friends.filter((friend) => friend.id !== id) });
  };

  const startFriendChat = (friend) => {
    const existing = chats.find((chat) => chat.kind !== "group" && (chat.friendId === friend.id || chat.id === friend.id));
    if (existing) {
      openChat(existing.id);
    } else {
      const newChat = {
        id: `dm-${friend.id}`,
        friendId: friend.id,
        name: friend.name,
        avatar: friend.avatar,
        color: friend.color,
        online: false,
        unread: 0,
        messages: [],
      };
      setChats((items) => [newChat, ...items]);
      setSelectedId(newChat.id);
      setMobileChatOpen(true);
    }
    setFriendsOpen(false);
  };

  const releaseAttachments = (attachments = []) => {
    attachments.forEach((attachment) => {
      if (!attachment.url) return;
      URL.revokeObjectURL(attachment.url);
      attachmentUrlsRef.current.delete(attachment.url);
    });
  };

  const handleAttachmentChange = (event) => {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (!files.length) return;

    const maxSize = 25 * 1024 * 1024;
    const accepted = files.filter((file) => file.size <= maxSize);
    const rejectedCount = files.length - accepted.length;
    setAttachmentError(rejectedCount ? "25 MBを超えるファイルは添付できません。" : "");
    if (accepted.length === 0) return;

    const attachments = accepted.map((file, index) => {
      const url = URL.createObjectURL(file);
      attachmentUrlsRef.current.add(url);
      return {
        id: `attachment-${Date.now()}-${index}`,
        name: file.name,
        type: file.type || "application/octet-stream",
        size: file.size,
        url,
      };
    });
    setPendingAttachments((current) => [...current, ...attachments]);
  };

  const removePendingAttachment = (id) => {
    const attachment = pendingAttachments.find((item) => item.id === id);
    if (attachment) releaseAttachments([attachment]);
    setPendingAttachments((items) => items.filter((item) => item.id !== id));
  };

  const handleProfileImageChange = (event) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setSettingsError("プロフィール画像には画像ファイルを選択してください。");
      return;
    }
    if (file.size > 1024 * 1024) {
      setSettingsError("プロフィール画像は1 MB以下のファイルを選択してください。");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") updatePreferences({ profileImage: reader.result });
    };
    reader.onerror = () => setSettingsError("プロフィール画像を読み込めませんでした。");
    reader.readAsDataURL(file);
  };

  const openChat = (id) => {
    setSelectedId(id);
    setMobileChatOpen(true);
    setChats((items) => items.map((chat) => chat.id === id ? { ...chat, unread: 0 } : chat));
  };

  const sendMessage = (event) => {
    event.preventDefault();
    const text = draft.trim();
    if ((!text && pendingAttachments.length === 0) || !selectedChat || sendLockRef.current) return;
    sendLockRef.current = true;
    const now = new Date();
    const time = new Intl.DateTimeFormat("ja-JP", { hour: "2-digit", minute: "2-digit", hour12: false }).format(now);
    setChats((items) => items.map((chat) => chat.id === selectedId
      ? {
          ...chat,
          messages: [...chat.messages, {
            id: Date.now(),
            text,
            time,
            date: "今日",
            own: true,
            read: false,
            attachments: pendingAttachments,
            linkify: linkifyForNext ?? preferences.linkifyUrls,
            replyTo: replyingTo ? { id: replyingTo.id, text: replyingTo.text || "スタンプ", own: replyingTo.own } : null,
          }],
        }
      : chat));
    setDraft("");
    setPendingAttachments([]);
    setAttachmentError("");
    setReplyingTo(null);
    setComposerPicker(null);
    setLinkifyForNext(null);
  };

  const sendSticker = (sticker) => {
    if (!selectedChat) return;
    const now = new Date();
    const time = new Intl.DateTimeFormat("ja-JP", { hour: "2-digit", minute: "2-digit", hour12: false }).format(now);
    setChats((items) => items.map((chat) => chat.id === selectedId
      ? { ...chat, messages: [...chat.messages, { id: Date.now(), text: sticker.emoji || sticker.label, stickerImage: sticker.image || "", stickerLabel: sticker.label, sticker: true, time, date: "今日", own: true, read: false }] }
      : chat));
    setComposerPicker(null);
  };

  const insertEmoji = (emoji) => {
    setDraft((text) => `${text}${emoji}`);
    setComposerPicker(null);
    composerRef.current?.focus();
  };

  const replyToMessage = (message) => {
    setReplyingTo(message);
    setOpenMenuId(null);
    setReactionPickerId(null);
    setComposerPicker(null);
    composerRef.current?.focus();
  };

  const toggleReaction = (messageId, emoji) => {
    setChats((items) => items.map((chat) => chat.id !== selectedId ? chat : {
      ...chat,
      messages: chat.messages.map((message) => {
        if (message.id !== messageId) return message;
        const current = message.reactions ?? [];
        const existing = current.find((reaction) => reaction.emoji === emoji);
        if (!existing) return { ...message, reactions: [...current, { emoji, count: 1, mine: true }] };
        if (existing.mine) {
          return {
            ...message,
            reactions: current.filter((reaction) => reaction.emoji !== emoji || reaction.count > 1)
              .map((reaction) => reaction.emoji === emoji ? { ...reaction, count: reaction.count - 1, mine: false } : reaction),
          };
        }
        return {
          ...message,
          reactions: current.map((reaction) => reaction.emoji === emoji
            ? { ...reaction, count: reaction.count + 1, mine: true }
            : reaction),
        };
      }),
    }));
    setReactionPickerId(null);
  };

  const removeMessage = (messageId) => {
    const message = selectedChat?.messages.find((item) => item.id === messageId);
    if (message) releaseAttachments(message.attachments);
    setChats((items) => items.map((chat) => chat.id === selectedId
      ? { ...chat, messages: chat.messages.filter((message) => message.id !== messageId) }
      : chat));
    setOpenMenuId(null);
    setReactionPickerId(null);
  };

  const withdrawMessage = (messageId) => {
    const message = selectedChat?.messages.find((item) => item.id === messageId);
    if (message) releaseAttachments(message.attachments);
    setChats((items) => items.map((chat) => chat.id === selectedId
      ? {
          ...chat,
          messages: chat.messages.map((message) => message.id === messageId
            ? { ...message, text: "メッセージの送信を取り消しました", withdrawn: true, sticker: false, replyTo: null, reactions: [], attachments: [] }
            : message),
        }
      : chat));
    setOpenMenuId(null);
    setReactionPickerId(null);
  };

  const openGroupCreation = () => {
    setGroupNameDraft("");
    setGroupMemberIds([]);
    setGroupError("");
    setGroupCreateOpen(true);
  };

  const createGroup = (event) => {
    event.preventDefault();
    const name = groupNameDraft.trim();
    if (!name || groupMemberIds.length < 2) {
      setGroupError("グループ名を入力し、メンバーを2人以上選んでください。");
      return;
    }
    const members = preferences.friends
      .filter((contact) => groupMemberIds.includes(contact.id))
      .map(({ id, name, avatar, color }) => ({ id, name, avatar, color }));
    const chat = {
      id: `group-${Date.now()}`,
      name,
      avatar: "👥",
      color: "#72a1cc",
      online: false,
      unread: 0,
      kind: "group",
      members: [...members, { id: "self", name: preferences.displayName || "自分", avatar: "自", color: "#58b893" }],
      messages: [],
    };
    setChats((items) => [chat, ...items]);
    setSelectedId(chat.id);
    setMobileChatOpen(true);
    setGroupCreateOpen(false);
    setGroupNameDraft("");
    setGroupMemberIds([]);
    setGroupError("");
  };

  return (
    <main
      className={`messenger ${mobileChatOpen ? "chat-open" : ""}`}
      data-theme={preferences.theme}
      data-wallpaper={preferences.wallpaper}
      data-font-size={preferences.fontSize}
    >
      <aside className="conversation-panel">
        <header className="conversation-header">
          <div className="my-profile">
            <div className="avatar my-avatar">
              {preferences.profileImage
                ? <img src={preferences.profileImage} alt="" />
                : preferences.displayName.trim().slice(0, 1) || "?"}
            </div>
            <div><strong>メッセージ</strong><span>{preferences.displayName || "ユーザー"}</span></div>
          </div>
          <div className="conversation-actions">
            <button className="round-button settings-button" onClick={() => setSettingsOpen(true)} aria-label="設定を開く"><Icon name="settings" /></button>
            <button className="round-button friend-button" onClick={() => { setFriendError(""); setFriendsOpen(true); }} aria-label="友だち管理" title="友だち管理"><Icon name="friendAdd" /></button>
            <button className="round-button new-chat" onClick={openGroupCreation} aria-label="グループを作成" title="グループを作成"><Icon name="plus" /></button>
          </div>
        </header>

        <label className="chat-search">
          <Icon name="search" size={18} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="トークを検索" />
        </label>

        <div className="conversation-list">
          <h1>トーク</h1>
          {visibleChats.map((chat) => {
            const last = latestMessage(chat);
            return (
              <button key={chat.id} className={`conversation ${selectedId === chat.id ? "active" : ""}`} onClick={() => openChat(chat.id)}>
                <div className="avatar" style={{ background: chat.color }}>
                  {chat.avatar}
                  {chat.online && <i className="online-dot" />}
                </div>
                <div className="conversation-text">
                  <div className="conversation-top"><strong>{chat.name}{chat.kind === "group" && <span className="group-badge">GROUP</span>}</strong><time>{last?.time ?? ""}</time></div>
                  <div className="conversation-bottom">
                    <span>{messagePreview(last)}</span>
                    {chat.unread > 0 && <b>{chat.unread}</b>}
                  </div>
                </div>
              </button>
            );
          })}
          {visibleChats.length === 0 && <p className="no-conversations">トークが見つかりません</p>}
        </div>
        <footer className="panel-footer"><span className="status-dot" /> デモ版 · メッセージはこの画面内のみ</footer>
      </aside>

      <section className="chat-panel">
        {selectedChat ? (
          <>
            <header className="chat-header">
              <button className="round-button mobile-back" onClick={() => setMobileChatOpen(false)} aria-label="トーク一覧に戻る"><Icon name="back" /></button>
              <div className="avatar header-avatar" style={{ background: selectedChat.color }}>{selectedChat.avatar}</div>
              <div className="chat-contact">
                <strong>{selectedChat.name}</strong>
                <span>
                  {selectedChat.kind === "group"
                    ? `${selectedChat.members?.length ?? 0}人 · ${selectedChat.members?.map((member) => typeof member === "string" ? member : member.name).join("、")}`
                    : selectedChat.online ? "オンライン" : "最終アクセス 最近"}
                </span>
              </div>
              <button className="round-button" aria-label="その他"><Icon name="more" /></button>
            </header>

            <div className="message-area">
              <div className="date-divider"><span>メッセージ</span></div>
              {selectedChat.messages.map((message, index) => {
                const previous = selectedChat.messages[index - 1];
                const showDate = !previous || previous.date !== message.date;
                const senderName = message.sender ?? selectedChat.name;
                const groupMember = selectedChat.kind === "group"
                  ? selectedChat.members?.find((member) => (typeof member === "string" ? member : member.name) === senderName)
                  : null;
                const senderProfile = typeof groupMember === "object" && groupMember
                  ? groupMember
                  : preferences.friends.find((contact) => contact.name === senderName)
                    ?? contacts.find((contact) => contact.name === senderName);
                return (
                  <React.Fragment key={message.id}>
                    {showDate && <div className="date-label">{message.date}</div>}
                    <div className={`message-line ${message.own ? "mine" : ""}`}>
                      {!message.own && (
                        <div className="avatar message-avatar" style={{ background: senderProfile?.color ?? "#8b91a1" }}>
                          {senderProfile?.avatar ?? senderName.slice(0, 1)}
                        </div>
                      )}
                      <div className="message-content">
                        {!message.own && selectedChat.kind === "group" && <span className="message-sender">{senderName}</span>}
                        <div className="message-bottom">
                          {message.own && <span className="read-status">{message.read ? "既読" : ""}<br />{message.time}</span>}
                          <div className="bubble-wrap">
                            {message.replyTo && (
                              <div className="reply-quote">
                                <span>{message.replyTo.own ? "あなた" : selectedChat.name}</span>
                                <p>{message.replyTo.text}</p>
                              </div>
                            )}
                            {message.attachments?.length > 0 && (
                              <div className="message-attachments">
                                {message.attachments.map((attachment) => (
                                  attachment.type.startsWith("image/") ? (
                                    <a className="image-attachment" href={attachment.url} target="_blank" rel="noopener noreferrer" key={attachment.id}>
                                      <img src={attachment.url} alt={attachment.name} />
                                    </a>
                                  ) : attachment.type.startsWith("video/") ? (
                                    <div className="video-attachment" key={attachment.id}>
                                      <video src={attachment.url} controls preload="metadata" />
                                      <span>{attachment.name}</span>
                                    </div>
                                  ) : (
                                    <a className="file-attachment" href={attachment.url} download={attachment.name} key={attachment.id}>
                                      <Icon name="file" size={21} />
                                      <span><strong>{attachment.name}</strong><small>{formatFileSize(attachment.size)}</small></span>
                                    </a>
                                  )
                                ))}
                              </div>
                            )}
                            {(message.text || message.sticker) && (
                              <div className={`bubble ${message.sticker ? "sticker-bubble" : ""} ${message.withdrawn ? "withdrawn-bubble" : ""}`}>
                                {message.sticker
                                  ? <>{message.stickerImage
                                    ? <img className="sticker-message-image" src={message.stickerImage} alt={message.stickerLabel} />
                                    : <span className="sticker-message-emoji">{message.text}</span>}
                                    <span className="sticker-message-label">{message.stickerLabel}</span></>
                                  : renderTextWithLinks(message.text, message.linkify)}
                              </div>
                            )}
                            {!message.withdrawn && <div className="message-tools">
                              <button
                                className="message-menu-button"
                                aria-label="メッセージの操作"
                                aria-expanded={openMenuId === message.id}
                                onClick={() => { setOpenMenuId(openMenuId === message.id ? null : message.id); setReactionPickerId(null); }}
                              >
                                <Icon name="more" size={16} />
                              </button>
                              {openMenuId === message.id && (
                                <div className="message-menu">
                                  <button onClick={() => replyToMessage(message)}>返信</button>
                                  <button onClick={() => { setReactionPickerId(message.id); setOpenMenuId(null); }}>リアクション</button>
                                  <button onClick={() => removeMessage(message.id)}>削除</button>
                                  {message.own && <button className="unsend-action" onClick={() => withdrawMessage(message.id)}>送信を取り消す</button>}
                                </div>
                              )}
                              {reactionPickerId === message.id && (
                                <div className="reaction-picker">
                                  {quickReactions.map((emoji) => (
                                    <button key={emoji} onClick={() => toggleReaction(message.id, emoji)} aria-label={`${emoji}でリアクション`}>{emoji}</button>
                                  ))}
                                </div>
                              )}
                            </div>}
                            {message.reactions?.length > 0 && (
                              <div className={`reaction-list ${message.own ? "align-right" : ""}`}>
                                {message.reactions.map((reaction) => (
                                  <button
                                    key={reaction.emoji}
                                    className={reaction.mine ? "reacted" : ""}
                                    onClick={() => toggleReaction(message.id, reaction.emoji)}
                                    aria-label={`${reaction.emoji}のリアクションを切り替え`}
                                  >
                                    {reaction.emoji}<span>{reaction.count}</span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                          {!message.own && <time className="message-time">{message.time}</time>}
                        </div>
                      </div>
                    </div>
                  </React.Fragment>
                );
              })}
              {selectedChat.messages.length === 0 && (
                <p className="empty-chat">
                  {selectedChat.kind === "group" ? `${selectedChat.name}を作成しました。最初のメッセージを送ってみましょう` : "最初のメッセージを送ってみましょう"}
                </p>
              )}
              <div ref={messagesEndRef} />
            </div>

            <form className="message-composer" onSubmit={sendMessage}>
              {replyingTo && (
                <div className="reply-preview">
                  <div><strong>{replyingTo.own ? "自分への返信" : `${selectedChat.name}に返信`}</strong><span>{replyingTo.text || "スタンプ"}</span></div>
                  <button type="button" onClick={() => setReplyingTo(null)} aria-label="返信をキャンセル">×</button>
                </div>
              )}
              {pendingAttachments.length > 0 && (
                <div className="pending-attachments">
                  {pendingAttachments.map((attachment) => (
                    <div className="pending-attachment" key={attachment.id}>
                      {attachment.type.startsWith("image/")
                        ? <img src={attachment.url} alt="" />
                        : <span className="pending-file-icon"><Icon name={attachment.type.startsWith("video/") ? "video" : "file"} size={19} /></span>}
                      <span className="pending-attachment-name">{attachment.name}</span>
                      <button type="button" onClick={() => removePendingAttachment(attachment.id)} aria-label={`${attachment.name}を添付から削除`}>×</button>
                    </div>
                  ))}
                </div>
              )}
              {attachmentError && <p className="attachment-error" role="status">{attachmentError}</p>}
              <div className="composer-tools">
                <button type="button" className="round-button emoji-button" aria-label="絵文字を選ぶ" onClick={() => setComposerPicker(composerPicker === "emoji" ? null : "emoji")}><Icon name="smile" /></button>
                <button
                  type="button"
                  className="round-button sticker-button"
                  aria-label="スタンプを選ぶ"
                  onClick={() => {
                    setStickerCategory("すべて");
                    setComposerPicker(composerPicker === "sticker" ? null : "sticker");
                  }}
                >
                  <Icon name="sticker" />
                </button>
                <input
                  ref={attachmentInputRef}
                  className="visually-hidden"
                  type="file"
                  accept="image/*,video/*,.pdf,.txt,.csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip"
                  multiple
                  onChange={handleAttachmentChange}
                  aria-label="写真、動画、ファイルを選択"
                />
                <button type="button" className="round-button attachment-button" onClick={() => attachmentInputRef.current?.click()} aria-label="写真、動画、ファイルを添付">
                  <Icon name="attach" />
                </button>
                <button
                  type="button"
                  className={`round-button url-toggle-button ${linkifyForNext ?? preferences.linkifyUrls ? "enabled" : ""}`}
                  aria-label={`送信URLを${(linkifyForNext ?? preferences.linkifyUrls) ? "リンク化する" : "リンク化しない"}`}
                  aria-pressed={linkifyForNext ?? preferences.linkifyUrls}
                  title={`URLリンク ${(linkifyForNext ?? preferences.linkifyUrls) ? "ON" : "OFF"}（次の送信のみ）`}
                  onClick={() => setLinkifyForNext((value) => !(value ?? preferences.linkifyUrls))}
                >
                  <Icon name="link" size={18} />
                  <span className="url-toggle-state">{(linkifyForNext ?? preferences.linkifyUrls) ? "ON" : "OFF"}</span>
                </button>
                {composerPicker && (
                  <div className="composer-picker">
                    <div className="picker-heading">
                      <div>
                        <strong>{composerPicker === "emoji" ? "絵文字" : "スタンプを選ぶ"}</strong>
                        {composerPicker === "sticker" && <span>タップしてトークに送信</span>}
                      </div>
                      <button type="button" onClick={() => setComposerPicker(null)} aria-label="閉じる">×</button>
                    </div>
                    {composerPicker === "sticker" && (
                      <nav className="sticker-categories" aria-label="スタンプのカテゴリ">
                        {stickerCategories.map((category) => (
                          <button
                            key={category}
                            type="button"
                            className={stickerCategory === category ? "active" : ""}
                            onClick={() => setStickerCategory(category)}
                          >
                            {category}
                          </button>
                        ))}
                      </nav>
                    )}
                    <div className={`picker-grid ${composerPicker === "sticker" ? "sticker-grid" : ""}`}>
                      {composerPicker === "emoji" && emojiOptions.map((item) => (
                        <button
                          key={item}
                          type="button"
                          onClick={() => insertEmoji(item)}
                          aria-label={`絵文字 ${item} を入力`}
                        >
                          {item}
                        </button>
                      ))}
                      {composerPicker === "sticker" && allStickers
                        .filter((item) => stickerCategory === "すべて" || item.category === stickerCategory)
                        .map((item) => (
                          <button
                            key={`${item.category}-${item.label}`}
                            type="button"
                            className="sticker-card"
                            onClick={() => sendSticker(item)}
                            aria-label={`スタンプ ${item.label} を送信`}
                          >
                            {item.image
                              ? <img className="sticker-card-image" src={item.image} alt="" />
                              : <span className="sticker-emoji">{item.emoji}</span>}
                            <span className="sticker-name">{item.label}</span>
                          </button>
                        ))}
                    </div>
                  </div>
                )}
              </div>
              <textarea
                ref={composerRef}
                aria-label="メッセージ"
                placeholder="メッセージ、URLを入力"
                rows={1}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
                    event.preventDefault();
                    event.currentTarget.form.requestSubmit();
                  }
                }}
              />
              <button className="send-button" type="submit" disabled={!draft.trim() && pendingAttachments.length === 0} aria-label="送信"><Icon name="send" size={19} /></button>
              <span className="composer-hint">Enterで送信 · Shift+Enterで改行</span>
            </form>
          </>
        ) : (
          <div className="welcome-panel">
            <div className="welcome-mark">M</div>
            <h2>トークを始めましょう</h2>
            <p>左の一覧から会話を選択してください</p>
          </div>
        )}
      </section>
      {settingsOpen && (
        <div className="settings-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setSettingsOpen(false)}>
          <section className="settings-dialog" role="dialog" aria-modal="true" aria-labelledby="settings-title">
            <header className="settings-header">
              <div><span>PERSONALIZE</span><h2 id="settings-title">ユーザー設定</h2></div>
              <button className="round-button" onClick={() => setSettingsOpen(false)} aria-label="設定を閉じる">×</button>
            </header>
            <div className="settings-content">
              {settingsError && <p className="settings-error" role="status">{settingsError}</p>}

              <section className="settings-section">
                <h3>プロフィール</h3>
                <div className="self-user-id"><span>あなたの友だちID</span><code>{preferences.userId}</code></div>
                <div className="profile-image-settings">
                  <div className="avatar my-avatar profile-preview">
                    {preferences.profileImage ? <img src={preferences.profileImage} alt="プロフィール画像プレビュー" /> : preferences.displayName.trim().slice(0, 1) || "?"}
                  </div>
                  <div className="profile-image-controls">
                    <span>プロフィール画像 · 1 MB以下の画像</span>
                    <div>
                      <input
                        ref={profileImageInputRef}
                        className="visually-hidden"
                        type="file"
                        accept="image/*"
                        onChange={handleProfileImageChange}
                        aria-label="プロフィール画像を選択"
                      />
                      <button type="button" onClick={() => profileImageInputRef.current?.click()}>画像を選択</button>
                      {preferences.profileImage && <button type="button" className="remove-profile-image" onClick={() => updatePreferences({ profileImage: "" })}>画像を削除</button>}
                    </div>
                  </div>
                </div>
                <label className="settings-field">
                  <span>表示名</span>
                  <input
                    value={preferences.displayName}
                    maxLength={24}
                    onChange={(event) => updatePreferences({ displayName: event.target.value })}
                    placeholder="表示名を入力"
                  />
                </label>
              </section>

              <section className="settings-section">
                <h3>見た目</h3>
                <div className="settings-fields">
                  <label className="settings-field">
                    <span>アクセントカラー</span>
                    <select value={preferences.theme} onChange={(event) => updatePreferences({ theme: event.target.value })}>
                      <option value="mint">ミント</option>
                      <option value="lavender">ラベンダー</option>
                      <option value="blue">ブルー</option>
                    </select>
                  </label>
                  <label className="settings-field">
                    <span>トーク背景</span>
                    <select value={preferences.wallpaper} onChange={(event) => updatePreferences({ wallpaper: event.target.value })}>
                      <option value="mist">ミスト</option>
                      <option value="sky">スカイ</option>
                      <option value="peach">ピーチ</option>
                    </select>
                  </label>
                  <label className="settings-field">
                    <span>メッセージ文字サイズ</span>
                    <select value={preferences.fontSize} onChange={(event) => updatePreferences({ fontSize: event.target.value })}>
                      <option value="small">小</option>
                      <option value="normal">標準</option>
                      <option value="large">大</option>
                    </select>
                  </label>
                  <label className="settings-field">
                    <span>URLリンクの既定</span>
                    <select value={preferences.linkifyUrls ? "on" : "off"} onChange={(event) => updatePreferences({ linkifyUrls: event.target.value === "on" })}>
                      <option value="on">リンクとして開く</option>
                      <option value="off">テキストのまま</option>
                    </select>
                  </label>
                </div>
              </section>

              <section className="settings-section">
                <div className="settings-section-heading">
                  <div><h3>マイスタンプ</h3><span>追加したスタンプはこのブラウザーに保存されます</span></div>
                  <b>{preferences.customStickers.length}</b>
                </div>
                <form className="sticker-settings-form" onSubmit={addCustomSticker}>
                  <label className="settings-field sticker-emoji-field">
                    <span>絵文字（任意）</span>
                    <input
                      value={stickerDraft.emoji}
                      maxLength={12}
                      onChange={(event) => setStickerDraft((value) => ({ ...value, emoji: event.target.value }))}
                      placeholder="例: 🐼"
                    />
                  </label>
                  <label className="settings-field">
                    <span>スタンプ名</span>
                    <input
                      value={stickerDraft.label}
                      maxLength={20}
                      onChange={(event) => setStickerDraft((value) => ({ ...value, label: event.target.value }))}
                      placeholder="例: おつかれさま"
                    />
                  </label>
                  <label className="settings-field">
                    <span>カテゴリ</span>
                    <select value={stickerDraft.category} onChange={(event) => setStickerDraft((value) => ({ ...value, category: event.target.value }))}>
                      {stickerCategories.slice(1).map((category) => <option key={category} value={category}>{category}</option>)}
                    </select>
                  </label>
                  <div className="sticker-image-upload">
                    {stickerDraft.image
                      ? <img src={stickerDraft.image} alt="スタンプ画像プレビュー" />
                      : <span className="sticker-image-placeholder"><Icon name="attach" size={19} /></span>}
                    <div className="sticker-image-controls">
                      <strong>画像スタンプ</strong>
                      <small>任意 · 512 KB以下</small>
                      <div>
                        <input
                          ref={stickerImageInputRef}
                          className="visually-hidden"
                          type="file"
                          accept="image/*"
                          onChange={handleStickerImageChange}
                          aria-label="スタンプ画像を選択"
                        />
                        <button type="button" onClick={() => stickerImageInputRef.current?.click()}>画像を選択</button>
                        {stickerDraft.image && <button type="button" onClick={() => setStickerDraft((value) => ({ ...value, image: "" }))}>画像を外す</button>}
                      </div>
                    </div>
                  </div>
                  <button className="add-sticker-button" type="submit" disabled={(!stickerDraft.emoji.trim() && !stickerDraft.image) || !stickerDraft.label.trim()}>
                    <Icon name="plus" size={17} /> スタンプを追加
                  </button>
                </form>

                {preferences.customStickers.length > 0 ? (
                  <div className="custom-sticker-list">
                    {preferences.customStickers.map((sticker) => (
                      <div className="custom-sticker-item" key={sticker.id}>
                        {sticker.image
                          ? <img className="custom-sticker-emoji-image" src={sticker.image} alt="" />
                          : <span className="custom-sticker-emoji">{sticker.emoji}</span>}
                        <span className="custom-sticker-info"><strong>{sticker.label}</strong><small>{sticker.category}</small></span>
                        <button onClick={() => removeCustomSticker(sticker.id)} aria-label={`${sticker.label}を削除`}>削除</button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="no-custom-stickers">追加したスタンプはここに表示されます</p>
                )}
              </section>
            </div>
            <footer className="settings-footer">
              <span>設定はこのブラウザーに保存されます</span>
              <button onClick={() => setSettingsOpen(false)}>閉じる</button>
            </footer>
          </section>
        </div>
      )}
      {friendsOpen && (
        <div className="settings-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setFriendsOpen(false)}>
          <section className="settings-dialog friend-dialog" role="dialog" aria-modal="true" aria-labelledby="friends-title">
            <header className="settings-header">
              <div><span>FRIENDS</span><h2 id="friends-title">友だち</h2></div>
              <button className="round-button" onClick={() => setFriendsOpen(false)} aria-label="友だち画面を閉じる">×</button>
            </header>
            <div className="friend-dialog-content">
              <div className="friend-share-id">
                <div><strong>あなたの友だちID</strong><span>このIDを相手に共有してください</span></div>
                <code>{preferences.userId}</code>
              </div>
              <form className="friend-add-form" onSubmit={addFriend}>
                <h3>友だちを追加</h3>
                <div className="friend-add-fields">
                  <label className="settings-field">
                    <span>友だちのID</span>
                    <input value={friendIdDraft} onChange={(event) => setFriendIdDraft(event.target.value)} placeholder="例: CHAT-ABC123" />
                  </label>
                  <label className="settings-field">
                    <span>表示名</span>
                    <input value={friendNameDraft} maxLength={24} onChange={(event) => setFriendNameDraft(event.target.value)} placeholder="友だちの名前" />
                  </label>
                </div>
                <button className="add-sticker-button" type="submit" disabled={!friendIdDraft.trim() || !friendNameDraft.trim()}>
                  <Icon name="friendAdd" size={17} /> 友だちに追加
                </button>
                {friendError && <p className="settings-error" role="alert">{friendError}</p>}
                <p className="friend-demo-note">デモ版では入力情報をこのブラウザーに登録します。相手のID検索や承認通知は行いません。</p>
              </form>
              <label className="friend-search">
                <Icon name="search" size={17} />
                <input value={friendSearch} onChange={(event) => setFriendSearch(event.target.value)} placeholder="友だちを検索" />
              </label>
              <div className="friend-list">
                <h3>登録済み · {preferences.friends.length}</h3>
                {visibleFriends.map((friend) => (
                  <div className="friend-row" key={friend.id}>
                    <span className="avatar" style={{ background: friend.color }}>{friend.avatar}</span>
                    <div className="friend-row-info"><strong>{friend.name}</strong><small>{friend.userId}</small></div>
                    <button className="friend-chat-button" onClick={() => startFriendChat(friend)}>トーク</button>
                    <button className="friend-remove-button" onClick={() => removeFriend(friend.id)} aria-label={`${friend.name}を友だちから削除`}>削除</button>
                  </div>
                ))}
                {visibleFriends.length === 0 && <p className="no-friends">該当する友だちはいません</p>}
              </div>
            </div>
          </section>
        </div>
      )}
      {groupCreateOpen && (
        <div className="settings-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setGroupCreateOpen(false)}>
          <section className="settings-dialog group-create-dialog" role="dialog" aria-modal="true" aria-labelledby="group-title">
            <header className="settings-header">
              <div><span>NEW CONVERSATION</span><h2 id="group-title">グループを作成</h2></div>
              <button className="round-button" onClick={() => setGroupCreateOpen(false)} aria-label="閉じる">×</button>
            </header>
            <form className="group-create-form" onSubmit={createGroup}>
              <label className="settings-field">
                <span>グループ名</span>
                <input value={groupNameDraft} maxLength={32} onChange={(event) => setGroupNameDraft(event.target.value)} placeholder="例: 週末のお出かけ" />
              </label>
              <fieldset className="group-member-fieldset">
                <legend>メンバーを選択（2人以上）</legend>
                {preferences.friends.map((contact) => (
                  <label className="group-member-option" key={contact.id}>
                    <input
                      type="checkbox"
                      checked={groupMemberIds.includes(contact.id)}
                      onChange={(event) => setGroupMemberIds((ids) => event.target.checked
                        ? [...ids, contact.id]
                        : ids.filter((id) => id !== contact.id))}
                    />
                    <span className="avatar" style={{ background: contact.color }}>{contact.avatar}</span>
                    <span>{contact.name}</span>
                  </label>
                ))}
              </fieldset>
              {groupError && <p className="settings-error" role="alert">{groupError}</p>}
              <footer className="group-create-footer">
                <span>あなたを含む{groupMemberIds.length + 1}人のグループになります</span>
                <button className="add-sticker-button" type="submit" disabled={!groupNameDraft.trim() || groupMemberIds.length < 2}>
                  <Icon name="plus" size={17} /> グループを作成
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}

export default function App() {
  if (isSupabaseConfigured && supabase) return <RemoteApp client={supabase} />;
  return (
    <>
      <DemoApp />
      <div className="demo-mode-notice" role="status">
        デモモード：このブラウザー内だけに保存されます。友だちと共有するにはSupabaseの設定が必要です。
      </div>
    </>
  );
}

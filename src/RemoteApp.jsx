import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

const publicProfile = async (client, profile) => {
  if (!profile?.avatar_path) return { ...profile, avatar_url: "" };
  const { data, error } = await client.storage.from("chat-files").createSignedUrl(profile.avatar_path, 3600);
  if (error) throw error;
  return { ...profile, avatar_url: data.signedUrl };
};

const messageText = (body, enabled) => {
  if (!enabled) return body;
  return body.split(/(https?:\/\/[^\s<]+)/gi).map((part, index) => {
    if (!/^https?:\/\//i.test(part)) return part;
    const punctuation = part.match(/[.,!?;:，。！？、）)\]]+$/u)?.[0] ?? "";
    const href = part.slice(0, part.length - punctuation.length);
    try {
      const url = new URL(href);
      if (url.protocol !== "http:" && url.protocol !== "https:") return part;
      return <React.Fragment key={`${href}-${index}`}><a href={href} target="_blank" rel="noopener noreferrer">{href}</a>{punctuation}</React.Fragment>;
    } catch {
      return part;
    }
  });
};

const fileSize = (size) => size < 1048576 ? `${Math.max(1, Math.round(size / 1024))} KB` : `${(size / 1048576).toFixed(1)} MB`;
const QUICK_REACTIONS = ["❤️", "👍", "😂", "😮", "😢", "🙏"];
const EMOJI_OPTIONS = ["😀", "😂", "🥹", "😍", "😊", "🤔", "🎉", "👍", "🙏", "❤️", "✨", "🌸"];
const STICKER_CATEGORIES = ["あいさつ", "リアクション", "気持ち", "日常", "季節"];
const DEFAULT_STICKERS = [
  { emoji: "👋", label: "こんにちは", category: "あいさつ" },
  { emoji: "🌅", label: "おはよう", category: "あいさつ" },
  { emoji: "🙏", label: "ありがとう", category: "あいさつ" },
  { emoji: "🙇", label: "よろしく", category: "あいさつ" },
  { emoji: "☕", label: "おつかれさま", category: "あいさつ" },
  { emoji: "🌙", label: "おやすみ", category: "あいさつ" },
  { emoji: "🎉", label: "やったー！", category: "リアクション" },
  { emoji: "👏", label: "拍手！", category: "リアクション" },
  { emoji: "👍", label: "いいね", category: "リアクション" },
  { emoji: "👌", label: "OK！", category: "リアクション" },
  { emoji: "🤔", label: "考え中", category: "リアクション" },
  { emoji: "🥰", label: "うれしい", category: "気持ち" },
  { emoji: "💖", label: "大好き", category: "気持ち" },
  { emoji: "🥺", label: "ごめんね", category: "気持ち" },
  { emoji: "😭", label: "かなしい", category: "気持ち" },
  { emoji: "🍙", label: "ごはん！", category: "日常" },
  { emoji: "💪", label: "がんばる", category: "日常" },
  { emoji: "😴", label: "ねむい…", category: "日常" },
  { emoji: "🌸", label: "さくら", category: "季節" },
  { emoji: "🎂", label: "おめでとう", category: "季節" },
];

const loadRemotePreferences = () => {
  try {
    const saved = JSON.parse(window.localStorage.getItem("my-chat-remote-preferences") || "{}");
    return {
      theme: ["mint", "lavender", "blue"].includes(saved.theme) ? saved.theme : "mint",
      wallpaper: ["mist", "sky", "peach"].includes(saved.wallpaper) ? saved.wallpaper : "mist",
      fontSize: ["small", "normal", "large"].includes(saved.fontSize) ? saved.fontSize : "normal",
      linkifyUrls: typeof saved.linkifyUrls === "boolean" ? saved.linkifyUrls : true,
      customStickers: Array.isArray(saved.customStickers) ? saved.customStickers.filter((sticker) => sticker
        && typeof sticker.id === "string"
        && typeof sticker.label === "string"
        && STICKER_CATEGORIES.includes(sticker.category)
        && ((typeof sticker.emoji === "string" && sticker.emoji.length > 0)
          || (typeof sticker.image === "string" && sticker.image.startsWith("data:image/")))) : [],
    };
  } catch {
    return { theme: "mint", wallpaper: "mist", fontSize: "normal", linkifyUrls: true, customStickers: [] };
  }
};

export default function RemoteApp({ client }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [chats, setChats] = useState([]);
  const [friends, setFriends] = useState([]);
  const [requests, setRequests] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [draft, setDraft] = useState("");
  const [files, setFiles] = useState([]);
  const [friendId, setFriendId] = useState("");
  const [friendResult, setFriendResult] = useState(null);
  const [inviteFeedback, setInviteFeedback] = useState("");
  const [inviteQr, setInviteQr] = useState("");
  const [displayNameDraft, setDisplayNameDraft] = useState("");
  const [groupName, setGroupName] = useState("");
  const [groupMemberIds, setGroupMemberIds] = useState([]);
  const [groupAvatarFile, setGroupAvatarFile] = useState(null);
  const [groupAvatarPreview, setGroupAvatarPreview] = useState("");
  const [groupAvatarRemoved, setGroupAvatarRemoved] = useState(false);
  const [dialog, setDialog] = useState("");
  const [viewerInput, setViewerInput] = useState("");
  const [viewerUrl, setViewerUrl] = useState("");
  const [viewerError, setViewerError] = useState("");
  const [preferences, setPreferences] = useState(loadRemotePreferences);
  const [replyingTo, setReplyingTo] = useState(null);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [reactionPickerId, setReactionPickerId] = useState(null);
  const [composerPicker, setComposerPicker] = useState(null);
  const [stickerCategory, setStickerCategory] = useState("すべて");
  const [stickerDraft, setStickerDraft] = useState({ emoji: "", label: "", category: STICKER_CATEGORIES[0], image: "" });
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [linkify, setLinkify] = useState(preferences.linkifyUrls);
  const [error, setError] = useState("");
  const [inviteHandled, setInviteHandled] = useState(false);
  const fileInputRef = useRef(null);
  const avatarInputRef = useRef(null);
  const stickerImageInputRef = useRef(null);
  const groupAvatarInputRef = useRef(null);
  const composerRef = useRef(null);
  const allStickers = useMemo(() => [...DEFAULT_STICKERS, ...preferences.customStickers], [preferences.customStickers]);

  const selectedChat = chats.find((chat) => chat.id === selectedId);
  const acceptedFriends = useMemo(() => friends, [friends]);
  const friendInviteUrl = useMemo(() => {
    if (!profile) return "";
    const url = new URL(window.location.href);
    url.search = "";
    url.hash = "";
    url.searchParams.set("friend", profile.handle);
    return url.toString();
  }, [profile]);

  useEffect(() => {
    try {
      window.localStorage.setItem("my-chat-remote-preferences", JSON.stringify(preferences));
    } catch (cause) {
      setError(`設定をこの端末に保存できませんでした: ${cause.message}`);
    }
  }, [preferences]);

  useEffect(() => {
    setReplyingTo(null);
    setOpenMenuId(null);
    setReactionPickerId(null);
    setComposerPicker(null);
    setFiles([]);
  }, [selectedId]);

  useEffect(() => {
    let active = true;
    const authenticate = async () => {
      setLoading(true);
      const { data: sessionData, error: sessionError } = await client.auth.getSession();
      if (sessionError) throw sessionError;
      let session = sessionData.session;
      if (!session) {
        const { data, error: signInError } = await client.auth.signInAnonymously();
        if (signInError) throw signInError;
        session = data.session;
      }
      if (!session?.user) throw new Error("ユーザーセッションを作成できませんでした。");
      const authUser = session.user;
      const { data: existing, error: profileError } = await client.from("profiles").select("*").eq("id", authUser.id).maybeSingle();
      if (profileError) throw profileError;
      const userHandle = `CHAT-${authUser.id.replaceAll("-", "").slice(0, 8).toUpperCase()}`;
      const userProfile = existing ?? {
        id: authUser.id,
        handle: userHandle,
        display_name: "ユーザー",
        avatar_path: null,
      };
      if (!existing) {
        const { error: insertError } = await client.from("profiles").insert(userProfile);
        if (insertError) throw insertError;
      }
      if (!active) return;
      setUser(authUser);
      setProfile(await publicProfile(client, userProfile));
    };
    authenticate()
      .catch((cause) => { if (active) setError(`接続できませんでした: ${cause.message}`); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [client]);

  const reloadData = useCallback(async () => {
    if (!user) return;
    const { data: memberships, error: membershipsError } = await client
      .from("conversation_members")
      .select("conversation_id, conversations(id, name, kind, created_at, avatar_path, created_by)")
      .eq("user_id", user.id);
    if (membershipsError) throw membershipsError;
    const conversationIds = memberships.map((row) => row.conversation_id);

    let memberRows = [];
    let messageRows = [];
    let reactionRows = [];
    if (conversationIds.length) {
      const [membersResult, messagesResult] = await Promise.all([
        client.from("conversation_members").select("conversation_id, user_id, profiles(id, handle, display_name, avatar_path)").in("conversation_id", conversationIds),
        client.from("messages").select("*").in("conversation_id", conversationIds).order("created_at", { ascending: true }),
      ]);
      if (membersResult.error) throw membersResult.error;
      if (messagesResult.error) throw messagesResult.error;
      memberRows = membersResult.data;
      messageRows = messagesResult.data;
      if (messageRows.length) {
        const { data, error: reactionError } = await client
          .from("message_reactions")
          .select("message_id, user_id, emoji")
          .in("message_id", messageRows.map((message) => message.id));
        if (reactionError) throw reactionError;
        reactionRows = data;
      }
    }
    const rawMessagesById = new Map(messageRows.map((message) => [message.id, message]));
    const reactionsByMessage = new Map();
    reactionRows.forEach((reaction) => {
      const reactions = reactionsByMessage.get(reaction.message_id) ?? [];
      const existing = reactions.find((item) => item.emoji === reaction.emoji);
      if (existing) {
        existing.count += 1;
        existing.mine ||= reaction.user_id === user.id;
      } else {
        reactions.push({ emoji: reaction.emoji, count: 1, mine: reaction.user_id === user.id });
      }
      reactionsByMessage.set(reaction.message_id, reactions);
    });
    const memberProfiles = await Promise.all(memberRows.map(async (row) => ({
      ...row,
      profile: await publicProfile(client, row.profiles),
    })));
    const messages = await Promise.all(messageRows.map(async (message) => {
      const attachments = await Promise.all((message.attachments ?? []).map(async (attachment) => {
        const { data, error: signedError } = await client.storage.from("chat-files").createSignedUrl(attachment.path, 3600);
        if (signedError) throw signedError;
        return { ...attachment, url: data.signedUrl };
      }));
      return {
        ...message,
        attachments,
        replyMessage: message.reply_to ? rawMessagesById.get(message.reply_to) ?? null : null,
        reactions: reactionsByMessage.get(message.id) ?? [],
      };
    }));
    const enrichedMemberships = await Promise.all(memberships.map(async (row) => {
      const details = row.conversations;
      if (!details?.avatar_path) return { ...row, conversation: { ...details, avatar_url: "" } };
      const { data, error: signedError } = await client.storage.from("chat-files").createSignedUrl(details.avatar_path, 3600);
      if (signedError) throw signedError;
      return { ...row, conversation: { ...details, avatar_url: data.signedUrl } };
    }));
    const enrichedChats = enrichedMemberships.map((row) => {
      const details = row.conversation;
      const members = memberProfiles
        .filter((member) => member.conversation_id === row.conversation_id)
        .map((member) => member.profile);
      return {
        ...details,
        members,
        messages: messages.filter((message) => message.conversation_id === row.conversation_id),
      };
    }).sort((a, b) => {
      const aTime = a.messages.at(-1)?.created_at ?? a.created_at;
      const bTime = b.messages.at(-1)?.created_at ?? b.created_at;
      return new Date(bTime) - new Date(aTime);
    });

    const { data: friendRows, error: friendsError } = await client
      .from("friend_requests")
      .select("*")
      .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
      .order("created_at", { ascending: false });
    if (friendsError) throw friendsError;
    const acceptedRows = friendRows.filter((request) => request.status === "accepted");
    const profileIds = [...new Set(acceptedRows.map((request) => request.requester_id === user.id ? request.addressee_id : request.requester_id))];
    let friendProfiles = [];
    if (profileIds.length) {
      const { data, error: friendProfilesError } = await client.from("profiles").select("*").in("id", profileIds);
      if (friendProfilesError) throw friendProfilesError;
      friendProfiles = await Promise.all(data.map((friend) => publicProfile(client, friend)));
    }
    const requesterIds = [...new Set(friendRows
      .filter((request) => request.addressee_id === user.id && request.status === "pending")
      .map((request) => request.requester_id))];
    let requesterProfiles = [];
    if (requesterIds.length) {
      const { data, error: requesterProfilesError } = await client.from("profiles").select("id, display_name, handle").in("id", requesterIds);
      if (requesterProfilesError) throw requesterProfilesError;
      requesterProfiles = data;
    }
    setChats(enrichedChats);
    setFriends(friendProfiles);
    setRequests(friendRows
      .filter((request) => request.status === "pending")
      .map((request) => ({
        ...request,
        requester: requesterProfiles.find((requester) => requester.id === request.requester_id),
      })));
  }, [client, user]);

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    const refresh = () => reloadData().catch((cause) => { if (active) setError(`同期エラー: ${cause.message}`); });
    refresh();
    const channel = client.channel(`chat-user-${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "message_reactions" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "conversations" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "conversation_members" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "friend_requests" }, refresh)
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR") setError("リアルタイム接続に失敗しました。");
      });
    return () => {
      active = false;
      client.removeChannel(channel);
    };
  }, [client, reloadData, user]);

  useEffect(() => {
    if (!user || !profile || inviteHandled) return;
    const url = new URL(window.location.href);
    const invitedHandle = url.searchParams.get("friend")?.trim().toUpperCase();
    if (!invitedHandle) {
      setInviteHandled(true);
      return;
    }
    setInviteHandled(true);
    url.searchParams.delete("friend");
    window.history.replaceState({}, "", url);
    setFriendId(invitedHandle);
    setDialog("friends");
    setError("");
    let active = true;
    client.from("profiles")
      .select("id, handle, display_name, avatar_path")
      .eq("handle", invitedHandle)
      .maybeSingle()
      .then(async ({ data, error: lookupError }) => {
        if (!active) return;
        if (lookupError) throw lookupError;
        if (!data) {
          setError("招待リンクの友だちが見つかりませんでした。");
          return;
        }
        if (data.id === user.id) {
          setError("これはあなた自身の招待リンクです。友だちに共有してください。");
          return;
        }
        if (friends.some((friend) => friend.id === data.id)) {
          setError("すでに友だちに登録されています。");
          return;
        }
        setFriendResult(await publicProfile(client, data));
      })
      .catch((cause) => { if (active) setError(`招待リンクを確認できませんでした: ${cause.message}`); });
    return () => { active = false; };
  }, [client, friends, inviteHandled, profile, user]);

  useEffect(() => {
    if (dialog !== "friends" || !friendInviteUrl) {
      setInviteQr("");
      return undefined;
    }
    let active = true;
    import("qrcode").then(({ default: QRCode }) => QRCode.toDataURL(friendInviteUrl, { width: 176, margin: 1, errorCorrectionLevel: "M" }))
      .then((dataUrl) => { if (active) setInviteQr(dataUrl); })
      .catch((cause) => { if (active) setError(`招待QRコードを作成できませんでした: ${cause.message}`); });
    return () => { active = false; };
  }, [dialog, friendInviteUrl]);

  const searchFriend = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setFriendResult(null);
    const handle = friendId.trim().toUpperCase();
    const { data, error: lookupError } = await client.from("profiles").select("id, handle, display_name, avatar_path").eq("handle", handle).maybeSingle();
    setBusy(false);
    if (lookupError) { setError(lookupError.message); return; }
    if (!data) { setError("その友だちIDは見つかりませんでした。"); return; }
    if (data.id === user.id) { setError("自分自身は友だちに追加できません。"); return; }
    if (friends.some((friend) => friend.id === data.id)) { setError("すでに友だちに登録されています。"); return; }
    setFriendResult(await publicProfile(client, data));
  };

  const shareInviteLink = async () => {
    setError("");
    setInviteFeedback("");
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${profile.display_name}を友だちに追加`,
          text: `チャットで${profile.display_name}に友だち申請を送れます。`,
          url: friendInviteUrl,
        });
        setInviteFeedback("招待リンクを共有しました。相手の承認後にチャットできます。");
        return;
      }
      await navigator.clipboard.writeText(friendInviteUrl);
      setInviteFeedback("招待リンクをコピーしました。友だちに送ってください。");
    } catch (cause) {
      if (cause.name !== "AbortError") setError(`招待リンクを共有できませんでした: ${cause.message}`);
    }
  };

  const copyInviteLink = async () => {
    setError("");
    try {
      await navigator.clipboard.writeText(friendInviteUrl);
      setInviteFeedback("招待リンクをコピーしました。友だちに送ってください。");
    } catch (cause) {
      setError(`招待リンクをコピーできませんでした: ${cause.message}`);
    }
  };

  const loadViewerUrl = (value) => {
    const trimmed = value.trim();
    if (!trimmed) {
      setViewerError("表示するURLを入力してください。");
      return;
    }
    const normalized = /^[a-z][a-z\d+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      const url = new URL(normalized);
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        setViewerError("http:// または https:// のURLを入力してください。");
        return;
      }
      setViewerInput(url.href);
      setViewerUrl(url.href);
      setViewerError("");
    } catch {
      setViewerError("有効なURLを入力してください。");
    }
  };

  const sendFriendRequest = async () => {
    setBusy(true);
    setError("");
    const { error: requestError } = await client.from("friend_requests").insert({ requester_id: user.id, addressee_id: friendResult.id });
    setBusy(false);
    if (requestError) { setError(requestError.code === "23505" ? "この相手にはすでに申請済みです。" : requestError.message); return; }
    setFriendResult(null);
    setFriendId("");
    setError("友だち申請を送信しました。相手の承認後にチャットできます。");
    await reloadData();
  };

  const answerRequest = async (requestId, accept) => {
    setBusy(true);
    setError("");
    const { error: responseError } = await client.rpc("respond_to_friend_request", { p_request_id: requestId, p_accept: accept });
    setBusy(false);
    if (responseError) { setError(responseError.message); return; }
    await reloadData();
  };

  const createConversation = async (kind, memberIds, name) => {
    setBusy(true);
    setError("");
    const { data, error: createError } = await client.rpc("create_conversation", {
      p_name: name,
      p_kind: kind,
      p_member_ids: memberIds,
    });
    setBusy(false);
    if (createError) { setError(createError.message); return; }
    setDialog("");
    setGroupMemberIds([]);
    setGroupName("");
    await reloadData();
    setSelectedId(data);
  };

  const openDirectMessage = async (friend) => {
    const existing = chats.find((chat) => chat.kind === "dm" && chat.members.some((member) => member.id === friend.id));
    if (existing) { setSelectedId(existing.id); setDialog(""); return; }
    await createConversation("dm", [friend.id], friend.display_name);
  };

  const openGroupSettings = (chat) => {
    setGroupName(chat.name);
    setGroupMemberIds([]);
    setGroupAvatarFile(null);
    setGroupAvatarPreview("");
    setGroupAvatarRemoved(false);
    setDialog("group-settings");
  };

  const chooseGroupAvatar = (event) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 2 * 1024 * 1024) {
      setError("グループ画像は2 MB以下の画像を選択してください。");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setGroupAvatarFile(file);
        setGroupAvatarPreview(reader.result);
        setGroupAvatarRemoved(false);
      }
    };
    reader.onerror = () => setError("グループ画像を読み込めませんでした。");
    reader.readAsDataURL(file);
  };

  const saveGroupDetails = async (event) => {
    event.preventDefault();
    if (!selectedChat || selectedChat.kind !== "group" || !groupName.trim() || busy) return;
    setBusy(true);
    setError("");
    let uploadedPath = null;
    let detailsSaved = false;
    try {
      let avatarPath = selectedChat.avatar_path ?? null;
      if (groupAvatarFile) {
        const extension = groupAvatarFile.name.split(".").pop()?.replace(/[^\w]/g, "") || "img";
        uploadedPath = `${selectedChat.id}/${user.id}/group-avatar-${Date.now()}.${extension}`;
        const { error: uploadError } = await client.storage.from("chat-files").upload(uploadedPath, groupAvatarFile, { upsert: false });
        if (uploadError) throw uploadError;
        avatarPath = uploadedPath;
      } else if (groupAvatarRemoved) {
        avatarPath = null;
      }
      const { error: updateError } = await client.rpc("update_group_details", {
        p_conversation_id: selectedChat.id,
        p_name: groupName.trim(),
        p_avatar_path: avatarPath,
      });
      if (updateError) throw updateError;
      detailsSaved = true;
      await reloadData();
      setDialog("");
      setGroupAvatarFile(null);
      setGroupAvatarPreview("");
      setGroupAvatarRemoved(false);
    } catch (cause) {
      let cleanupFailure = "";
      if (uploadedPath && !detailsSaved) {
        try {
          const { error: cleanupError } = await client.storage.from("chat-files").remove([uploadedPath]);
          if (cleanupError) cleanupFailure = ` 添付した画像の後片付けにも失敗しました: ${cleanupError.message}`;
        } catch (cleanupError) {
          cleanupFailure = ` 添付した画像の後片付けにも失敗しました: ${cleanupError.message}`;
        }
      }
      setError(`${cause.message || "グループ設定を保存できませんでした。"}${cleanupFailure}`);
    } finally {
      setBusy(false);
    }
  };

  const addGroupMembers = async (event) => {
    event.preventDefault();
    if (!selectedChat || groupMemberIds.length === 0 || busy) return;
    setBusy(true);
    setError("");
    const { error: addError } = await client.rpc("add_group_members", {
      p_conversation_id: selectedChat.id,
      p_member_ids: groupMemberIds,
    });
    if (addError) {
      setBusy(false);
      setError(addError.message);
      return;
    }
    try {
      setGroupMemberIds([]);
      await reloadData();
    } catch (cause) {
      setError(`メンバーを追加しましたが、一覧を更新できませんでした: ${cause.message}`);
    } finally {
      setBusy(false);
    }
  };

  const leaveGroup = async () => {
    if (!selectedChat || selectedChat.kind !== "group" || busy) return;
    if (!window.confirm(`「${selectedChat.name}」から退出しますか？`)) return;
    setBusy(true);
    setError("");
    const { error: leaveError } = await client.rpc("leave_group", { p_conversation_id: selectedChat.id });
    if (leaveError) {
      setBusy(false);
      setError(leaveError.message);
      return;
    }
    setDialog("");
    setSelectedId(null);
    try {
      await reloadData();
    } catch (cause) {
      setError(`グループを退出しましたが、一覧を更新できませんでした: ${cause.message}`);
    } finally {
      setBusy(false);
    }
  };

  const submitMessage = async (event) => {
    event.preventDefault();
    if (!selectedChat || (!draft.trim() && files.length === 0) || busy) return;
    setBusy(true);
    setError("");
    const attachments = [];
    let messageSaved = false;
    try {
      for (const [index, file] of files.entries()) {
        if (file.size > 25 * 1024 * 1024) {
          throw new Error(`${file.name}: 25 MBを超えるファイルは添付できません。`);
        }
        const safeName = file.name.replace(/[^\w.-]/g, "_");
        const path = `${selectedChat.id}/${user.id}/${Date.now()}-${index}-${safeName}`;
        const { error: uploadError } = await client.storage.from("chat-files").upload(path, file, { upsert: false });
        if (uploadError) throw new Error(`添付ファイルをアップロードできませんでした: ${uploadError.message}`);
        attachments.push({ path, name: file.name, type: file.type || "application/octet-stream", size: file.size });
      }
      const { error: messageError } = await client.from("messages").insert({
        conversation_id: selectedChat.id,
        sender_id: user.id,
        body: draft.trim(),
        linkify_urls: linkify,
        attachments,
        reply_to: replyingTo?.id ?? null,
      });
      if (messageError) throw messageError;
      messageSaved = true;
      setDraft("");
      setFiles([]);
      setReplyingTo(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await reloadData();
    } catch (cause) {
      let cleanupMessage = "";
      if (attachments.length && !messageSaved) {
        try {
          const { error: cleanupError } = await client.storage.from("chat-files").remove(attachments.map((file) => file.path));
          if (cleanupError) cleanupMessage = ` 添付ファイルの後片付けにも失敗しました: ${cleanupError.message}`;
        } catch (cleanupError) {
          cleanupMessage = ` 添付ファイルの後片付けにも失敗しました: ${cleanupError.message}`;
        }
      }
      setError(`${cause.message || "メッセージを送信できませんでした。"}${cleanupMessage}`);
    } finally {
      setBusy(false);
    }
  };

  const sendSticker = async (sticker) => {
    if (!selectedChat || busy) return;
    setBusy(true);
    setError("");
    const body = sticker.emoji || sticker.label;
    const { error: sendError } = await client.from("messages").insert({
      conversation_id: selectedChat.id,
      sender_id: user.id,
      body,
      linkify_urls: false,
      attachments: [],
      sticker: { emoji: sticker.emoji, label: sticker.label, image: sticker.image || "" },
    });
    setBusy(false);
    if (sendError) { setError(sendError.message); return; }
    setComposerPicker(null);
    await reloadData();
  };

  const toggleReaction = async (message, emoji) => {
    if (busy) return;
    setBusy(true);
    setError("");
    const ownReaction = message.reactions.find((reaction) => reaction.emoji === emoji && reaction.mine);
    const result = ownReaction
      ? await client.from("message_reactions").delete().eq("message_id", message.id).eq("user_id", user.id).eq("emoji", emoji)
      : await client.from("message_reactions").insert({ message_id: message.id, user_id: user.id, emoji });
    setBusy(false);
    if (result.error) { setError(result.error.message); return; }
    setReactionPickerId(null);
    await reloadData();
  };

  const deleteMessage = async (message) => {
    if (message.sender_id !== user.id || !window.confirm("このメッセージをトーク全員から削除しますか？")) return;
    setBusy(true);
    setError("");
    const { error: deleteError } = await client.from("messages").delete().eq("id", message.id);
    if (deleteError) {
      setBusy(false);
      setError(deleteError.message);
      return;
    }
    const attachmentPaths = message.attachments.map((file) => file.path);
    if (attachmentPaths.length) {
      const { error: cleanupError } = await client.storage.from("chat-files").remove(attachmentPaths);
      if (cleanupError) setError(`メッセージは削除しましたが、添付ファイルの削除に失敗しました: ${cleanupError.message}`);
    }
    setBusy(false);
    setReactionPickerId(null);
    await reloadData();
  };

  const addCustomSticker = (event) => {
    event.preventDefault();
    const label = stickerDraft.label.trim();
    if (!label || (!stickerDraft.emoji.trim() && !stickerDraft.image)) return;
    setPreferences((current) => ({
      ...current,
      customStickers: [...current.customStickers, {
        id: crypto.randomUUID(),
        emoji: stickerDraft.emoji.trim(),
        label,
        category: stickerDraft.category,
        image: stickerDraft.image,
      }],
    }));
    setStickerDraft({ emoji: "", label: "", category: STICKER_CATEGORIES[0], image: "" });
    if (stickerImageInputRef.current) stickerImageInputRef.current.value = "";
  };

  const chooseStickerImage = (event) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 512 * 1024) {
      setError("スタンプ画像は512 KB以下の画像を選択してください。");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setStickerDraft((current) => ({ ...current, image: reader.result }));
    };
    reader.onerror = () => setError("スタンプ画像を読み込めませんでした。");
    reader.readAsDataURL(file);
  };

  const updateProfileImage = async (event) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 1024 * 1024) {
      setError("プロフィール画像は1 MB以下の画像を選択してください。");
      return;
    }
    setBusy(true);
    const path = `profiles/${user.id}/avatar-${Date.now()}.${file.name.split(".").pop()}`;
    const { error: uploadError } = await client.storage.from("chat-files").upload(path, file, { upsert: true });
    if (uploadError) { setBusy(false); setError(uploadError.message); return; }
    const { error: updateError } = await client.from("profiles").update({ avatar_path: path }).eq("id", user.id);
    setBusy(false);
    if (updateError) { setError(updateError.message); return; }
    const { data, error: signedError } = await client.storage.from("chat-files").createSignedUrl(path, 3600);
    if (signedError) { setError(signedError.message); return; }
    setProfile((current) => ({ ...current, avatar_path: path, avatar_url: data.signedUrl }));
    await reloadData();
  };

  const updateDisplayName = async (event) => {
    event.preventDefault();
    const displayName = displayNameDraft.trim();
    if (!displayName || displayName.length > 32) {
      setError("名前は1〜32文字で入力してください。");
      return;
    }
    setBusy(true);
    setError("");
    const { error: updateError } = await client.from("profiles").update({ display_name: displayName }).eq("id", user.id);
    setBusy(false);
    if (updateError) { setError(updateError.message); return; }
    setProfile((current) => ({ ...current, display_name: displayName }));
    setDialog("");
    await reloadData();
  };

  if (loading) return <div className="remote-state">接続しています…</div>;
  if (!user || !profile) return <div className="remote-state"><h1>チャットに接続できません</h1><p>{error || "Supabaseの設定を確認してください。"}</p></div>;

  return (
    <main className={`messenger remote-messenger ${selectedId ? "chat-open" : ""}`} data-theme={preferences.theme} data-wallpaper={preferences.wallpaper} data-font-size={preferences.fontSize}>
      <aside className="conversation-panel">
        <header className="conversation-header">
          <div className="my-profile">
            <div className="avatar my-avatar">{profile.avatar_url ? <img src={profile.avatar_url} alt="" /> : profile.display_name.slice(0, 1)}</div>
            <div><strong>メッセージ</strong><span>{profile.display_name}</span></div>
          </div>
          <div className="conversation-actions">
            <button className="round-button remote-web-button" onClick={() => { setViewerError(""); setDialog("web-viewer"); }} aria-label="Webページを表示" title="Webページを表示">▣</button>
            <button className="round-button settings-button" onClick={() => setDialog("settings")} aria-label="設定を開く" title="設定">⚙</button>
            <button className="round-button friend-button" onClick={() => { setError(""); setFriendResult(null); setDialog("friends"); }} aria-label="友だち管理" title="友だち">♙</button>
            <button className="round-button new-chat" onClick={() => { setGroupName(""); setGroupMemberIds([]); setDialog("group"); }} aria-label="グループを作成" title="グループを作成">＋</button>
          </div>
        </header>
        {error && <p className="remote-error" role="status">{error}</p>}
        <label className="chat-search">
          <span aria-hidden="true">⌕</span>
          <input value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="トークを検索" />
        </label>
        <div className="conversation-list">
          <h1>トーク</h1>
          {chats.filter((chat) => `${chat.name} ${chat.messages.at(-1)?.body ?? ""}`.toLowerCase().includes(searchQuery.toLowerCase())).map((chat) => {
            const lastMessage = chat.messages.at(-1);
            const other = chat.members.find((member) => member.id !== user.id);
            return (
              <button className={`conversation ${selectedId === chat.id ? "active" : ""}`} key={chat.id} onClick={() => setSelectedId(chat.id)}>
                <div className="avatar" style={{ background: chat.kind === "group" ? "#72a1cc" : "#71b797" }}>
                  {chat.kind === "group"
                    ? chat.avatar_url ? <img src={chat.avatar_url} alt="" /> : "👥"
                    : other?.avatar_url ? <img src={other.avatar_url} alt="" /> : other?.display_name.slice(0, 1) || "?"}
                </div>
                <div className="conversation-text">
                  <div className="conversation-top"><strong>{chat.name}{chat.kind === "group" && <span className="group-badge">GROUP</span>}</strong><time>{lastMessage ? new Date(lastMessage.created_at).toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" }) : ""}</time></div>
                  <div className="conversation-bottom"><span>{lastMessage?.withdrawn ? "メッセージの送信を取り消しました" : lastMessage?.sticker?.label || lastMessage?.body || (lastMessage?.attachments.length ? "ファイルを送信しました" : "トークを始めましょう")}</span></div>
                </div>
              </button>
            );
          })}
          {chats.length === 0 && <p className="no-conversations">友だちを追加してトークを始めましょう</p>}
        </div>
        <footer className="panel-footer"><span className="status-dot" />Supabaseで同期中</footer>
      </aside>

      <section className="chat-panel">
        {selectedChat ? (
          <>
            <header className="chat-header">
              <button className="round-button mobile-back" onClick={() => setSelectedId(null)} aria-label="トーク一覧に戻る">‹</button>
              <div className="avatar header-avatar" style={{ background: selectedChat.kind === "group" ? "#72a1cc" : "#71b797" }}>
                {selectedChat.kind === "group" ? selectedChat.avatar_url ? <img src={selectedChat.avatar_url} alt="" /> : "👥" : (() => {
                  const other = selectedChat.members.find((member) => member.id !== user.id);
                  return other?.avatar_url ? <img src={other.avatar_url} alt="" /> : other?.display_name.slice(0, 1) || "?";
                })()}
              </div>
              <div className="chat-contact">
                <strong>{selectedChat.name}</strong>
                <span>{selectedChat.kind === "group" ? `${selectedChat.members.length}人 · ${selectedChat.members.map((member) => member.display_name).join("、")}` : "友だち"}</span>
              </div>
              <button className={`round-button url-toggle-button ${linkify ? "enabled" : ""}`} onClick={() => {
                const next = !linkify;
                setLinkify(next);
                setPreferences((current) => ({ ...current, linkifyUrls: next }));
              }} aria-pressed={linkify} title={`URLリンク ${linkify ? "ON" : "OFF"}`}>↗</button>
              {selectedChat.kind === "group" && <button className="round-button remote-group-info-button" onClick={() => openGroupSettings(selectedChat)} aria-label="グループ情報とメンバー" title="グループ情報とメンバー">•••</button>}
            </header>
            <div className="message-area">
              <div className="date-divider"><span>メッセージ</span></div>
              {selectedChat.messages.map((message, index) => {
                const previous = selectedChat.messages[index - 1];
                const messageDate = new Date(message.created_at).toLocaleDateString("ja-JP");
                const previousDate = previous ? new Date(previous.created_at).toLocaleDateString("ja-JP") : "";
                const sender = selectedChat.members.find((member) => member.id === message.sender_id);
                return (
                  <React.Fragment key={message.id}>
                    {messageDate !== previousDate && <div className="date-label">{messageDate}</div>}
                    <div className={`message-line ${message.sender_id === user.id ? "mine" : ""}`}>
                      {message.sender_id !== user.id && <div className="avatar message-avatar" style={{ background: "#71b797" }}>{sender?.avatar_url ? <img src={sender.avatar_url} alt="" /> : sender?.display_name.slice(0, 1) || "?"}</div>}
                      <div className="message-content">
                        {selectedChat.kind === "group" && message.sender_id !== user.id && <span className="message-sender">{sender?.display_name ?? "メンバー"}</span>}
                        <div className="message-bottom">
                          {message.sender_id === user.id && <span className="read-status">{new Date(message.created_at).toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })}</span>}
                          <div className="bubble-wrap">
                            {message.replyMessage && (
                              <div className="reply-quote">
                                <span>{selectedChat.members.find((member) => member.id === message.replyMessage.sender_id)?.display_name ?? "メッセージ"}</span>
                                <p>{message.replyMessage.sticker?.label || message.replyMessage.body || "添付ファイル"}</p>
                              </div>
                            )}
                            {message.withdrawn ? <div className="bubble withdrawn-bubble">メッセージの送信を取り消しました</div> : (
                              <>
                                {message.attachments.length > 0 && (
                                  <div className="message-attachments">
                                    {message.attachments.map((file) => file.type.startsWith("image/") ? (
                                      <a className="image-attachment" href={file.url} target="_blank" rel="noopener noreferrer" key={file.path}><img src={file.url} alt={file.name} /></a>
                                    ) : file.type.startsWith("video/") ? (
                                      <div className="video-attachment" key={file.path}><video src={file.url} controls preload="metadata" /><span>{file.name}</span></div>
                                    ) : (
                                      <a className="file-attachment" href={file.url} download={file.name} key={file.path}><span><strong>{file.name}</strong><small>{fileSize(file.size)}</small></span></a>
                                    ))}
                                  </div>
                                )}
                                {message.sticker ? (
                                  <div className="bubble sticker-bubble">
                                    {message.sticker.image?.startsWith("data:image/") ? <img className="sticker-message-image" src={message.sticker.image} alt={message.sticker.label} /> : <span className="sticker-message-emoji">{message.sticker.emoji || message.body}</span>}
                                    <span className="sticker-message-label">{message.sticker.label}</span>
                                  </div>
                                ) : message.body && <div className="bubble">{messageText(message.body, message.linkify_urls)}</div>}
                              </>
                            )}
                            {!message.withdrawn && (
                              <div className="message-tools">
                                <button className="message-menu-button" aria-label="メッセージの操作" aria-expanded={openMenuId === message.id} onClick={() => {
                                  setOpenMenuId((current) => current === message.id ? null : message.id);
                                  setReactionPickerId(null);
                                }}>•••</button>
                                {openMenuId === message.id && (
                                  <div className="message-menu">
                                    <button onClick={() => { setReplyingTo(message); setOpenMenuId(null); composerRef.current?.focus(); }}>返信</button>
                                    <button onClick={() => { setReactionPickerId(message.id); setOpenMenuId(null); }}>リアクション</button>
                                    {message.sender_id === user.id && <button onClick={() => { setOpenMenuId(null); deleteMessage(message); }}>削除</button>}
                                    {message.sender_id === user.id && <button className="unsend-action" onClick={async () => {
                                      if (busy) return;
                                      setBusy(true);
                                      setError("");
                                      const { error: withdrawError } = await client.from("messages").update({ withdrawn: true, body: "", attachments: [], sticker: null, reply_to: null }).eq("id", message.id);
                                      if (withdrawError) {
                                        setBusy(false);
                                        setError(withdrawError.message);
                                        return;
                                      }
                                      const paths = message.attachments.map((file) => file.path);
                                      if (paths.length) {
                                        const { error: cleanupError } = await client.storage.from("chat-files").remove(paths);
                                        if (cleanupError) setError(`送信は取り消しましたが、添付ファイルの削除に失敗しました: ${cleanupError.message}`);
                                      }
                                      setBusy(false);
                                      setOpenMenuId(null);
                                      await reloadData();
                                    }}>送信を取り消す</button>}
                                  </div>
                                )}
                                {reactionPickerId === message.id && (
                                  <div className="reaction-picker">
                                    {QUICK_REACTIONS.map((emoji) => <button key={emoji} onClick={() => toggleReaction(message, emoji)} aria-label={`${emoji}でリアクション`} disabled={busy}>{emoji}</button>)}
                                  </div>
                                )}
                              </div>
                            )}
                            {message.reactions.length > 0 && (
                              <div className={`reaction-list ${message.sender_id === user.id ? "align-right" : ""}`}>
                                {message.reactions.map((reaction) => <button key={reaction.emoji} className={reaction.mine ? "reacted" : ""} onClick={() => toggleReaction(message, reaction.emoji)}>{reaction.emoji}<span>{reaction.count}</span></button>)}
                              </div>
                            )}
                          </div>
                          {message.sender_id !== user.id && <time className="message-time">{new Date(message.created_at).toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })}</time>}
                        </div>
                      </div>
                    </div>
                  </React.Fragment>
                );
              })}
              {selectedChat.messages.length === 0 && <p className="empty-chat">最初のメッセージを送ってみましょう</p>}
            </div>
            <form className="message-composer" onSubmit={submitMessage}>
              {replyingTo && (
                <div className="reply-preview">
                  <div><strong>返信先</strong><span>{replyingTo.sticker?.label || replyingTo.body || "添付ファイル"}</span></div>
                  <button type="button" onClick={() => setReplyingTo(null)} aria-label="返信をキャンセル">×</button>
                </div>
              )}
              {files.length > 0 && <div className="pending-attachments">{files.map((file, index) => <div className="pending-attachment" key={`${file.name}-${index}`}><span className="pending-attachment-name">{file.name}</span><button type="button" onClick={() => setFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))} aria-label={`${file.name}を削除`}>×</button></div>)}</div>}
              <div className="composer-tools">
                <button type="button" className="round-button emoji-button" aria-label="絵文字を選ぶ" onClick={() => setComposerPicker((current) => current === "emoji" ? null : "emoji")}>☺</button>
                <button type="button" className="round-button sticker-button" aria-label="スタンプを選ぶ" onClick={() => {
                  setStickerCategory("すべて");
                  setComposerPicker((current) => current === "sticker" ? null : "sticker");
                }}>▣</button>
                <input ref={fileInputRef} className="visually-hidden" type="file" multiple onChange={(event) => setFiles((current) => [...current, ...Array.from(event.target.files ?? [])])} aria-label="写真・動画・ファイルを添付" />
                <button type="button" className="round-button attachment-button" onClick={() => fileInputRef.current?.click()} aria-label="添付ファイルを選択">＋</button>
                <button type="button" className={`round-button url-toggle-button ${linkify ? "enabled" : ""}`} onClick={() => {
                  const next = !linkify;
                  setLinkify(next);
                  setPreferences((current) => ({ ...current, linkifyUrls: next }));
                }} aria-pressed={linkify} title={`URLリンク ${linkify ? "ON" : "OFF"}`}>↗</button>
                {composerPicker && (
                  <div className="composer-picker">
                    <div className="picker-heading"><div><strong>{composerPicker === "emoji" ? "絵文字" : "スタンプを選ぶ"}</strong>{composerPicker === "sticker" && <span>タップして送信</span>}</div><button type="button" onClick={() => setComposerPicker(null)} aria-label="閉じる">×</button></div>
                    {composerPicker === "sticker" && <nav className="sticker-categories">{["すべて", ...STICKER_CATEGORIES].map((category) => <button key={category} type="button" className={stickerCategory === category ? "active" : ""} onClick={() => setStickerCategory(category)}>{category}</button>)}</nav>}
                    <div className={`picker-grid ${composerPicker === "sticker" ? "sticker-grid" : ""}`}>
                      {composerPicker === "emoji" && EMOJI_OPTIONS.map((emoji) => <button type="button" key={emoji} onClick={() => { setDraft((current) => `${current}${emoji}`); setComposerPicker(null); composerRef.current?.focus(); }}>{emoji}</button>)}
                      {composerPicker === "sticker" && allStickers.filter((sticker) => stickerCategory === "すべて" || sticker.category === stickerCategory).map((sticker) => (
                        <button key={sticker.id ?? `${sticker.category}-${sticker.label}`} type="button" className="sticker-card" onClick={() => sendSticker(sticker)} disabled={busy}>
                          {sticker.image ? <img className="sticker-card-image" src={sticker.image} alt="" /> : <span className="sticker-emoji">{sticker.emoji}</span>}
                          <span className="sticker-name">{sticker.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <textarea ref={composerRef} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="メッセージを入力" />
              <button className="send-button" type="submit" disabled={busy || (!draft.trim() && files.length === 0)} aria-label="メッセージを送信">{busy ? "…" : "➤"}</button>
            </form>
          </>
        ) : (
          <div className="welcome-panel"><div className="welcome-mark">M</div><h2>トークを始めましょう</h2><p>左の一覧から会話を選択してください</p></div>
        )}
      </section>

      {dialog === "friends" && (
        <div className="settings-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setDialog("")}>
          <section className="settings-dialog friend-dialog" role="dialog" aria-modal="true" aria-labelledby="friends-title">
            <header className="settings-header"><div><span>FRIENDS</span><h2 id="friends-title">友だち</h2></div><button className="round-button" onClick={() => setDialog("")} aria-label="閉じる">×</button></header>
            <div className="friend-dialog-content">
              <div className="friend-share-id"><div><strong>あなたの友だちID</strong><span>友だちにこのIDを共有してください</span></div><code>{profile.handle}</code></div>
              <section className="remote-invite-methods">
                <div>
                  <h3>招待リンクを共有</h3>
                  <p>リンクから友だち申請画面を直接開けます。承認後にチャットできます。</p>
                  <input aria-label="友だち招待リンク" value={friendInviteUrl} readOnly onFocus={(event) => event.target.select()} />
                  <div className="remote-invite-actions">
                    <button type="button" onClick={copyInviteLink}>リンクをコピー</button>
                    <button type="button" onClick={shareInviteLink}>共有</button>
                  </div>
                  {inviteFeedback && <small role="status">{inviteFeedback}</small>}
                </div>
                <div className="remote-invite-qr">
                  {inviteQr ? <img src={inviteQr} alt="友だち追加用QRコード" /> : <span>QRを作成中…</span>}
                  {inviteQr && <a href={inviteQr} download={`${profile.handle}-friend-invite.png`}>QR画像を保存</a>}
                </div>
              </section>
              <form className="friend-add-form" onSubmit={searchFriend}>
                <h3>友だちIDで検索・申請</h3>
                <div className="friend-add-fields"><label className="settings-field"><span>友だちID</span><input value={friendId} onChange={(event) => setFriendId(event.target.value)} placeholder="CHAT-XXXXXXXX" /></label></div>
                <button className="add-sticker-button" type="submit" disabled={!friendId.trim() || busy}>検索</button>
                {friendResult && <div className="friend-row"><div className="friend-row-info"><strong>{friendResult.display_name}</strong><small>{friendResult.handle}</small></div><button className="friend-chat-button" type="button" onClick={sendFriendRequest} disabled={busy}>申請する</button></div>}
              </form>
              {requests.some((request) => request.addressee_id === user.id) && <div className="friend-list"><h3>届いた友だち申請</h3>
                {requests.filter((request) => request.addressee_id === user.id).map((request) => <div className="friend-row" key={request.id}><div className="friend-row-info"><strong>{request.requester?.display_name ?? "ユーザー"}</strong><small>{request.requester?.handle ?? ""}</small></div><button className="friend-chat-button" onClick={() => answerRequest(request.id, true)} disabled={busy}>承認</button><button className="friend-remove-button" onClick={() => answerRequest(request.id, false)} disabled={busy}>拒否</button></div>)}
              </div>}
              <div className="friend-list"><h3>登録済み · {acceptedFriends.length}</h3>
                {acceptedFriends.map((friend) => <div className="friend-row" key={friend.id}><div className="avatar">{friend.avatar_url ? <img src={friend.avatar_url} alt="" /> : friend.display_name.slice(0, 1)}</div><div className="friend-row-info"><strong>{friend.display_name}</strong><small>{friend.handle}</small></div><button className="friend-chat-button" onClick={() => openDirectMessage(friend)} disabled={busy}>トーク</button></div>)}
                {acceptedFriends.length === 0 && <p className="no-friends">友だちはまだいません</p>}
              </div>
            </div>
          </section>
        </div>
      )}
      {dialog === "web-viewer" && (
        <div className="remote-viewer-backdrop">
          <section className="remote-viewer" role="dialog" aria-modal="true" aria-labelledby="remote-viewer-title">
            <header className="remote-viewer-header">
              <h2 id="remote-viewer-title">Webページを表示</h2>
              <button type="button" onClick={() => setDialog("")} aria-label="閉じる">×</button>
            </header>
            <form className="remote-viewer-controls" onSubmit={(event) => {
              event.preventDefault();
              loadViewerUrl(viewerInput);
            }}>
              <input
                type="text"
                inputMode="url"
                value={viewerInput}
                onChange={(event) => { setViewerInput(event.target.value); setViewerError(""); }}
                onPaste={(event) => {
                  const pasted = event.clipboardData.getData("text").trim();
                  if (pasted) {
                    event.preventDefault();
                    loadViewerUrl(pasted);
                  }
                }}
                placeholder="https://example.com を入力または貼り付け"
                aria-label="表示するURL"
              />
              <button type="submit">表示</button>
            </form>
            {viewerError && <p className="remote-viewer-error" role="alert">{viewerError}</p>}
            {viewerUrl ? (
              <>
                <div className="remote-viewer-frame-wrap">
                  <iframe
                    key={viewerUrl}
                    className="remote-viewer-frame"
                    src={viewerUrl}
                    title="入力したWebページ"
                    allow="fullscreen"
                    sandbox="allow-forms allow-scripts allow-popups"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <footer className="remote-viewer-footer">
                  <span>表示できない場合は、サイト側がiframe表示を禁止していることがあります。</span>
                  <a href={viewerUrl} target="_blank" rel="noopener noreferrer">別タブで開く</a>
                </footer>
              </>
            ) : (
              <div className="remote-viewer-placeholder">URLを入力すると、この画面内にページを表示します。</div>
            )}
          </section>
        </div>
      )}
      {dialog === "group" && (
        <div className="settings-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setDialog("")}>
          <section className="settings-dialog" role="dialog" aria-modal="true">
            <header className="settings-header"><div><span>NEW CHAT</span><h2>グループを作成</h2></div><button className="round-button" onClick={() => setDialog("")} aria-label="閉じる">×</button></header>
            <form className="group-create-form" onSubmit={(event) => { event.preventDefault(); createConversation("group", groupMemberIds, groupName); }}>
              <label className="settings-field"><span>グループ名</span><input value={groupName} onChange={(event) => setGroupName(event.target.value)} placeholder="グループ名" required /></label>
              <fieldset className="group-member-fieldset"><legend>メンバーを選択（2人以上）</legend>
                {acceptedFriends.map((friend) => <label className="group-member-option" key={friend.id}><input type="checkbox" checked={groupMemberIds.includes(friend.id)} onChange={(event) => setGroupMemberIds((ids) => event.target.checked ? [...ids, friend.id] : ids.filter((id) => id !== friend.id))} /><span className="avatar">{friend.avatar_url ? <img src={friend.avatar_url} alt="" /> : friend.display_name.slice(0, 1)}</span>{friend.display_name}</label>)}
              </fieldset>
              <footer className="group-create-footer"><span>あなたを含む{groupMemberIds.length + 1}人</span><button className="add-sticker-button" type="submit" disabled={busy || groupMemberIds.length < 2}>作成</button></footer>
            </form>
          </section>
        </div>
      )}
      {dialog === "group-settings" && selectedChat?.kind === "group" && (
        <div className="settings-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setDialog("")}>
          <section className="settings-dialog remote-group-dialog" role="dialog" aria-modal="true" aria-labelledby="group-settings-title">
            <header className="settings-header">
              <div><span>GROUP CHAT</span><h2 id="group-settings-title">グループ情報</h2></div>
              <button className="round-button" onClick={() => setDialog("")} aria-label="閉じる">×</button>
            </header>
            <div className="remote-group-settings-content">
              <form className="remote-group-edit-form" onSubmit={saveGroupDetails}>
                <div className="remote-group-avatar-editor">
                  <div className="avatar">{groupAvatarPreview
                    ? <img src={groupAvatarPreview} alt="変更後のグループ画像" />
                    : selectedChat.avatar_url ? <img src={selectedChat.avatar_url} alt="グループ画像" /> : "👥"}</div>
                  {selectedChat.created_by === user.id ? (
                    <div>
                      <input ref={groupAvatarInputRef} className="visually-hidden" type="file" accept="image/*" onChange={chooseGroupAvatar} />
                      <button type="button" onClick={() => groupAvatarInputRef.current?.click()}>画像を変更</button>
                      {(selectedChat.avatar_url || groupAvatarPreview) && <button type="button" onClick={() => {
                        setGroupAvatarFile(null);
                        setGroupAvatarPreview("");
                        setGroupAvatarRemoved(true);
                        if (groupAvatarInputRef.current) groupAvatarInputRef.current.value = "";
                      }}>画像を削除</button>}
                      <small>2 MB以下の画像</small>
                    </div>
                  ) : <small>グループ画像</small>}
                </div>
                <label className="settings-field"><span>グループ名</span><input value={groupName} maxLength={60} onChange={(event) => setGroupName(event.target.value)} disabled={selectedChat.created_by !== user.id} required /></label>
                {selectedChat.created_by === user.id && <button className="add-sticker-button" type="submit" disabled={busy || !groupName.trim()}>グループ情報を保存</button>}
              </form>

              <section className="remote-group-members">
                <h3>メンバー · {selectedChat.members.length}人</h3>
                {selectedChat.members.map((member) => <div className="friend-row" key={member.id}>
                  <div className="avatar">{member.avatar_url ? <img src={member.avatar_url} alt="" /> : member.display_name.slice(0, 1)}</div>
                  <div className="friend-row-info"><strong>{member.display_name}{member.id === selectedChat.created_by ? " · オーナー" : ""}</strong><small>{member.handle}</small></div>
                </div>)}
              </section>

              {selectedChat.created_by === user.id && (
                <form className="remote-group-add-form" onSubmit={addGroupMembers}>
                  <h3>友だちを追加</h3>
                  {acceptedFriends.filter((friend) => !selectedChat.members.some((member) => member.id === friend.id)).map((friend) => (
                    <label className="group-member-option" key={friend.id}>
                      <input type="checkbox" checked={groupMemberIds.includes(friend.id)} onChange={(event) => setGroupMemberIds((ids) => event.target.checked ? [...ids, friend.id] : ids.filter((id) => id !== friend.id))} />
                      <span className="avatar">{friend.avatar_url ? <img src={friend.avatar_url} alt="" /> : friend.display_name.slice(0, 1)}</span>
                      {friend.display_name}
                    </label>
                  ))}
                  {acceptedFriends.every((friend) => selectedChat.members.some((member) => member.id === friend.id)) && <p>追加できる友だちはいません。先に友だち登録してください。</p>}
                  <button className="add-sticker-button" type="submit" disabled={busy || groupMemberIds.length === 0}>選択した友だちを追加</button>
                </form>
              )}
              <button type="button" className="remote-leave-group" onClick={leaveGroup} disabled={busy}>グループを退出</button>
            </div>
          </section>
        </div>
      )}
      {dialog === "profile" && (
        <div className="settings-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setDialog("")}>
          <form className="remote-modal" onSubmit={updateDisplayName}>
            <h2>表示名を変更</h2><input maxLength={32} value={displayNameDraft} onChange={(event) => setDisplayNameDraft(event.target.value)} placeholder="表示名" required />
            <p>友だちやグループに表示される名前です。</p><div><button type="button" onClick={() => setDialog("")}>キャンセル</button><button type="submit" disabled={busy}>保存</button></div>
          </form>
        </div>
      )}
      {dialog === "settings" && (
        <div className="settings-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setDialog("")}>
          <section className="settings-dialog remote-demo-settings" role="dialog" aria-modal="true" aria-labelledby="remote-settings-title">
            <header className="settings-header"><div><span>PERSONALIZE</span><h2 id="remote-settings-title">ユーザー設定</h2></div><button className="round-button" onClick={() => setDialog("")} aria-label="設定を閉じる">×</button></header>
            <div className="settings-content">
              <section className="settings-section"><h3>プロフィール</h3><div className="self-user-id"><span>友だちID</span><code>{profile.handle}</code></div>
                <div className="profile-image-settings"><div className="avatar my-avatar profile-preview">{profile.avatar_url ? <img src={profile.avatar_url} alt="" /> : profile.display_name.slice(0, 1)}</div><div className="profile-image-controls"><span>プロフィール画像 · 1 MB以下</span><div><label className="remote-image-picker">画像を選択<input type="file" accept="image/*" onChange={updateProfileImage} /></label></div></div></div>
                <label className="settings-field"><span>表示名</span><div className="remote-name-setting"><strong>{profile.display_name}</strong><button type="button" onClick={() => { setDisplayNameDraft(profile.display_name); setDialog("profile"); }}>変更</button></div></label>
              </section>
              <section className="settings-section"><h3>見た目</h3><div className="settings-fields">
                <label className="settings-field"><span>アクセントカラー</span><select value={preferences.theme} onChange={(event) => setPreferences((current) => ({ ...current, theme: event.target.value }))}><option value="mint">ミント</option><option value="lavender">ラベンダー</option><option value="blue">ブルー</option></select></label>
                <label className="settings-field"><span>トーク背景</span><select value={preferences.wallpaper} onChange={(event) => setPreferences((current) => ({ ...current, wallpaper: event.target.value }))}><option value="mist">ミスト</option><option value="sky">スカイ</option><option value="peach">ピーチ</option></select></label>
                <label className="settings-field"><span>文字サイズ</span><select value={preferences.fontSize} onChange={(event) => setPreferences((current) => ({ ...current, fontSize: event.target.value }))}><option value="small">小</option><option value="normal">標準</option><option value="large">大</option></select></label>
                <label className="settings-field"><span>URLリンク</span><select value={preferences.linkifyUrls ? "on" : "off"} onChange={(event) => { const enabled = event.target.value === "on"; setPreferences((current) => ({ ...current, linkifyUrls: enabled })); setLinkify(enabled); }}><option value="on">リンクとして開く</option><option value="off">テキストのまま</option></select></label>
              </div></section>
              <section className="settings-section"><div className="settings-section-heading"><div><h3>マイスタンプ</h3><span>スタンプ画像は512 KB以下です。この端末に保存されます。</span></div><b>{preferences.customStickers.length}</b></div>
                <form className="remote-sticker-form" onSubmit={addCustomSticker}><label className="settings-field"><span>絵文字（任意）</span><input value={stickerDraft.emoji} maxLength={12} onChange={(event) => setStickerDraft((current) => ({ ...current, emoji: event.target.value }))} placeholder="🐼" /></label><label className="settings-field"><span>スタンプ名</span><input value={stickerDraft.label} maxLength={20} onChange={(event) => setStickerDraft((current) => ({ ...current, label: event.target.value }))} placeholder="スタンプ名" /></label><label className="settings-field"><span>カテゴリ</span><select value={stickerDraft.category} onChange={(event) => setStickerDraft((current) => ({ ...current, category: event.target.value }))}>{STICKER_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}</select></label><div className="sticker-image-upload">{stickerDraft.image ? <img src={stickerDraft.image} alt="スタンプ画像プレビュー" /> : <span className="sticker-image-placeholder">▧</span>}<div className="sticker-image-controls"><strong>画像スタンプ</strong><div><input ref={stickerImageInputRef} className="visually-hidden" type="file" accept="image/*" onChange={chooseStickerImage} /><button type="button" onClick={() => stickerImageInputRef.current?.click()}>画像を選択</button>{stickerDraft.image && <button type="button" onClick={() => setStickerDraft((current) => ({ ...current, image: "" }))}>画像を外す</button>}</div></div></div><button className="add-sticker-button" type="submit" disabled={!stickerDraft.label.trim() || (!stickerDraft.emoji.trim() && !stickerDraft.image)}>スタンプを追加</button></form>
                <div className="custom-sticker-list">{preferences.customStickers.map((sticker) => <div className="custom-sticker-item" key={sticker.id}>{sticker.image ? <img className="custom-sticker-emoji-image" src={sticker.image} alt="" /> : <span className="custom-sticker-emoji">{sticker.emoji}</span>}<span className="custom-sticker-info"><strong>{sticker.label}</strong><small>{sticker.category}</small></span><button type="button" onClick={() => setPreferences((current) => ({ ...current, customStickers: current.customStickers.filter((item) => item.id !== sticker.id) }))}>削除</button></div>)}</div>
              </section>
            </div>
            <footer className="settings-footer"><span>見た目とマイスタンプはこの端末に保存されます</span><button onClick={() => setDialog("")}>閉じる</button></footer>
          </section>
        </div>
      )}
    </main>
  );
}

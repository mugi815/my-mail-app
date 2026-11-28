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
  const [displayNameDraft, setDisplayNameDraft] = useState("");
  const [groupName, setGroupName] = useState("");
  const [groupMemberIds, setGroupMemberIds] = useState([]);
  const [dialog, setDialog] = useState("");
  const [preferences, setPreferences] = useState(loadRemotePreferences);
  const [replyingTo, setReplyingTo] = useState(null);
  const [reactionPickerId, setReactionPickerId] = useState(null);
  const [stickerPickerOpen, setStickerPickerOpen] = useState(false);
  const [stickerCategory, setStickerCategory] = useState("すべて");
  const [stickerDraft, setStickerDraft] = useState({ emoji: "", label: "", category: STICKER_CATEGORIES[0], image: "" });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [linkify, setLinkify] = useState(preferences.linkifyUrls);
  const [error, setError] = useState("");
  const fileInputRef = useRef(null);
  const avatarInputRef = useRef(null);
  const stickerImageInputRef = useRef(null);
  const composerRef = useRef(null);
  const allStickers = useMemo(() => [...DEFAULT_STICKERS, ...preferences.customStickers], [preferences.customStickers]);

  const selectedChat = chats.find((chat) => chat.id === selectedId);
  const acceptedFriends = useMemo(() => friends, [friends]);

  useEffect(() => {
    try {
      window.localStorage.setItem("my-chat-remote-preferences", JSON.stringify(preferences));
    } catch (cause) {
      setError(`設定をこの端末に保存できませんでした: ${cause.message}`);
    }
  }, [preferences]);

  useEffect(() => {
    setReplyingTo(null);
    setReactionPickerId(null);
    setStickerPickerOpen(false);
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
      .select("conversation_id, conversations(id, name, kind, created_at)")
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
    const enrichedChats = memberships.map((row) => {
      const details = row.conversations;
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
    setStickerPickerOpen(false);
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
    <main className={`remote-app ${selectedId ? "has-selection" : ""}`} data-theme={preferences.theme} data-wallpaper={preferences.wallpaper} data-font-size={preferences.fontSize}>
      <aside className="remote-sidebar">
        <header className="remote-profile">
          <div className="remote-avatar">{profile.avatar_url ? <img src={profile.avatar_url} alt="" /> : profile.display_name.slice(0, 1)}</div>
          <div><strong>{profile.display_name}</strong><small>{profile.handle}</small></div>
          <button type="button" className="remote-avatar-change" onClick={() => {
            setDisplayNameDraft(profile.display_name);
            setDialog("profile");
          }}>名前</button>
          <button type="button" className="remote-avatar-change" onClick={() => setDialog("settings")}>設定</button>
          <label className="remote-avatar-change" title="プロフィール画像を変更">
            <input ref={avatarInputRef} type="file" accept="image/*" onChange={updateProfileImage} />
            画像
          </label>
        </header>
        {error && <p className="remote-error" role="status">{error}</p>}

        <form className="remote-friend-form" onSubmit={searchFriend}>
          <h2>友だちIDで検索</h2>
          <input value={friendId} onChange={(event) => setFriendId(event.target.value)} placeholder="CHAT-XXXXXXXX" />
          <button disabled={!friendId.trim() || busy}>検索・申請</button>
          {friendResult && (
            <div className="remote-friend-result">
              <span>{friendResult.display_name} · {friendResult.handle}</span>
              <button type="button" onClick={sendFriendRequest} disabled={busy}>申請を送る</button>
            </div>
          )}
        </form>

        {requests.some((request) => request.addressee_id === user.id && request.status === "pending") && (
          <section className="remote-requests">
            <h2>友だち申請</h2>
            {requests.filter((request) => request.addressee_id === user.id && request.status === "pending").map((request) => (
              <div className="remote-request" key={request.id}>
                <span>{request.requester?.display_name ?? "ユーザー"}（{request.requester?.handle ?? "ID取得不可"}）</span>
                <button onClick={() => answerRequest(request.id, true)} disabled={busy}>承認</button>
                <button onClick={() => answerRequest(request.id, false)} disabled={busy}>拒否</button>
              </div>
            ))}
          </section>
        )}

        <section className="remote-friends">
          <div className="remote-section-title"><h2>友だち · {acceptedFriends.length}</h2><button onClick={() => setDialog("group")}>グループ作成</button></div>
          {acceptedFriends.map((friend) => (
            <button className="remote-friend" key={friend.id} onClick={() => openDirectMessage(friend)} disabled={busy}>
              <span className="remote-avatar small">{friend.avatar_url ? <img src={friend.avatar_url} alt="" /> : friend.display_name.slice(0, 1)}</span>
              <span><strong>{friend.display_name}</strong><small>{friend.handle}</small></span>
            </button>
          ))}
        </section>

        <section className="remote-conversations">
          <h2>トーク</h2>
          {chats.map((chat) => (
            <button className={`remote-conversation ${selectedId === chat.id ? "active" : ""}`} key={chat.id} onClick={() => setSelectedId(chat.id)}>
              <strong>{chat.name}</strong>
              <span>{chat.messages.at(-1)?.body || (chat.kind === "group" ? "グループチャット" : "トークを始めましょう")}</span>
            </button>
          ))}
        </section>
      </aside>

      <section className="remote-chat">
        {selectedChat ? (
          <>
            <header className="remote-chat-header">
              <button className="remote-back" onClick={() => setSelectedId(null)} aria-label="トーク一覧に戻る">‹</button>
              <div><h1>{selectedChat.name}</h1><span>{selectedChat.kind === "group" ? `${selectedChat.members.length}人のグループ` : "友だち"}</span></div>
              <button onClick={() => {
                const next = !linkify;
                setLinkify(next);
                setPreferences((current) => ({ ...current, linkifyUrls: next }));
              }} aria-pressed={linkify}>URLリンク {linkify ? "ON" : "OFF"}</button>
            </header>
            <div className="remote-messages">
              {selectedChat.messages.map((message) => {
                const sender = selectedChat.members.find((member) => member.id === message.sender_id);
                return (
                  <article className={`remote-message ${message.sender_id === user.id ? "mine" : ""}`} key={message.id}>
                    {selectedChat.kind === "group" && message.sender_id !== user.id && <small>{sender?.display_name ?? "メンバー"}</small>}
                    {message.withdrawn ? <p className="remote-withdrawn">メッセージの送信を取り消しました</p> : (
                      <>
                        {message.replyMessage && (
                          <div className="remote-reply-quote">
                            <strong>{selectedChat.members.find((member) => member.id === message.replyMessage.sender_id)?.display_name ?? "メッセージ"}</strong>
                            <span>{message.replyMessage.sticker?.label || message.replyMessage.body || "添付ファイル"}</span>
                          </div>
                        )}
                        {message.sticker ? (
                          <div className="remote-sticker">
                            {message.sticker.image?.startsWith("data:image/")
                              ? <img src={message.sticker.image} alt={message.sticker.label} />
                              : <span>{message.sticker.emoji || message.body}</span>}
                            <small>{message.sticker.label}</small>
                          </div>
                        ) : message.body && <p>{messageText(message.body, message.linkify_urls)}</p>}
                        {message.attachments.map((file) => file.type.startsWith("image/") ? (
                          <a href={file.url} target="_blank" rel="noopener noreferrer" key={file.path}><img className="remote-image" src={file.url} alt={file.name} /></a>
                        ) : file.type.startsWith("video/") ? (
                          <video key={file.path} className="remote-video" src={file.url} controls />
                        ) : (
                          <a className="remote-file" key={file.path} href={file.url} download={file.name}>{file.name} · {fileSize(file.size)}</a>
                        ))}
                      </>
                    )}
                    <time>{new Date(message.created_at).toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })}</time>
                    {!message.withdrawn && (
                      <div className="remote-message-actions">
                        <button type="button" onClick={() => {
                          setReplyingTo(message);
                          setReactionPickerId(null);
                          composerRef.current?.focus();
                        }}>返信</button>
                        <button type="button" onClick={() => setReactionPickerId((current) => current === message.id ? null : message.id)}>リアクション</button>
                        {message.sender_id === user.id && <button type="button" onClick={() => deleteMessage(message)} disabled={busy}>削除</button>}
                        {message.sender_id === user.id && <button type="button" className="remote-unsend" onClick={async () => {
                          if (busy) return;
                          setBusy(true);
                          setError("");
                          const { error: withdrawError } = await client.from("messages").update({
                            withdrawn: true,
                            body: "",
                            attachments: [],
                            sticker: null,
                            reply_to: null,
                          }).eq("id", message.id);
                          if (withdrawError) {
                            setBusy(false);
                            setError(withdrawError.message);
                            return;
                          }
                          const attachmentPaths = message.attachments.map((file) => file.path);
                          if (attachmentPaths.length) {
                            const { error: cleanupError } = await client.storage.from("chat-files").remove(attachmentPaths);
                            if (cleanupError) setError(`送信は取り消しましたが、添付ファイルの削除に失敗しました: ${cleanupError.message}`);
                          }
                          setBusy(false);
                          await reloadData();
                        }}>送信取消</button>}
                      </div>
                    )}
                    {reactionPickerId === message.id && (
                      <div className="remote-reaction-picker">
                        {QUICK_REACTIONS.map((emoji) => <button key={emoji} type="button" onClick={() => toggleReaction(message, emoji)} disabled={busy}>{emoji}</button>)}
                      </div>
                    )}
                    {message.reactions.length > 0 && (
                      <div className="remote-reaction-list">
                        {message.reactions.map((reaction) => (
                          <button key={reaction.emoji} type="button" className={reaction.mine ? "reacted" : ""} onClick={() => toggleReaction(message, reaction.emoji)} disabled={busy}>
                            {reaction.emoji}<span>{reaction.count}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
            <form className="remote-composer" onSubmit={submitMessage}>
              {replyingTo && (
                <div className="remote-reply-preview">
                  <div><strong>返信先</strong><span>{replyingTo.sticker?.label || replyingTo.body || "添付ファイル"}</span></div>
                  <button type="button" onClick={() => setReplyingTo(null)} aria-label="返信をキャンセル">×</button>
                </div>
              )}
              <input ref={fileInputRef} type="file" multiple onChange={(event) => setFiles(Array.from(event.target.files ?? []))} />
              {files.length > 0 && <span>{files.map((file) => file.name).join("、")}</span>}
              <button type="button" className="remote-sticker-toggle" onClick={() => {
                setStickerCategory("すべて");
                setStickerPickerOpen((open) => !open);
              }}>スタンプ</button>
              {stickerPickerOpen && (
                <div className="remote-sticker-picker">
                  <div className="remote-sticker-categories">
                    {["すべて", ...STICKER_CATEGORIES].map((category) => <button type="button" key={category} className={stickerCategory === category ? "active" : ""} onClick={() => setStickerCategory(category)}>{category}</button>)}
                  </div>
                  <div className="remote-sticker-grid">
                    {allStickers.filter((sticker) => stickerCategory === "すべて" || sticker.category === stickerCategory).map((sticker) => (
                      <button type="button" key={sticker.id ?? `${sticker.category}-${sticker.label}`} onClick={() => sendSticker(sticker)} disabled={busy}>
                        {sticker.image ? <img src={sticker.image} alt="" /> : <span>{sticker.emoji}</span>}
                        <small>{sticker.label}</small>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <textarea ref={composerRef} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="メッセージを入力" />
              <button type="submit" disabled={busy || (!draft.trim() && files.length === 0)}>{busy ? "送信中…" : "送信"}</button>
            </form>
          </>
        ) : (
          <div className="remote-empty"><h1>友だちとチャットを始めましょう</h1><p>左側で友だちを検索して申請できます。</p></div>
        )}
      </section>

      {dialog === "group" && (
        <div className="remote-modal-backdrop">
          <form className="remote-modal" onSubmit={(event) => {
            event.preventDefault();
            createConversation("group", groupMemberIds, groupName);
          }}>
            <h2>グループを作成</h2>
            <input value={groupName} onChange={(event) => setGroupName(event.target.value)} placeholder="グループ名" required />
            <div className="remote-member-list">
              {acceptedFriends.map((friend) => (
                <label key={friend.id}>
                  <input type="checkbox" checked={groupMemberIds.includes(friend.id)} onChange={(event) => setGroupMemberIds((ids) => event.target.checked ? [...ids, friend.id] : ids.filter((id) => id !== friend.id))} />
                  {friend.display_name}
                </label>
              ))}
            </div>
            <p>2人以上の友だちを選択してください。</p>
            <div><button type="button" onClick={() => setDialog("")}>キャンセル</button><button type="submit" disabled={busy || groupMemberIds.length < 2}>作成</button></div>
          </form>
        </div>
      )}
      {dialog === "profile" && (
        <div className="remote-modal-backdrop">
          <form className="remote-modal" onSubmit={updateDisplayName}>
            <h2>表示名を変更</h2>
            <input maxLength={32} value={displayNameDraft} onChange={(event) => setDisplayNameDraft(event.target.value)} placeholder="表示名" required />
            <p>友だちやグループに表示される名前です。</p>
            <div><button type="button" onClick={() => setDialog("")}>キャンセル</button><button type="submit" disabled={busy}>保存</button></div>
          </form>
        </div>
      )}
      {dialog === "settings" && (
        <div className="remote-modal-backdrop">
          <section className="remote-modal remote-settings-modal" role="dialog" aria-modal="true" aria-labelledby="remote-settings-title">
            <h2 id="remote-settings-title">トーク設定</h2>
            <div className="remote-settings-grid">
              <label>アクセントカラー
                <select value={preferences.theme} onChange={(event) => setPreferences((current) => ({ ...current, theme: event.target.value }))}>
                  <option value="mint">ミント</option><option value="lavender">ラベンダー</option><option value="blue">ブルー</option>
                </select>
              </label>
              <label>トーク背景
                <select value={preferences.wallpaper} onChange={(event) => setPreferences((current) => ({ ...current, wallpaper: event.target.value }))}>
                  <option value="mist">ミスト</option><option value="sky">スカイ</option><option value="peach">ピーチ</option>
                </select>
              </label>
              <label>文字サイズ
                <select value={preferences.fontSize} onChange={(event) => setPreferences((current) => ({ ...current, fontSize: event.target.value }))}>
                  <option value="small">小</option><option value="normal">標準</option><option value="large">大</option>
                </select>
              </label>
              <label>送信URLをリンク化
                <select value={preferences.linkifyUrls ? "on" : "off"} onChange={(event) => {
                  const enabled = event.target.value === "on";
                  setPreferences((current) => ({ ...current, linkifyUrls: enabled }));
                  setLinkify(enabled);
                }}>
                  <option value="on">オン</option><option value="off">オフ</option>
                </select>
              </label>
            </div>
            <h3>マイスタンプ</h3>
            <form className="remote-sticker-form" onSubmit={addCustomSticker}>
              <input value={stickerDraft.emoji} maxLength={12} onChange={(event) => setStickerDraft((current) => ({ ...current, emoji: event.target.value }))} placeholder="絵文字（例: 🐼）" />
              <input value={stickerDraft.label} maxLength={20} onChange={(event) => setStickerDraft((current) => ({ ...current, label: event.target.value }))} placeholder="スタンプ名" required />
              <select value={stickerDraft.category} onChange={(event) => setStickerDraft((current) => ({ ...current, category: event.target.value }))}>
                {STICKER_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
              <div className="remote-sticker-image-control">
                {stickerDraft.image && <img src={stickerDraft.image} alt="スタンププレビュー" />}
                <input ref={stickerImageInputRef} type="file" accept="image/*" onChange={chooseStickerImage} />
                <small>画像は512 KB以下。追加したスタンプはこの端末に保存されます。</small>
              </div>
              <button type="submit" disabled={!stickerDraft.label.trim() || (!stickerDraft.emoji.trim() && !stickerDraft.image)}>スタンプを追加</button>
            </form>
            <div className="remote-custom-stickers">
              {preferences.customStickers.map((sticker) => (
                <div key={sticker.id}>
                  {sticker.image ? <img src={sticker.image} alt="" /> : <span>{sticker.emoji}</span>}
                  <strong>{sticker.label}</strong>
                  <button type="button" onClick={() => setPreferences((current) => ({
                    ...current,
                    customStickers: current.customStickers.filter((item) => item.id !== sticker.id),
                  }))}>削除</button>
                </div>
              ))}
            </div>
            <div><button type="button" onClick={() => setDialog("")}>閉じる</button></div>
          </section>
        </div>
      )}
    </main>
  );
}

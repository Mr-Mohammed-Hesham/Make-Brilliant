import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  Camera,
  Check,
  Clock,
  FlaskConical,
  Heart,
  ImagePlus,
  Loader2,
  Lock,
  MessageCircle,
  MessageSquare,
  Newspaper,
  Search,
  Send,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import {
  BoardTheme,
  DmMessage,
  DmThread,
  FriendshipRecord,
  GlobalChatMessage,
  isAdminEmail,
  Language,
  MemberProfile,
  PublicLeaderboardEntry,
  SocialComment,
  SocialPost,
  SocialPostCategory,
} from '../types/chess';
import {
  acceptFriendRequest,
  addPostComment,
  compressPostImage,
  createSocialPost,
  deleteGlobalChatMessage,
  deletePostComment,
  deleteSocialPost,
  ensureDmThread,
  fetchMemberDirectory,
  fetchMyLikedPostIds,
  getDmThreadId,
  removeFriendship,
  searchMembersByName,
  sendDmMessage,
  sendFriendRequest,
  sendGlobalChatMessage,
  subscribeDmMessages,
  subscribeDmThreads,
  subscribeFriendships,
  subscribeGlobalChat,
  subscribePostComments,
  subscribeSocialPosts,
  togglePostLike,
} from '../services/communityService';
import { validateStrictFen } from '../utils/fenUtils';
import { ChessBoard } from './ChessBoard';
import { MemberAvatar } from './MemberAvatar';

interface ChessSocialHubProps {
  profile: MemberProfile;
  userEmail?: string | null;
  lang: Language;
  boardTheme: BoardTheme;
  hasActiveOnlineMatch: boolean;
  targetDmMember?: { uid: string; displayName: string; avatarUrl?: string } | null;
  onClearTargetDm: () => void;
  onOpenInEngineLab: (fen: string) => void;
  onChallengeMember: (member: {
    uid: string;
    displayName: string;
    avatarUrl?: string;
    rating?: number;
  }) => void;
}

type SocialSubTab = 'feed' | 'friends' | 'global' | 'dm';

const CATEGORY_META: Record<
  SocialPostCategory,
  { ar: string; en: string; badgeClass: string }
> = {
  brilliancy: {
    ar: 'نقلة عبقرية !!',
    en: 'Brilliancy !!',
    badgeClass: 'bg-[#1BA6B8]/15 text-[#0E7490] dark:text-[#22D3EE] border-[#1BA6B8]/35',
  },
  achievement: {
    ar: 'إنجاز وتصنيف',
    en: 'Milestone',
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35',
  },
  analysis: {
    ar: 'تحليل موقف',
    en: 'Position Lab',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
  },
  discussion: {
    ar: 'نقاش شطرنجي',
    en: 'Discussion',
    badgeClass: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30',
  },
};

function normalizeFenCandidate(raw: string): string | null {
  return validateStrictFen(raw);
}

function formatRelativeTime(ts: number, lang: Language): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return lang === 'ar' ? 'الآن' : 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return lang === 'ar' ? `منذ ${mins} د` : `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return lang === 'ar' ? `منذ ${hrs} س` : `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return lang === 'ar' ? `منذ ${days} ي` : `${days}d ago`;
}

// ---------- Post Comments Subcomponent ----------
const PostCommentsPanel: React.FC<{
  postId: string;
  profile: MemberProfile;
  isAdmin: boolean;
  lang: Language;
}> = ({ postId, profile, isAdmin, lang }) => {
  const [comments, setComments] = useState<SocialComment[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const unsub = subscribePostComments(postId, setComments);
    return () => unsub();
  }, [postId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || sending) return;
    setSending(true);
    try {
      await addPostComment(postId, profile, draft);
      setDraft('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
      <div className="space-y-2 max-h-52 overflow-y-auto">
        {comments.length === 0 ? (
          <p className="text-[11px] text-slate-400">
            {lang === 'ar' ? 'لا توجد تعليقات بعد. كن أول من يعلق!' : 'No comments yet. Be the first!'}
          </p>
        ) : (
          comments.map((c) => (
            <div
              key={c.id}
              className="flex items-start justify-between gap-2 p-2 rounded-xl bg-slate-50 dark:bg-[#0B0F17]"
            >
              <div className="flex items-start gap-2 min-w-0">
                <MemberAvatar name={c.authorName} avatarUrl={c.authorAvatar} size="xs" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <span className="font-bold text-slate-900 dark:text-white">{c.authorName}</span>
                    <span className="font-mono-tabular text-slate-400">{c.authorRating}</span>
                    <span className="text-slate-400">· {formatRelativeTime(c.timestamp, lang)}</span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-200 break-words mt-0.5">{c.text}</p>
                </div>
              </div>
              {(c.authorUid === profile.uid || isAdmin) && (
                <button
                  type="button"
                  onClick={() => void deletePostComment(postId, c.id)}
                  className="text-slate-400 hover:text-rose-500 cursor-pointer shrink-0 p-1"
                  aria-label="Delete comment"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={400}
          placeholder={lang === 'ar' ? 'أضف تعليقاً احترافياً...' : 'Write a comment...'}
          className="flex-1 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs focus:outline-none focus:border-[#1BA6B8]"
        />
        <button
          type="submit"
          disabled={!draft.trim() || sending}
          className="px-3 py-1.5 rounded-xl bg-[#1BA6B8] text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
};

// ---------- Main ChessSocialHub Component ----------
export const ChessSocialHub: React.FC<ChessSocialHubProps> = ({
  profile,
  userEmail,
  lang,
  boardTheme,
  hasActiveOnlineMatch,
  targetDmMember,
  onClearTargetDm,
  onOpenInEngineLab,
  onChallengeMember,
}) => {
  const userIsAdmin = isAdminEmail(userEmail);
  const [subTab, setSubTab] = useState<SocialSubTab>(targetDmMember ? 'dm' : 'feed');

  // Directory & Friends
  const [directory, setDirectory] = useState<PublicLeaderboardEntry[]>([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [friendSearchQuery, setFriendSearchQuery] = useState('');
  const [friendships, setFriendships] = useState<FriendshipRecord[]>([]);
  const [friendBusyUid, setFriendBusyUid] = useState<string | null>(null);
  const [friendError, setFriendError] = useState<string | null>(null);

  // Feed State
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [openCommentPostId, setOpenCommentPostId] = useState<string | null>(null);
  const [filterCategory, setFilterCategory] = useState<'all' | SocialPostCategory>('all');
  const [caption, setCaption] = useState('');
  const [postCategory, setPostCategory] = useState<SocialPostCategory>('brilliancy');
  const [postImage, setPostImage] = useState<string>('');
  const [showFenAttach, setShowFenAttach] = useState(false);
  const [attachedFenInput, setAttachedFenInput] = useState('');
  const [compressingImage, setCompressingImage] = useState(false);
  const [publishingPost, setPublishingPost] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Global Chat State
  const [globalMessages, setGlobalMessages] = useState<GlobalChatMessage[]>([]);
  const [globalDraft, setGlobalDraft] = useState('');
  const [sendingGlobal, setSendingGlobal] = useState(false);
  const globalEndRef = useRef<HTMLDivElement | null>(null);

  // Private DM State
  const [dmThreads, setDmThreads] = useState<DmThread[]>([]);
  const [activeDmPartner, setActiveDmPartner] = useState<{
    uid: string;
    displayName: string;
    avatarUrl?: string;
  } | null>(targetDmMember || null);
  const [dmMessages, setDmMessages] = useState<DmMessage[]>([]);
  const [dmDraft, setDmDraft] = useState('');
  const [sendingDm, setSendingDm] = useState(false);
  const dmEndRef = useRef<HTMLDivElement | null>(null);

  const reloadDirectory = () => {
    void fetchMemberDirectory(150)
      .then((list) => setDirectory(list.filter((m) => m.ownerUid !== profile.uid)))
      .catch(() => {});
  };

  useEffect(() => {
    reloadDirectory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.uid]);

  // Open target DM if navigated from another view
  useEffect(() => {
    if (targetDmMember) {
      setSubTab('dm');
      setActiveDmPartner(targetDmMember);
      void ensureDmThread(profile, targetDmMember).catch(() => {});
      onClearTargetDm();
    }
  }, [targetDmMember, profile, onClearTargetDm]);

  // Subscriptions
  useEffect(() => {
    const unsubPosts = subscribeSocialPosts((list) => {
      setPosts(list);
      if (list.length > 0) {
        void fetchMyLikedPostIds(
          list.map((p) => p.id),
          profile.uid
        ).then(setLikedIds);
      }
    });
    const unsubGlobal = subscribeGlobalChat(setGlobalMessages);
    const unsubDms = subscribeDmThreads(profile.uid, setDmThreads);
    const unsubFriends = subscribeFriendships(profile.uid, setFriendships, () => {});
    return () => {
      unsubPosts();
      unsubGlobal();
      unsubDms();
      unsubFriends();
    };
  }, [profile.uid]);

  useEffect(() => {
    if (subTab === 'global') {
      globalEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [globalMessages.length, subTab]);

  const activeThreadId = useMemo(
    () => (activeDmPartner ? getDmThreadId(profile.uid, activeDmPartner.uid) : null),
    [profile.uid, activeDmPartner]
  );

  useEffect(() => {
    if (!activeThreadId) {
      setDmMessages([]);
      return;
    }
    const unsub = subscribeDmMessages(activeThreadId, setDmMessages);
    return () => unsub();
  }, [activeThreadId]);

  useEffect(() => {
    if (subTab === 'dm') {
      dmEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [dmMessages.length, subTab]);

  // Feed Actions
  const validatedAttachedFen = useMemo(
    () => (attachedFenInput.trim() ? normalizeFenCandidate(attachedFenInput) : null),
    [attachedFenInput]
  );

  const handleSelectPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPostError(null);
    setCompressingImage(true);
    try {
      const dataUrl = await compressPostImage(file);
      setPostImage(dataUrl);
    } catch {
      setPostError(
        lang === 'ar'
          ? 'تعذّر ضغط الصورة. اختر صورة أخرى بحجم مناسب.'
          : 'Could not compress image. Please choose another photo.'
      );
    } finally {
      setCompressingImage(false);
    }
  };

  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (publishingPost) return;
    if (showFenAttach && attachedFenInput.trim() && !validatedAttachedFen) {
      setPostError(
        lang === 'ar'
          ? 'كود FEN المرفق غير صحيح'
          : 'Attached FEN string is invalid'
      );
      return;
    }
    if (!caption.trim() && !postImage && !validatedAttachedFen) {
      setPostError(
        lang === 'ar'
          ? 'اكتب منشوراً أو أرفق صورة أو موقفاً قبل النشر'
          : 'Add text, a photo, or a FEN position before posting'
      );
      return;
    }

    setPublishingPost(true);
    setPostError(null);
    try {
      await createSocialPost(profile, {
        caption,
        imageDataUrl: postImage,
        attachedFen: validatedAttachedFen || '',
        category: postCategory,
      });
      setCaption('');
      setPostImage('');
      setAttachedFenInput('');
      setShowFenAttach(false);
    } catch (err) {
      setPostError(
        err instanceof Error
          ? err.message
          : lang === 'ar'
          ? 'تعذّر نشر المنشور'
          : 'Failed to publish post'
      );
    } finally {
      setPublishingPost(false);
    }
  };

  const handleToggleLike = async (postId: string) => {
    const wasLiked = likedIds.has(postId);
    setLikedIds((prev) => {
      const next = new Set(prev);
      if (wasLiked) next.delete(postId);
      else next.add(postId);
      return next;
    });
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, likesCount: Math.max(0, p.likesCount + (wasLiked ? -1 : 1)) }
          : p
      )
    );
    await togglePostLike(postId, profile.uid).catch(() => {});
  };

  const handleSendGlobal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!globalDraft.trim() || sendingGlobal) return;
    setSendingGlobal(true);
    try {
      await sendGlobalChatMessage(profile, globalDraft);
      setGlobalDraft('');
    } finally {
      setSendingGlobal(false);
    }
  };

  const handleOpenDmWithMember = async (member: {
    uid: string;
    displayName: string;
    avatarUrl?: string;
  }) => {
    setActiveDmPartner(member);
    setSubTab('dm');
    await ensureDmThread(profile, member).catch(() => {});
  };

  const handleSendDm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThreadId || !activeDmPartner || !dmDraft.trim() || sendingDm) return;
    setSendingDm(true);
    try {
      await sendDmMessage(activeThreadId, profile, activeDmPartner, dmDraft);
      setDmDraft('');
    } finally {
      setSendingDm(false);
    }
  };

  const filteredPosts = useMemo(() => {
    if (filterCategory === 'all') return posts;
    return posts.filter((p) => p.category === filterCategory);
  }, [posts, filterCategory]);

  const filteredDirectory = useMemo(
    () => searchMembersByName(memberSearch, profile.uid, directory),
    [directory, memberSearch, profile.uid]
  );

  const friendSearchResults = useMemo(
    () => searchMembersByName(friendSearchQuery, profile.uid, directory),
    [directory, friendSearchQuery, profile.uid]
  );

  const friendshipsByOtherUid = useMemo(() => {
    const map = new Map<string, FriendshipRecord>();
    for (const f of friendships) {
      const otherUid = f.users.find((u) => u !== profile.uid) || '';
      if (otherUid) map.set(otherUid, f);
    }
    return map;
  }, [friendships, profile.uid]);

  const incomingRequests = useMemo(
    () => friendships.filter((f) => f.status === 'pending' && f.recipientUid === profile.uid),
    [friendships, profile.uid]
  );

  const sentRequests = useMemo(
    () => friendships.filter((f) => f.status === 'pending' && f.requesterUid === profile.uid),
    [friendships, profile.uid]
  );

  const acceptedFriends = useMemo(
    () => friendships.filter((f) => f.status === 'accepted'),
    [friendships]
  );

  const handleSendFriendRequest = async (target: {
    uid: string;
    displayName: string;
    avatarUrl?: string;
    rating?: number;
  }) => {
    if (!target.uid || target.uid === profile.uid || friendBusyUid) return;
    setFriendBusyUid(target.uid);
    setFriendError(null);
    try {
      await sendFriendRequest(profile, target);
    } catch (err) {
      setFriendError(
        err instanceof Error
          ? err.message
          : lang === 'ar'
          ? 'تعذّر إرسال طلب الصداقة'
          : 'Could not send friend request'
      );
    } finally {
      setFriendBusyUid(null);
    }
  };

  const handleAcceptFriendRequest = async (f: FriendshipRecord) => {
    const otherUid = f.users.find((u) => u !== profile.uid) || '';
    if (!otherUid || friendBusyUid) return;
    setFriendBusyUid(otherUid);
    setFriendError(null);
    try {
      await acceptFriendRequest(f.pairId, profile, otherUid);
    } catch (err) {
      setFriendError(
        err instanceof Error
          ? err.message
          : lang === 'ar'
          ? 'تعذّر قبول طلب الصداقة'
          : 'Could not accept friend request'
      );
    } finally {
      setFriendBusyUid(null);
    }
  };

  const handleRemoveFriendship = async (pairId: string, otherUid: string) => {
    if (friendBusyUid) return;
    setFriendBusyUid(otherUid);
    setFriendError(null);
    try {
      await removeFriendship(pairId);
    } catch (err) {
      setFriendError(
        err instanceof Error
          ? err.message
          : lang === 'ar'
          ? 'تعذّر تحديث الصداقة'
          : 'Could not update friendship'
      );
    } finally {
      setFriendBusyUid(null);
    }
  };

  const renderFriendButton = (
    target: { uid: string; displayName: string; avatarUrl?: string; rating?: number },
    compact = false
  ) => {
    if (!target.uid || target.uid === profile.uid) return null;
    const rel = friendshipsByOtherUid.get(target.uid);
    const busy = friendBusyUid === target.uid;

    if (rel?.status === 'accepted') {
      return (
        <span
          title={lang === 'ar' ? 'صديق' : 'Friend'}
          className={`inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold ${
            compact ? 'p-1.5 text-[11px]' : 'px-2.5 py-1 text-[11px]'
          }`}
        >
          <UserCheck className="w-3.5 h-3.5" />
          {!compact && <span>{lang === 'ar' ? 'صديق' : 'Friend'}</span>}
        </span>
      );
    }

    if (rel?.status === 'pending' && rel.recipientUid === profile.uid) {
      return (
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleAcceptFriendRequest(rel)}
          title={lang === 'ar' ? 'قبول طلب الصداقة' : 'Accept Friend Request'}
          className={`inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer disabled:opacity-50 ${
            compact ? 'px-2 py-1.5 text-[11px]' : 'px-2.5 py-1 text-[11px]'
          }`}
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
          <span>{lang === 'ar' ? 'قبول' : 'Accept'}</span>
        </button>
      );
    }

    if (rel?.status === 'pending' && rel.requesterUid === profile.uid) {
      return (
        <span
          title={lang === 'ar' ? 'بانتظار الموافقة' : 'Request Sent'}
          className={`inline-flex items-center gap-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold ${
            compact ? 'p-1.5 text-[11px]' : 'px-2.5 py-1 text-[11px]'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          {!compact && <span>{lang === 'ar' ? 'مُرسل' : 'Pending'}</span>}
        </span>
      );
    }

    return (
      <button
        type="button"
        disabled={busy}
        onClick={() => void handleSendFriendRequest(target)}
        title={lang === 'ar' ? 'إضافة صديق' : 'Add Friend'}
        className={`inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 font-bold cursor-pointer disabled:opacity-50 transition-colors ${
          compact ? 'p-1.5 text-[11px]' : 'px-2.5 py-1 text-[11px]'
        }`}
      >
        {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
        {!compact && <span>{lang === 'ar' ? 'إضافة صديق' : 'Add Friend'}</span>}
      </button>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header + Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-4">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[#1BA6B8]/15 border border-[#1BA6B8]/30 flex items-center justify-center text-[#0E7490] dark:text-[#22D3EE]">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'شبكة الشطرنج الاجتماعية والشات' : 'Chess Social Network & Chat'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'ar'
                ? 'شارك صور انتصاراتك ومواقفك العبقرية، تواصل في الشات العام، وراسل اللاعبين على الخاص.'
                : 'Share photos & tactical positions, chat in the global hall, and message players privately.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSubTab('feed')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              subTab === 'feed'
                ? 'bg-[#1BA6B8] text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Newspaper className="w-4 h-4" />
            <span>{lang === 'ar' ? 'المنشورات والصور' : 'Social Feed'}</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('friends')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              subTab === 'friends'
                ? 'bg-[#1BA6B8] text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            <span>{lang === 'ar' ? 'الأصدقاء والبحث' : 'Friends'}</span>
            {incomingRequests.length > 0 ? (
              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono-tabular bg-emerald-500 text-white">
                {incomingRequests.length}
              </span>
            ) : acceptedFriends.length > 0 ? (
              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono-tabular bg-cyan-500/20 text-[#0E7490] dark:text-[#22D3EE]">
                {acceptedFriends.length}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => setSubTab('global')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              subTab === 'global'
                ? 'bg-[#1BA6B8] text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <MessageCircle className="w-4 h-4" />
            <span>{lang === 'ar' ? 'الشات العام' : 'Global Chat'}</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('dm')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              subTab === 'dm'
                ? 'bg-[#1BA6B8] text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            <span>{lang === 'ar' ? 'الشات الخاص' : 'Private Chat'}</span>
            {dmThreads.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono-tabular bg-cyan-500/20 text-[#0E7490] dark:text-[#22D3EE]">
                {dmThreads.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {friendError && (
        <div className="rounded-xl bg-rose-500/15 border border-rose-500/35 px-4 py-2.5 flex items-center justify-between gap-2 text-xs font-semibold text-rose-700 dark:text-rose-200">
          <span>{friendError}</span>
          <button type="button" onClick={() => setFriendError(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ================== SOCIAL FEED TAB ================== */}
      {subTab === 'feed' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Main Feed Column */}
          <div className="lg:col-span-8 space-y-4">
            {/* Post Composer */}
            <form
              onSubmit={handlePublishPost}
              className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-3"
            >
              <div className="flex items-start gap-3">
                <MemberAvatar
                  name={profile.displayName}
                  avatarUrl={profile.avatarUrl}
                  customAvatarDataUrl={profile.customAvatarDataUrl}
                  size="md"
                />
                <div className="flex-1 space-y-2">
                  <textarea
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    rows={3}
                    maxLength={800}
                    placeholder={
                      lang === 'ar'
                        ? `شارك إنجازاً، صورة من مباراتك، أو لقطة عبقرية يا ${profile.displayName}...`
                        : `Share a chess victory, photo, or brilliant idea, ${profile.displayName}...`
                    }
                    className="w-full rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 p-3 text-xs sm:text-sm focus:outline-none focus:border-[#1BA6B8] resize-none"
                  />

                  {/* Category Selector */}
                  <div className="flex flex-wrap gap-1.5">
                    {(Object.keys(CATEGORY_META) as SocialPostCategory[]).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setPostCategory(cat)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                          postCategory === cat
                            ? CATEGORY_META[cat].badgeClass
                            : 'bg-slate-50 dark:bg-[#0B0F17] border-slate-200 dark:border-slate-800 text-slate-500'
                        }`}
                      >
                        {CATEGORY_META[cat][lang]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Photo Preview */}
              {postImage && (
                <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 max-h-80 bg-black/20">
                  <img
                    src={postImage}
                    alt="Upload preview"
                    className="w-full max-h-80 object-contain mx-auto"
                  />
                  <button
                    type="button"
                    onClick={() => setPostImage('')}
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-slate-950/80 text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Optional Attach FEN */}
              {showFenAttach && (
                <div className="rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                      {lang === 'ar' ? 'إرفاق موقف شطرنجي (FEN)' : 'Attach Chess Position (FEN)'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowFenAttach(false);
                        setAttachedFenInput('');
                      }}
                      className="text-slate-400 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    dir="ltr"
                    value={attachedFenInput}
                    onChange={(e) => setAttachedFenInput(e.target.value)}
                    placeholder="r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3"
                    className="w-full rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs font-mono-tabular"
                  />
                  {validatedAttachedFen && (
                    <div className="w-44 mx-auto">
                      <ChessBoard
                        fen={validatedAttachedFen}
                        orientation={new Chess(validatedAttachedFen).turn()}
                        boardTheme={boardTheme}
                        interactive={false}
                        promoteTitle=""
                        onMoveAttempt={() => false}
                      />
                    </div>
                  )}
                </div>
              )}

              {postError && (
                <p className="text-xs text-rose-500 font-semibold">{postError}</p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleSelectPhoto}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={compressingImage}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    {compressingImage ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="w-3.5 h-3.5 text-[#1BA6B8]" />
                    )}
                    <span>{lang === 'ar' ? 'رفع صورة' : 'Add Photo'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowFenAttach((s) => !s)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5 text-emerald-500" />
                    <span>{lang === 'ar' ? 'إرفاق رقعة FEN' : 'Attach FEN'}</span>
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={publishingPost || compressingImage}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1BA6B8] hover:bg-[#1793A4] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {publishingPost ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>{lang === 'ar' ? 'نشر في المجتمع' : 'Publish Post'}</span>
                </button>
              </div>
            </form>

            {/* Category Filter Strip */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFilterCategory('all')}
                className={`px-3 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                  filterCategory === 'all'
                    ? 'bg-[#1BA6B8] text-white border-[#1BA6B8]'
                    : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {lang === 'ar' ? 'الكل' : 'All'}
              </button>
              {(Object.keys(CATEGORY_META) as SocialPostCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilterCategory(cat)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                    filterCategory === cat
                      ? 'bg-[#1BA6B8] text-white border-[#1BA6B8]'
                      : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {CATEGORY_META[cat][lang]}
                </button>
              ))}
            </div>

            {/* Posts Stream */}
            {filteredPosts.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-400">
                {lang === 'ar'
                  ? 'لا توجد منشورات بعد. شارك أول صورة أو موقف عبقري!'
                  : 'No posts yet. Share your first chess photo or brilliancy!'}
              </div>
            ) : (
              <div className="space-y-4">
                {filteredPosts.map((post) => {
                  const isLiked = likedIds.has(post.id);
                  const catMeta = CATEGORY_META[post.category] || CATEGORY_META.discussion;
                  const isMine = post.authorUid === profile.uid;
                  const canAnalyzeFen = Boolean(post.attachedFen);

                  return (
                    <article
                      key={post.id}
                      className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-3"
                    >
                      {/* Post Header */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <MemberAvatar
                            name={post.authorName}
                            avatarUrl={post.authorAvatar}
                            customAvatarDataUrl={
                              isMine ? profile.customAvatarDataUrl : undefined
                            }
                            size="md"
                          />
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-bold text-slate-900 dark:text-white">
                                {post.authorName}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-[#0E7490] dark:text-[#22D3EE] font-mono-tabular">
                                L{post.authorLevel} · {post.authorRating}
                              </span>
                              <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${catMeta.badgeClass}`}>
                                {catMeta[lang]}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400">
                              {post.authorTitle} · {formatRelativeTime(post.timestamp, lang)}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {!isMine && (
                            <>
                              {renderFriendButton({
                                uid: post.authorUid,
                                displayName: post.authorName,
                                avatarUrl: post.authorAvatar,
                                rating: post.authorRating,
                              })}
                              <button
                                type="button"
                                onClick={() =>
                                  onChallengeMember({
                                    uid: post.authorUid,
                                    displayName: post.authorName,
                                    avatarUrl: post.authorAvatar,
                                    rating: post.authorRating,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1BA6B8]/15 text-[#0E7490] dark:text-[#22D3EE] text-[11px] font-bold cursor-pointer"
                              >
                                <Swords className="w-3 h-3" />
                                <span>{lang === 'ar' ? 'تحدي' : 'Challenge'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleOpenDmWithMember({
                                    uid: post.authorUid,
                                    displayName: post.authorName,
                                    avatarUrl: post.authorAvatar,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold cursor-pointer"
                              >
                                <MessageSquare className="w-3 h-3" />
                                <span>{lang === 'ar' ? 'مراسلة' : 'Message'}</span>
                              </button>
                            </>
                          )}
                          {(isMine || userIsAdmin) && (
                            <button
                              type="button"
                              onClick={() => void deleteSocialPost(post.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer"
                              aria-label="Delete post"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Caption */}
                      {post.caption && (
                        <p className="text-sm text-slate-800 dark:text-slate-100 whitespace-pre-line leading-relaxed">
                          {post.caption}
                        </p>
                      )}

                      {/* Photo */}
                      {post.imageDataUrl && (
                        <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950/30">
                          <img
                            src={post.imageDataUrl}
                            alt={post.authorName}
                            className="w-full max-h-[440px] object-contain mx-auto"
                          />
                        </div>
                      )}

                      {/* Attached FEN Board */}
                      {canAnalyzeFen && (
                        <div className="rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 p-3 flex flex-col sm:flex-row items-center gap-3">
                          <div className="w-48 shrink-0">
                            <ChessBoard
                              fen={post.attachedFen}
                              orientation={new Chess(post.attachedFen).turn()}
                              boardTheme={boardTheme}
                              interactive={false}
                              promoteTitle=""
                              onMoveAttempt={() => false}
                            />
                          </div>
                          <div className="flex-1 space-y-2 text-center sm:text-start">
                            <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                              {lang === 'ar' ? 'موقف شطرنجي مرفق للتحليل' : 'Attached Chess Position'}
                            </p>
                            <button
                              type="button"
                              disabled={hasActiveOnlineMatch}
                              onClick={() => onOpenInEngineLab(post.attachedFen)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1BA6B8] text-white text-xs font-bold disabled:opacity-45 cursor-pointer"
                            >
                              {hasActiveOnlineMatch ? (
                                <Lock className="w-3.5 h-3.5" />
                              ) : (
                                <FlaskConical className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {hasActiveOnlineMatch
                                  ? lang === 'ar'
                                    ? 'مغلق أثناء مباراتك الأون لاين'
                                    : 'Locked during live match'
                                  : lang === 'ar'
                                  ? 'تحليل الموقف بالمحرك'
                                  : 'Analyze in Lab'}
                              </span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Like & Comment Footer */}
                      <div className="flex items-center gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => void handleToggleLike(post.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                            isLiked
                              ? 'bg-rose-500/15 text-rose-500'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-rose-500'
                          }`}
                        >
                          <Heart className={`w-4 h-4 ${isLiked ? 'fill-rose-500' : ''}`} />
                          <span className="font-mono-tabular">{post.likesCount}</span>
                          <span>{lang === 'ar' ? 'إعجاب' : 'Like'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setOpenCommentPostId((prev) => (prev === post.id ? null : post.id))
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          <MessageSquare className="w-4 h-4" />
                          <span className="font-mono-tabular">{post.commentsCount}</span>
                          <span>{lang === 'ar' ? 'تعليق' : 'Comments'}</span>
                        </button>
                      </div>

                      {openCommentPostId === post.id && (
                        <PostCommentsPanel
                          postId={post.id}
                          profile={profile}
                          isAdmin={userIsAdmin}
                          lang={lang}
                        />
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Sidebar: Search Friends, Add Friends & Quick Actions */}
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-500" />
                  <span>{lang === 'ar' ? 'ابحث عن صديق وأضفه' : 'Find & Add Friends'}</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setSubTab('friends')}
                  className="text-[11px] font-bold text-[#0E7490] dark:text-[#22D3EE] hover:underline cursor-pointer"
                >
                  {lang === 'ar' ? `أصدقائي (${acceptedFriends.length})` : `Friends (${acceptedFriends.length})`}
                </button>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute top-2.5 start-3" />
                <input
                  type="text"
                  value={friendSearchQuery}
                  onChange={(e) => setFriendSearchQuery(e.target.value)}
                  placeholder={lang === 'ar' ? 'اكتب اسم الصديق للبحث...' : 'Search player by name...'}
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 ps-8 pe-7 py-2 text-xs focus:outline-none focus:border-[#1BA6B8]"
                />
                {friendSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setFriendSearchQuery('')}
                    className="absolute top-2.5 end-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="space-y-2 max-h-96 overflow-y-auto">
                {friendSearchResults.length === 0 ? (
                  <p className="text-center text-xs text-slate-400 py-4">
                    {lang === 'ar' ? 'لا يوجد لاعب بهذا الاسم' : 'No member matched your search'}
                  </p>
                ) : (
                  friendSearchResults.slice(0, 16).map((m) => (
                    <div
                      key={m.ownerUid}
                      className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <MemberAvatar name={m.displayName} avatarUrl={m.avatarUrl} size="xs" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">{m.displayName}</p>
                          <p className="text-[11px] font-mono-tabular text-slate-500">
                            L{m.level} · {m.rating} Elo
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {renderFriendButton(
                          {
                            uid: m.ownerUid,
                            displayName: m.displayName,
                            avatarUrl: m.avatarUrl,
                            rating: m.rating,
                          },
                          true
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onChallengeMember({
                              uid: m.ownerUid,
                              displayName: m.displayName,
                              avatarUrl: m.avatarUrl,
                              rating: m.rating,
                            })
                          }
                          title={lang === 'ar' ? 'تحدي' : 'Challenge'}
                          className="p-1.5 rounded-lg bg-[#1BA6B8]/15 text-[#0E7490] dark:text-[#22D3EE] cursor-pointer"
                        >
                          <Swords className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleOpenDmWithMember({
                              uid: m.ownerUid,
                              displayName: m.displayName,
                              avatarUrl: m.avatarUrl,
                            })
                          }
                          title={lang === 'ar' ? 'رسالة خاصة' : 'Direct Message'}
                          className="p-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================== FRIENDS & SEARCH TAB ================== */}
      {subTab === 'friends' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left: Search Member by Name & Add Friend */}
          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Search className="w-4 h-4 text-[#1BA6B8]" />
                  <span>{lang === 'ar' ? 'البحث عن صديق بالاسم وإضافته' : 'Search Friends by Name'}</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'ar'
                    ? 'اكتب اسم اللاعب بالعربية أو الإنجليزية لإرسال طلب صداقة أو دعوته لمباراة.'
                    : 'Search any registered player by display name to send a friend request or challenge.'}
                </p>
              </div>
              <span className="text-xs font-mono-tabular text-slate-400">
                {friendSearchResults.length} {lang === 'ar' ? 'لاعب' : 'players'}
              </span>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute top-3 start-3.5" />
              <input
                type="text"
                value={friendSearchQuery}
                onChange={(e) => setFriendSearchQuery(e.target.value)}
                placeholder={lang === 'ar' ? 'ابحث باسم الصديق (مثال: أحمد، Mohamed...)' : 'Type a player name to search...'}
                className="w-full rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 ps-10 pe-9 py-2.5 text-sm focus:outline-none focus:border-[#1BA6B8]"
              />
              {friendSearchQuery && (
                <button
                  type="button"
                  onClick={() => setFriendSearchQuery('')}
                  className="absolute top-3 end-3 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="space-y-2 max-h-[460px] overflow-y-auto">
              {friendSearchResults.length === 0 ? (
                <div className="rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-400">
                  {lang === 'ar'
                    ? `لم يتم العثور على لاعب باسم "${friendSearchQuery}". تأكد من كتابة الاسم بشكل صحيح.`
                    : `No player found matching "${friendSearchQuery}".`}
                </div>
              ) : (
                friendSearchResults.map((m) => (
                  <div
                    key={m.ownerUid}
                    className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <MemberAvatar name={m.displayName} avatarUrl={m.avatarUrl} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {m.displayName}
                        </p>
                        <p className="text-[11px] font-mono-tabular text-slate-500">
                          L{m.level} · {m.rating} Elo · {m.brilliantMovesFound} !! · {m.puzzlesSolved} {lang === 'ar' ? 'لغز' : 'solved'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {renderFriendButton({
                        uid: m.ownerUid,
                        displayName: m.displayName,
                        avatarUrl: m.avatarUrl,
                        rating: m.rating,
                      })}
                      <button
                        type="button"
                        onClick={() =>
                          onChallengeMember({
                            uid: m.ownerUid,
                            displayName: m.displayName,
                            avatarUrl: m.avatarUrl,
                            rating: m.rating,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1BA6B8]/15 text-[#0E7490] dark:text-[#22D3EE] text-[11px] font-bold cursor-pointer"
                      >
                        <Swords className="w-3.5 h-3.5" />
                        <span>{lang === 'ar' ? 'تحدي' : 'Play'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleOpenDmWithMember({
                            uid: m.ownerUid,
                            displayName: m.displayName,
                            avatarUrl: m.avatarUrl,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-semibold cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>{lang === 'ar' ? 'رسالة' : 'Chat'}</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Right: Incoming Friend Requests, My Friends List, Sent Requests */}
          <div className="lg:col-span-5 space-y-4">
            {/* Incoming Requests */}
            <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-emerald-500" />
                  <span>{lang === 'ar' ? 'طلبات الصداقة الواردة' : 'Incoming Requests'}</span>
                </h3>
                <span className="text-xs font-mono-tabular px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold">
                  {incomingRequests.length}
                </span>
              </div>

              {incomingRequests.length === 0 ? (
                <p className="text-xs text-slate-400">
                  {lang === 'ar' ? 'لا توجد طلبات صداقة واردة حالياً.' : 'No pending incoming requests.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {incomingRequests.map((req) => {
                    const otherUid = req.requesterUid;
                    const name = req.userNames[otherUid] || 'Player';
                    const avatar = req.userAvatars[otherUid] || '';
                    const rating = Number(req.userRatings[otherUid] ?? 1400);
                    const busy = friendBusyUid === otherUid;

                    return (
                      <div
                        key={req.pairId}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-emerald-500/8 border border-emerald-500/25"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <MemberAvatar name={name} avatarUrl={avatar} size="xs" />
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate">{name}</p>
                            <p className="text-[11px] font-mono-tabular text-slate-500">{rating} Elo</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleAcceptFriendRequest(req)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{lang === 'ar' ? 'قبول' : 'Accept'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleRemoveFriendship(req.pairId, otherUid)}
                            title={lang === 'ar' ? 'رفض' : 'Decline'}
                            className="p-1.5 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-400 cursor-pointer disabled:opacity-50"
                          >
                            <UserX className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Confirmed Friends List */}
            <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-[#1BA6B8]" />
                  <span>{lang === 'ar' ? 'قائمة أصدقائي' : 'My Friends'}</span>
                </h3>
                <span className="text-xs font-mono-tabular px-2 py-0.5 rounded-md bg-cyan-500/15 text-[#0E7490] dark:text-[#22D3EE] font-bold">
                  {acceptedFriends.length}
                </span>
              </div>

              {acceptedFriends.length === 0 ? (
                <p className="text-xs text-slate-400">
                  {lang === 'ar'
                    ? 'لم تضف أصدقاء بعد. ابحث عن صديق بالاسم من القائمة المجاورة وأرسل له طلب صداقة!'
                    : 'No friends added yet. Search for a player on the left to connect!'}
                </p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {acceptedFriends.map((f) => {
                    const otherUid = f.users.find((u) => u !== profile.uid) || '';
                    const dirEntry = directory.find((d) => d.ownerUid === otherUid);
                    const name = dirEntry?.displayName || f.userNames[otherUid] || 'Player';
                    const avatar = dirEntry?.avatarUrl || f.userAvatars[otherUid] || '';
                    const rating = dirEntry?.rating ?? Number(f.userRatings[otherUid] ?? 1400);
                    const busy = friendBusyUid === otherUid;

                    return (
                      <div
                        key={f.pairId}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <MemberAvatar name={name} avatarUrl={avatar} size="xs" />
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate">{name}</p>
                            <p className="text-[11px] font-mono-tabular text-slate-500">{rating} Elo</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              onChallengeMember({
                                uid: otherUid,
                                displayName: name,
                                avatarUrl: avatar,
                                rating,
                              })
                            }
                            title={lang === 'ar' ? 'تحدي بمباراة' : 'Challenge'}
                            className="p-1.5 rounded-lg bg-[#1BA6B8]/15 text-[#0E7490] dark:text-[#22D3EE] cursor-pointer"
                          >
                            <Swords className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleOpenDmWithMember({
                                uid: otherUid,
                                displayName: name,
                                avatarUrl: avatar,
                              })
                            }
                            title={lang === 'ar' ? 'رسالة خاصة' : 'Private Message'}
                            className="p-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleRemoveFriendship(f.pairId, otherUid)}
                            title={lang === 'ar' ? 'إزالة من الأصدقاء' : 'Remove Friend'}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer disabled:opacity-50"
                          >
                            <UserMinus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Sent Requests */}
            {sentRequests.length > 0 && (
              <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
                <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-500" />
                  <span>{lang === 'ar' ? 'طلبات مرسلة بانتظار الموافقة' : 'Sent Requests'}</span>
                </h3>
                <div className="space-y-1.5">
                  {sentRequests.map((req) => {
                    const otherUid = req.recipientUid;
                    const name = req.userNames[otherUid] || 'Player';
                    const avatar = req.userAvatars[otherUid] || '';
                    const busy = friendBusyUid === otherUid;

                    return (
                      <div
                        key={req.pairId}
                        className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <MemberAvatar name={name} avatarUrl={avatar} size="xs" />
                          <span className="text-xs font-semibold truncate">{name}</span>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRemoveFriendship(req.pairId, otherUid)}
                          className="text-[11px] font-semibold text-rose-500 hover:underline cursor-pointer disabled:opacity-50"
                        >
                          {lang === 'ar' ? 'إلغاء الطلب' : 'Cancel'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================== GLOBAL CHAT TAB ================== */}
      {subTab === 'global' && (
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col h-[calc(100dvh-250px)] min-h-[380px] max-h-[600px]">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-[#1BA6B8]" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {lang === 'ar' ? 'قاعة الشات العام لجميع المشتركين' : 'Global Members Chat Hall'}
              </h2>
            </div>
            <span className="text-xs text-slate-400 font-mono-tabular">
              {globalMessages.length} {lang === 'ar' ? 'رسالة' : 'msgs'}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/50 dark:bg-[#0B0F17]/60">
            {globalMessages.length === 0 ? (
              <p className="text-center text-xs text-slate-400 py-12">
                {lang === 'ar'
                  ? 'لا توجد رسائل بعد. ابدأ التحية في الشات العام!'
                  : 'No messages yet. Say hello to the community!'}
              </p>
            ) : (
              globalMessages.map((msg) => {
                const isMine = msg.authorUid === profile.uid;
                return (
                  <div
                    key={msg.id}
                    className={`flex items-start gap-2.5 ${isMine ? 'flex-row-reverse' : ''}`}
                  >
                    <MemberAvatar
                      name={msg.authorName}
                      avatarUrl={msg.authorAvatar}
                      customAvatarDataUrl={isMine ? profile.customAvatarDataUrl : undefined}
                      size="sm"
                    />
                    <div className={`max-w-[78%] space-y-1 ${isMine ? 'items-end flex flex-col' : ''}`}>
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <span className="font-bold text-slate-800 dark:text-slate-100">
                          {msg.authorName}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono-tabular text-[10px]">
                          L{msg.authorLevel} · {msg.authorRating}
                        </span>
                        <span className="text-slate-400">{formatRelativeTime(msg.timestamp, lang)}</span>
                      </div>
                      <div
                        className={`px-3 py-2 rounded-2xl text-xs sm:text-sm leading-relaxed flex items-center gap-2 ${
                          isMine
                            ? 'bg-[#1BA6B8] text-white'
                            : 'bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        <span className="break-words">{msg.text}</span>
                        {(isMine || userIsAdmin) && (
                          <button
                            type="button"
                            onClick={() => void deleteGlobalChatMessage(msg.id)}
                            className={`opacity-70 hover:opacity-100 cursor-pointer shrink-0 ${
                              isMine ? 'text-white' : 'text-rose-500'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={globalEndRef} />
          </div>

          <form
            onSubmit={handleSendGlobal}
            className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
          >
            <input
              type="text"
              value={globalDraft}
              onChange={(e) => setGlobalDraft(e.target.value)}
              maxLength={500}
              placeholder={
                lang === 'ar'
                  ? 'اكتب رسالة لجميع المشتركين...'
                  : 'Write a message to everyone...'
              }
              className="flex-1 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs sm:text-sm focus:outline-none focus:border-[#1BA6B8]"
            />
            <button
              type="submit"
              disabled={!globalDraft.trim() || sendingGlobal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1BA6B8] hover:bg-[#1793A4] text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{lang === 'ar' ? 'إرسال' : 'Send'}</span>
            </button>
          </form>
        </div>
      )}

      {/* ================== PRIVATE 1-ON-1 CHAT TAB ================== */}
      {subTab === 'dm' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-auto lg:h-[min(600px,calc(100dvh-240px))]">
          {/* Left: Threads + Member Picker */}
          <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-3 flex flex-col gap-3 overflow-hidden max-h-64 lg:max-h-none">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute top-2.5 start-3" />
              <input
                type="text"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder={lang === 'ar' ? 'ابحث عن لاعب لمراسلته...' : 'Search member to message...'}
                className="w-full rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 ps-8 pe-3 py-2 text-xs"
              />
            </div>

            {dmThreads.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold text-slate-400 uppercase px-1">
                  {lang === 'ar' ? 'المحادثات الخاصة' : 'Conversations'}
                </p>
                <div className="space-y-1 max-h-48 overflow-y-auto">
                  {dmThreads.map((th) => {
                    const partnerUid = th.participants.find((u) => u !== profile.uid) || '';
                    const partnerName = th.participantNames[partnerUid] || 'Player';
                    const partnerAvatar = th.participantAvatars[partnerUid] || '';
                    const selected = activeDmPartner?.uid === partnerUid;
                    return (
                      <button
                        key={th.id}
                        type="button"
                        onClick={() =>
                          setActiveDmPartner({
                            uid: partnerUid,
                            displayName: partnerName,
                            avatarUrl: partnerAvatar,
                          })
                        }
                        className={`w-full flex items-center gap-2.5 p-2 rounded-xl border text-start cursor-pointer ${
                          selected
                            ? 'bg-[#1BA6B8]/12 border-[#1BA6B8]'
                            : 'bg-slate-50 dark:bg-[#0B0F17] border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <MemberAvatar name={partnerName} avatarUrl={partnerAvatar} size="xs" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold truncate">{partnerName}</p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {th.lastMessage || (lang === 'ar' ? 'بدء محادثة جديدة' : 'Start chatting')}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto space-y-1">
              <p className="text-[11px] font-bold text-slate-400 uppercase px-1">
                {lang === 'ar' ? 'دليل الأعضاء' : 'Members Directory'}
              </p>
              {filteredDirectory.map((m) => (
                <button
                  key={m.ownerUid}
                  type="button"
                  onClick={() =>
                    void handleOpenDmWithMember({
                      uid: m.ownerUid,
                      displayName: m.displayName,
                      avatarUrl: m.avatarUrl,
                    })
                  }
                  className="w-full flex items-center justify-between gap-2 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-[#0B0F17] text-start cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <MemberAvatar name={m.displayName} avatarUrl={m.avatarUrl} size="xs" />
                    <span className="text-xs font-semibold truncate">{m.displayName}</span>
                  </div>
                  <span className="text-[11px] font-mono-tabular text-slate-400">{m.rating}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Right: Active 1-on-1 Chat Window */}
          <div className="lg:col-span-8 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden min-h-[380px] max-h-[75dvh] lg:max-h-none">
            {activeDmPartner ? (
              <>
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <MemberAvatar
                      name={activeDmPartner.displayName}
                      avatarUrl={activeDmPartner.avatarUrl}
                      size="sm"
                    />
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {activeDmPartner.displayName}
                      </p>
                      <p className="text-[11px] text-emerald-500 font-semibold">
                        {lang === 'ar' ? 'محادثة خاصة مشفرة ومحمية' : 'Private 1-on-1 Chat'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onChallengeMember(activeDmPartner)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1BA6B8] text-white text-xs font-bold cursor-pointer"
                  >
                    <Swords className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'تحدي بمباراة' : 'Challenge'}</span>
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-slate-50/50 dark:bg-[#0B0F17]/60">
                  {dmMessages.length === 0 ? (
                    <p className="text-center text-xs text-slate-400 py-12">
                      {lang === 'ar'
                        ? `ابدأ المحادثة الخاصة مع ${activeDmPartner.displayName}`
                        : `Start your private conversation with ${activeDmPartner.displayName}`}
                    </p>
                  ) : (
                    dmMessages.map((msg) => {
                      const isMine = msg.senderUid === profile.uid;
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                        >
                          <div
                            className={`max-w-[78%] px-3.5 py-2 rounded-2xl text-xs sm:text-sm ${
                              isMine
                                ? 'bg-[#1BA6B8] text-white'
                                : 'bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100'
                            }`}
                          >
                            {msg.text}
                          </div>
                          <span className="text-[10px] text-slate-400 mt-0.5 px-1">
                            {formatRelativeTime(msg.timestamp, lang)}
                          </span>
                        </div>
                      );
                    })
                  )}
                  <div ref={dmEndRef} />
                </div>

                <form
                  onSubmit={handleSendDm}
                  className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={dmDraft}
                    onChange={(e) => setDmDraft(e.target.value)}
                    maxLength={600}
                    placeholder={
                      lang === 'ar'
                        ? `رسالة إلى ${activeDmPartner.displayName}...`
                        : `Message ${activeDmPartner.displayName}...`
                    }
                    className="flex-1 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs sm:text-sm focus:outline-none focus:border-[#1BA6B8]"
                  />
                  <button
                    type="submit"
                    disabled={!dmDraft.trim() || sendingDm}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1BA6B8] hover:bg-[#1793A4] text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>{lang === 'ar' ? 'إرسال' : 'Send'}</span>
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
                <MessageSquare className="w-10 h-10 text-[#1BA6B8]" />
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  {lang === 'ar' ? 'اختر لاعباً لبدء الشات الخاص' : 'Select a member to chat'}
                </p>
                <p className="text-xs text-slate-400 max-w-xs">
                  {lang === 'ar'
                    ? 'اختر أي مشترك من القائمة المجاورة لبدء محادثة ثنائية مباشرة أو إرسال تحدي شطرنج.'
                    : 'Pick any member from the directory to open a private 1-on-1 chat or send a match challenge.'}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

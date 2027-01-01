import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  Ban,
  Crown,
  Globe,
  Loader2,
  Lock,
  LogOut,
  Megaphone,
  Moon,
  RefreshCw,
  Shield,
  ShieldAlert,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { auth, FIREBASE_PROJECT_ID } from './firebase';
import { PUZZLES } from './data/puzzles';
import {
  AntiCheatAlertRecord,
  AppConfig,
  BoardTheme,
  CustomPuzzleRecord,
  EngineProfileId,
  isAdminEmail,
  Language,
  MemberProfile,
  OnlineMatchRecord,
  Puzzle,
  PuzzleAttemptRecord,
  SkillTier,
  UserStats,
} from './types/chess';
import { UI_COPY } from './i18n/translations';
import {
  calculateEloDelta,
  getPlayerRank,
  getSkillTierFromElo,
  getTodayDateStr,
  SKILL_TIER_META,
} from './utils/storage';
import {
  ensureMemberProfile,
  fetchAppConfig,
  fetchCustomPuzzles,
  fetchMemberAttempts,
  recordMemberPuzzleAttempt,
  selectInitialSkillTier,
  updateMemberProfile,
} from './services/firebaseService';
import {
  reportOnlineAntiCheatStrike,
  subscribeAntiCheatAlerts,
  subscribeMyMatches,
} from './services/communityService';
import { useWakeLock } from './hooks/useWakeLock';
import { audioFx } from './engine/audioFx';
import {
  fetchFreshPuzzlesSilently,
  loadImportedLivePuzzles,
  saveImportedLivePuzzles,
  shufflePuzzles,
} from './services/puzzleUpdateService';
import { GmailAuthGate } from './components/GmailAuthGate';
import { PuzzleArena } from './components/PuzzleArena';
import { EngineLab } from './components/EngineLab';
import { PlayArena } from './components/PlayArena';
import { HonorRollBoard } from './components/HonorRollBoard';
import { SkillTierOnboardingModal } from './components/SkillTierOnboardingModal';
import { ChessSocialHub } from './components/ChessSocialHub';
import { MemberDashboard } from './components/MemberDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { SacrificeArchive } from './components/SacrificeArchive';
import { MatchReplayView } from './components/MatchReplayView';
import { MemberAvatar } from './components/MemberAvatar';
import { SignOutConfirmModal } from './components/SignOutConfirmModal';
import { BrandLogo } from './components/BrandLogo';
import { PWAInstallButton } from './components/PWAInstallButton';

type AppTab =
  | 'puzzles'
  | 'play'
  | 'honor'
  | 'social'
  | 'engine'
  | 'dashboard'
  | 'archive'
  | 'replay'
  | 'admin';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('puzzles');
  const [lang, setLang] = useState<Language>('ar');
  const [darkMode, setDarkMode] = useState<boolean>(true);
  const [boardTheme, setBoardTheme] = useState<BoardTheme>('emerald');
  const [engineProfile, setEngineProfile] = useState<EngineProfileId>('stockfish_cloud_deep');
  const [muted, setMuted] = useState<boolean>(false);

  // Firebase Auth & Member state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<MemberProfile | null>(null);
  const [attempts, setAttempts] = useState<PuzzleAttemptRecord[]>([]);
  const [customPuzzles, setCustomPuzzles] = useState<CustomPuzzleRecord[]>([]);
  const [appConfig, setAppConfig] = useState<AppConfig>({
    announcementAr: '',
    announcementEn: '',
    featuredPuzzleId: '',
    allowNewSignups: true,
    updatedBy: '',
  });
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [authGateError, setAuthGateError] = useState<string | null>(null);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [importedLivePuzzles, setImportedLivePuzzles] = useState<Puzzle[]>(() =>
    loadImportedLivePuzzles()
  );
  const [shuffleVersion, setShuffleVersion] = useState<number>(0);
  const [updatingPuzzles, setUpdatingPuzzles] = useState(false);

  const [currentPuzzleIdx, setCurrentPuzzleIdx] = useState<number>(0);
  const [replayPuzzleId, setReplayPuzzleId] = useState<string>(PUZZLES[0].id);
  const [engineLabFen, setEngineLabFen] = useState<string | undefined>(undefined);
  const [activeOnlineMatch, setActiveOnlineMatch] = useState<OnlineMatchRecord | null>(null);
  const [antiCheatLockNotice, setAntiCheatLockNotice] = useState<boolean>(false);
  const [antiCheatAlerts, setAntiCheatAlerts] = useState<AntiCheatAlertRecord[]>([]);
  const [calibrationBanner, setCalibrationBanner] = useState<string | null>(null);
  const lastEngineLabStrikeRef = useRef<number>(0);
  const [pendingChallengeMember, setPendingChallengeMember] = useState<{
    uid: string;
    displayName: string;
    avatarUrl?: string;
    rating?: number;
  } | null>(null);
  const [pendingDmMember, setPendingDmMember] = useState<{
    uid: string;
    displayName: string;
    avatarUrl?: string;
  } | null>(null);

  // Keep mobile screen awake across the entire application
  useWakeLock(true);

  const copy = UI_COPY[lang];

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    audioFx.setMuted(muted);
  }, [muted]);

  const langRef = useRef(lang);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  const loadMemberWorkspace = useCallback(async (user: User) => {
    const activeLang = langRef.current;
    setLoadingProfile(true);
    setAuthGateError(null);
    try {
      const [memberProfile, memberAttempts, livePuzzles, cfg] = await Promise.all([
        ensureMemberProfile(user),
        fetchMemberAttempts(user.uid),
        fetchCustomPuzzles(false),
        fetchAppConfig(),
      ]);
      setProfile(memberProfile);
      setAttempts(memberAttempts);
      setCustomPuzzles(livePuzzles);
      setAppConfig(cfg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === 'SIGNUPS_DISABLED') {
        setAuthGateError(
          activeLang === 'ar'
            ? 'تم إيقاف التسجيلات الجديدة مؤقتاً من قِبل الإدارة.'
            : 'New member signups are temporarily paused by the administrator.'
        );
        await signOut(auth).catch(() => {});
      } else if (msg.includes('the client is offline') || msg.includes('unavailable')) {
        setAuthGateError(
          activeLang === 'ar'
            ? 'تعذّر وصول المتصفح إلى خادم Firestore (firestore.googleapis.com). تأكد من اتصال الإنترنت، أو أوقف مانع الإعلانات / VPN / البروكسي مؤقتاً ثم اضغط إعادة المحاولة.'
            : 'Your browser could not reach firestore.googleapis.com. Check your internet connection, or temporarily disable ad-blockers / VPN / proxy and retry.'
        );
      } else if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
        setAuthGateError(
          activeLang === 'ar'
            ? `تم رفض الصلاحية من Firestore في مشروع ${FIREBASE_PROJECT_ID}.`
            : `Firestore permission denied in ${FIREBASE_PROJECT_ID}.`
        );
      } else {
        setAuthGateError(
          activeLang === 'ar'
            ? 'تعذّر تحميل بيانات حسابك. يرجى المحاولة مرة أخرى.'
            : 'Could not load your member profile. Please try again.'
        );
      }
    } finally {
      setLoadingProfile(false);
    }
  }, []);

  // Auth Readiness Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);

      if (!user) {
        setProfile(null);
        setAttempts([]);
        setCustomPuzzles([]);
        return;
      }

      void loadMemberWorkspace(user);
    });
    return () => unsub();
  }, [loadMemberWorkspace]);

  // Track active online PvP matches across the whole app for Fair-Play Anti-Cheat lockout
  useEffect(() => {
    if (!profile?.uid) {
      setActiveOnlineMatch(null);
      return;
    }
    const unsub = subscribeMyMatches(
      profile.uid,
      (list) => {
        const active = list.find((m) => m.status === 'active') || null;
        setActiveOnlineMatch(active);
      },
      () => {}
    );
    return () => unsub();
  }, [profile?.uid]);

  const shuffledBuiltInPuzzles: Puzzle[] = useMemo(() => {
    void shuffleVersion;
    return shufflePuzzles(PUZZLES);
  }, [shuffleVersion]);

  const shuffledLivePuzzles: Puzzle[] = useMemo(() => {
    void shuffleVersion;
    return shufflePuzzles(importedLivePuzzles);
  }, [importedLivePuzzles, shuffleVersion]);

  const allPuzzles: Puzzle[] = useMemo(() => {
    const activeCustom = customPuzzles.filter((p) => p.isActive);
    return [...activeCustom, ...shuffledLivePuzzles, ...shuffledBuiltInPuzzles];
  }, [customPuzzles, shuffledLivePuzzles, shuffledBuiltInPuzzles]);

  const handleUpdatePuzzles = async (): Promise<number> => {
    if (updatingPuzzles) return 0;
    setUpdatingPuzzles(true);
    try {
      const newlyAdded = await fetchFreshPuzzlesSilently(allPuzzles);
      if (newlyAdded.length > 0) {
        setImportedLivePuzzles((prev) => {
          const merged = [...newlyAdded, ...prev];
          saveImportedLivePuzzles(merged);
          return merged;
        });
      }
      setShuffleVersion((v) => v + 1);
      setCurrentPuzzleIdx(0);
      return newlyAdded.length;
    } finally {
      setUpdatingPuzzles(false);
    }
  };

  const solvedIds = useMemo(() => {
    const set = new Set<string>();
    for (const h of attempts) {
      if (h.solved) set.add(h.puzzleId);
    }
    return set;
  }, [attempts]);

  const currentPuzzle = allPuzzles[currentPuzzleIdx] || allPuzzles[0];

  const statsForArena: UserStats = useMemo(() => {
    if (!profile) {
      return {
        rating: 1400,
        peakRating: 1400,
        puzzlesAttempted: 0,
        puzzlesSolved: 0,
        brilliantMovesFound: 0,
        currentStreak: 0,
        bestStreak: 0,
        totalTimeSeconds: 0,
        history: [],
      };
    }
    return {
      rating: profile.rating,
      peakRating: profile.peakRating,
      puzzlesAttempted: profile.puzzlesAttempted,
      puzzlesSolved: profile.puzzlesSolved,
      brilliantMovesFound: profile.brilliantMovesFound,
      currentStreak: profile.currentStreak,
      bestStreak: profile.bestStreak,
      totalTimeSeconds: profile.totalTimeSeconds,
      history: attempts,
    };
  }, [profile, attempts]);

  const userIsAdmin = isAdminEmail(firebaseUser?.email);

  useEffect(() => {
    if (!userIsAdmin || !profile?.uid) {
      setAntiCheatAlerts([]);
      return;
    }
    const unsub = subscribeAntiCheatAlerts(
      (alerts) => setAntiCheatAlerts(alerts),
      () => {}
    );
    return () => unsub();
  }, [userIsAdmin, profile?.uid]);

  const unreadAlertCount = useMemo(
    () => antiCheatAlerts.filter((a) => a.status === 'unread').length,
    [antiCheatAlerts]
  );

  const handleNextPuzzle = () => {
    setActiveTab('puzzles');
    setCurrentPuzzleIdx((prev) => {
      for (let offset = 1; offset <= allPuzzles.length; offset++) {
        const candidateIdx = (prev + offset) % allPuzzles.length;
        if (!solvedIds.has(allPuzzles[candidateIdx].id)) {
          return candidateIdx;
        }
      }
      return (prev + 1) % allPuzzles.length;
    });
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleSelectPuzzleById = (puzzleId: string) => {
    const idx = allPuzzles.findIndex((p) => p.id === puzzleId);
    if (idx !== -1) {
      setCurrentPuzzleIdx(idx);
      setActiveTab('puzzles');
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    }
  };

  const handleCompletePuzzle = (
    puzzle: Puzzle,
    outcome: {
      solved: boolean;
      firstTryBrilliant: boolean;
      mistakesCount: number;
      hintsUsed: number;
      timeSeconds: number;
    }
  ): number => {
    if (!profile) return 0;
    const ratingDelta = calculateEloDelta(
      profile.rating,
      puzzle.rating,
      outcome.solved,
      outcome.mistakesCount,
      outcome.hintsUsed
    );
    const nextRating = Math.max(800, Math.min(3500, profile.rating + ratingDelta));
    const nextStreak =
      outcome.solved && outcome.mistakesCount === 0
        ? profile.currentStreak + 1
        : outcome.solved
        ? profile.currentStreak
        : 0;
    const optimisticAttempt: PuzzleAttemptRecord = {
      id: `local_${Date.now()}`,
      puzzleId: puzzle.id,
      puzzleTitleAr: puzzle.titleAr,
      puzzleTitleEn: puzzle.titleEn,
      theme: puzzle.theme,
      puzzleRating: puzzle.rating,
      solved: outcome.solved,
      firstTryBrilliant: outcome.firstTryBrilliant,
      mistakesCount: outcome.mistakesCount,
      hintsUsed: outcome.hintsUsed,
      timeSeconds: Math.max(1, Math.round(outcome.timeSeconds)),
      ratingDelta,
      ratingAfter: nextRating,
      sacrificedPiece: puzzle.sacrificedPiece,
      timestamp: Date.now(),
    };

    const snapshotProfile = profile;
    const todayStr = getTodayDateStr();
    const baseDailyCount =
      profile.dailyPuzzlesDate === todayStr ? profile.dailyPuzzlesCount : 0;
    const nextDailyCount = outcome.solved ? baseDailyCount + 1 : baseDailyCount;
    const nextBestDaily = Math.max(profile.bestDailyPuzzles, nextDailyCount);

    setProfile({
      ...profile,
      rating: nextRating,
      peakRating: Math.max(profile.peakRating, nextRating),
      level: getPlayerRank(nextRating).level,
      skillTier: getSkillTierFromElo(nextRating),
      puzzlesAttempted: profile.puzzlesAttempted + 1,
      puzzlesSolved: profile.puzzlesSolved + (outcome.solved ? 1 : 0),
      brilliantMovesFound: profile.brilliantMovesFound + (outcome.firstTryBrilliant ? 1 : 0),
      currentStreak: nextStreak,
      bestStreak: Math.max(profile.bestStreak, nextStreak),
      dailyPuzzlesCount: nextDailyCount,
      dailyPuzzlesDate: todayStr,
      bestDailyPuzzles: nextBestDaily,
      totalTimeSeconds: profile.totalTimeSeconds + optimisticAttempt.timeSeconds,
    });
    setAttempts((prev) => [optimisticAttempt, ...prev]);

    void recordMemberPuzzleAttempt(snapshotProfile, puzzle, outcome).then((res) => {
      setProfile(res.updatedProfile);
      setAttempts((prev) => [res.attempt, ...prev.filter((a) => a.id !== optimisticAttempt.id)]);
    });

    return ratingDelta;
  };

  const handleSaveProfile = async (updates: {
    displayName: string;
    avatarUrl: string;
    customAvatarDataUrl?: string;
    country: string;
    bio: string;
    favoriteOpening: string;
  }) => {
    if (!profile) return;
    const updated = await updateMemberProfile(profile, updates);
    setProfile(updated);
  };

  const handleConfirmOnboardingTier = async (tier: SkillTier) => {
    if (!profile) return;
    const updated = await selectInitialSkillTier(profile, tier);
    setProfile(updated);
  };

  const reportEngineLabAttemptDuringMatch = () => {
    if (!activeOnlineMatch || !profile) return;
    const now = Date.now();
    if (now - lastEngineLabStrikeRef.current < 3000) return;
    lastEngineLabStrikeRef.current = now;
    const reasonAr = `${profile.displayName}: محاولة فتح مختبر المحرك أثناء مباراة أون لاين نشطة`;
    const reasonEn = `${profile.displayName}: Attempted to open Engine Lab during active online match`;
    void reportOnlineAntiCheatStrike(
      activeOnlineMatch.matchId,
      profile.uid,
      lang === 'ar' ? reasonAr : reasonEn,
      {
        violatorName: profile.displayName,
        violatorEmail: profile.email,
        reasonAr,
        reasonEn,
        source: 'attempt_engine_lab',
      }
    );
  };

  const handleSelectTab = (tab: AppTab) => {
    if (tab === 'engine' && activeOnlineMatch) {
      setAntiCheatLockNotice(true);
      reportEngineLabAttemptDuringMatch();
      return;
    }
    setAntiCheatLockNotice(false);
    setActiveTab(tab);
  };

  const handleOpenInEngineLab = (fen: string) => {
    if (activeOnlineMatch) {
      setAntiCheatLockNotice(true);
      reportEngineLabAttemptDuringMatch();
      setActiveTab('play');
      return;
    }
    setAntiCheatLockNotice(false);
    setEngineLabFen(fen);
    setActiveTab('engine');
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleChallengeFromCommunity = (member: {
    uid: string;
    displayName: string;
    avatarUrl?: string;
    rating?: number;
  }) => {
    setPendingChallengeMember(member);
    setActiveTab('play');
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleWatchMatch = (puzzleId: string) => {
    setReplayPuzzleId(puzzleId);
    setActiveTab('replay');
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleSignOut = () => {
    setShowSignOutConfirm(true);
  };

  const confirmSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut(auth);
      setShowSignOutConfirm(false);
    } finally {
      setSigningOut(false);
    }
  };

  const replayPuzzle = useMemo(
    () => allPuzzles.find((p) => p.id === replayPuzzleId) || allPuzzles[0],
    [allPuzzles, replayPuzzleId]
  );

  // Loading Screen while Auth/Profile initializes
  if (!authReady || (firebaseUser && loadingProfile && !profile)) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex flex-col items-center justify-center gap-3 p-6">
        <Loader2 className="w-8 h-8 animate-spin text-[#1BA6B8]" />
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {lang === 'ar' ? 'جاري تحميل حسابك وبياناتك...' : 'Loading your member workspace...'}
        </p>
      </div>
    );
  }

  // Gmail-Only Entry Gate
  if (!firebaseUser || !profile) {
    return (
      <GmailAuthGate
        lang={lang}
        darkMode={darkMode}
        externalError={authGateError}
        onRetryConnection={
          firebaseUser ? () => loadMemberWorkspace(firebaseUser) : undefined
        }
        onToggleLang={() => setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
      />
    );
  }

  // Suspended Member Gate
  if (profile.status === 'suspended' && !userIsAdmin) {
    return (
      <div className="min-h-screen overflow-x-clip bg-[#F8FAFC] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#111827] border border-rose-500/30 p-5 sm:p-7 text-center space-y-4">
          <Ban className="w-10 h-10 text-rose-500 mx-auto" />
          <h1 className="text-lg font-bold">
            {lang === 'ar' ? 'الحساب موقوف مؤقتاً من الإدارة' : 'Account Temporarily Suspended'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {lang === 'ar'
              ? 'يرجى التواصل مع إدارة التطبيق لإعادة تفعيل حسابك.'
              : 'Please contact an administrator to reactivate your member access.'}
          </p>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-slate-900 dark:bg-slate-800 text-white cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{lang === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}</span>
          </button>
        </div>
        <SignOutConfirmModal
          open={showSignOutConfirm}
          lang={lang}
          loading={signingOut}
          onCancel={() => setShowSignOutConfirm(false)}
          onConfirm={confirmSignOut}
        />
      </div>
    );
  }

  const navItems: { id: Exclude<AppTab, 'replay'>; label: string }[] = [
    { id: 'puzzles', label: copy.navPuzzles },
    { id: 'play', label: lang === 'ar' ? 'العب أون لاين' : 'Play Online' },
    { id: 'honor', label: lang === 'ar' ? 'لوحة الشرف' : 'Honor Roll' },
    { id: 'social', label: lang === 'ar' ? 'المجتمع والشات' : 'Social & Chat' },
    { id: 'engine', label: copy.navEngine },
    { id: 'dashboard', label: lang === 'ar' ? 'لوحة العضو' : 'Member Hub' },
    { id: 'archive', label: copy.navArchive },
    ...(userIsAdmin
      ? [{ id: 'admin' as const, label: lang === 'ar' ? 'لوحة الأدمن' : 'Admin' }]
      : []),
  ];

  const isBoardWorkspace =
    activeTab === 'puzzles' || activeTab === 'play' || activeTab === 'engine' || activeTab === 'replay';
  const isReplayTab = activeTab === 'replay';
  const announcementText = lang === 'ar' ? appConfig.announcementAr : appConfig.announcementEn;
  const memberRank = getPlayerRank(profile.rating);
  const memberTierMeta = SKILL_TIER_META[profile.skillTier || 'intermediate'];

  return (
    <div className="min-h-screen overflow-x-clip bg-[#F8FAFC] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-[#F8FAFC]/90 dark:bg-[#0B0F17]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="w-full px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleSelectTab('puzzles')}
            className="min-w-0 inline-flex items-center gap-1.5 sm:gap-2 font-display text-sm sm:text-lg xl:text-xl font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap cursor-pointer"
          >
            <BrandLogo size="sm" />
            <span className="truncate max-w-[140px] sm:max-w-none">Make Brilliant</span>
          </button>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="hidden lg:flex items-center gap-3 xl:gap-5" aria-label="Primary Navigation">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              const isLockedEngine = item.id === 'engine' && Boolean(activeOnlineMatch);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTab(item.id)}
                  className={`relative py-2 text-xs xl:text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer flex items-center gap-1.5 ${
                    isActive
                      ? 'text-[#0E7490] dark:text-[#22D3EE]'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {item.id === 'admin' && <Shield className="w-3.5 h-3.5 text-amber-500" />}
                  {item.id === 'honor' && <Crown className="w-3.5 h-3.5 text-amber-500" />}
                  {isLockedEngine && <Lock className="w-3 h-3 text-rose-500" />}
                  <span>{item.label}</span>
                  {item.id === 'admin' && unreadAlertCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-md bg-rose-600 text-white text-[10px] font-bold font-mono-tabular">
                      {unreadAlertCount}
                    </span>
                  )}
                  {item.id === 'play' && activeOnlineMatch && (
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  )}
                  {isActive && (
                    <span className="absolute inset-x-0 -bottom-[13px] h-0.5 bg-[#1BA6B8]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Install App + Primary Action */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton lang={lang} variant="header" />
            <button
              type="button"
              onClick={handleNextPuzzle}
              className="px-2.5 sm:px-3.5 py-1.5 min-h-[34px] rounded-lg text-[11px] sm:text-xs xl:text-sm font-semibold bg-[#1BA6B8] hover:bg-[#1793A4] text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copy.nextBrilliant}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile & Tablet Compact Nav */}
      <div className="lg:hidden border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-3 sm:px-4 py-1.5 flex items-center justify-start sm:justify-center gap-1.5 sm:gap-2 overflow-x-auto">
        {navItems.map((item) => {
          const isLockedEngine = item.id === 'engine' && Boolean(activeOnlineMatch);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectTab(item.id)}
              className={`px-3 py-1.5 min-h-[36px] rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1 ${
                activeTab === item.id
                  ? 'bg-[#1BA6B8]/15 text-[#0E7490] dark:text-[#22D3EE]'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {item.id === 'admin' && <Shield className="w-3 h-3 text-amber-500" />}
              {item.id === 'honor' && <Crown className="w-3 h-3 text-amber-500" />}
              {isLockedEngine && <Lock className="w-3 h-3 text-rose-500" />}
              <span>{item.label}</span>
              {item.id === 'admin' && unreadAlertCount > 0 && (
                <span className="px-1 rounded bg-rose-600 text-white text-[10px] font-bold font-mono-tabular">
                  {unreadAlertCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Main Workspace */}
      <main
        className={`flex-1 w-full mx-auto px-3 sm:px-5 ${
          isReplayTab
            ? 'max-w-[1680px] py-1.5'
            : isBoardWorkspace
            ? 'max-w-[1680px] py-2.5 space-y-2.5'
            : 'max-w-[1360px] py-5 space-y-5'
        }`}
      >
        {/* Workspace Utility Toolbar (hidden during Match Replay so board opens immediately full-screen) */}
        {!isReplayTab && (
          <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-slate-200/80 dark:border-slate-800/80">
            {/* Member Identity + Metrics */}
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
              <button
                type="button"
                onClick={() => setActiveTab('dashboard')}
                className="inline-flex items-center gap-2 hover:text-[#1BA6B8] transition-colors cursor-pointer"
              >
                <MemberAvatar
                  name={profile.displayName}
                  avatarUrl={profile.avatarUrl}
                  customAvatarDataUrl={profile.customAvatarDataUrl}
                  size="xs"
                />
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  {profile.displayName}
                </span>
              </button>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {lang === 'ar' ? memberTierMeta.labelAr : memberTierMeta.labelEn}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular font-semibold text-[#0E7490] dark:text-[#22D3EE]">
                L{memberRank.level}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                {profile.rating} Elo
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                {profile.puzzlesSolved}/{allPuzzles.length} {copy.solvedLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular text-[#0E7490] dark:text-[#22D3EE] font-semibold">
                {profile.brilliantMovesFound} !!
              </span>
            </div>

            {/* Preferences & Sign Out Controls */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-200/70 dark:bg-[#111827] border border-slate-200 dark:border-slate-800">
                {(
                  [
                    { id: 'emerald', label: lang === 'ar' ? 'أخضر كلاسيكي' : 'Green' },
                    { id: 'walnut', label: lang === 'ar' ? 'خشبي' : 'Wood' },
                    { id: 'slate', label: lang === 'ar' ? 'رمادي' : 'Slate' },
                  ] as const
                ).map((themeOpt) => (
                  <button
                    key={themeOpt.id}
                    type="button"
                    onClick={() => setBoardTheme(themeOpt.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      boardTheme === themeOpt.id
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {themeOpt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                title={muted ? copy.soundOff : copy.soundOn}
                aria-label={muted ? copy.soundOff : copy.soundOn}
                className="p-2 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-400 transition-colors cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                title={darkMode ? 'Light Mode' : 'Dark Mode'}
                aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                className="p-2 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-400 transition-colors cursor-pointer"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => void handleUpdatePuzzles()}
                disabled={updatingPuzzles}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#1BA6B8] hover:text-[#0E7490] dark:hover:text-[#22D3EE] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${updatingPuzzles ? 'animate-spin' : ''}`} />
                <span>{lang === 'ar' ? 'تحديث الألغاز' : 'Update Puzzles'}</span>
              </button>

              <button
                type="button"
                onClick={() => setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-slate-400 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'EN' : 'AR'}</span>
              </button>

              <button
                type="button"
                onClick={handleSignOut}
                title={lang === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}
                aria-label={lang === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}
                className="p-2 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-rose-500 hover:border-rose-500/40 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Admin Live Announcement Banner */}
        {!isReplayTab && announcementText && (
          <div className="rounded-xl bg-[#1BA6B8]/12 border border-[#1BA6B8]/30 px-4 py-2 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-[#0E7490] dark:text-[#22D3EE] font-medium">
              <Megaphone className="w-4 h-4 shrink-0" />
              <span>{announcementText}</span>
            </div>
            {appConfig.featuredPuzzleId && (
              <button
                type="button"
                onClick={() => handleSelectPuzzleById(appConfig.featuredPuzzleId)}
                className="px-2.5 py-1 rounded-md bg-[#1BA6B8] text-white font-semibold text-[11px] shrink-0 cursor-pointer whitespace-nowrap"
              >
                {lang === 'ar' ? 'العب لغز اليوم' : 'Play Featured'}
              </button>
            )}
          </div>
        )}

        {/* Anti-Cheat Engine Lab Lock Banner */}
        {!isReplayTab && antiCheatLockNotice && activeOnlineMatch && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-200 font-semibold">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0 text-rose-500" />
              <span>
                {lang === 'ar'
                  ? 'حماية اللعب النظيف: مختبر المحرك مغلق تلقائياً أثناء وجود مباراة أون لاين نشطة.'
                  : 'Fair-Play Shield: Engine Lab is locked while your online match is in progress.'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setAntiCheatLockNotice(false);
                setActiveTab('play');
              }}
              className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
            >
              {lang === 'ar' ? 'العودة للمباراة' : 'Return to Match'}
            </button>
          </div>
        )}

        {/* Skill Calibration Notice Banner */}
        {!isReplayTab && calibrationBanner && (
          <div className="rounded-xl bg-amber-500/15 border border-amber-500/40 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-800 dark:text-amber-200 font-semibold">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 text-amber-500" />
              <span>{calibrationBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setCalibrationBanner(null)}
              aria-label="Dismiss"
              className="p-1 rounded-md hover:bg-amber-500/20 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Active View */}
        {activeTab === 'puzzles' && (
          <PuzzleArena
            key={currentPuzzle.id}
            puzzle={currentPuzzle}
            stats={statsForArena}
            lang={lang}
            boardTheme={boardTheme}
            engineProfile={engineProfile}
            solvedIds={solvedIds}
            onChangeEngineProfile={setEngineProfile}
            onCompletePuzzle={handleCompletePuzzle}
            onNextPuzzle={handleNextPuzzle}
            onOpenInEngineLab={handleOpenInEngineLab}
            onWatchMatch={handleWatchMatch}
          />
        )}

        {activeTab === 'play' && (
          <PlayArena
            profile={profile}
            lang={lang}
            boardTheme={boardTheme}
            targetOpponent={pendingChallengeMember}
            onClearTargetOpponent={() => setPendingChallengeMember(null)}
            onOpenInEngineLab={handleOpenInEngineLab}
            onActiveMatchChange={setActiveOnlineMatch}
            onProfileUpdated={(updated, notice) => {
              setProfile(updated);
              if (notice) setCalibrationBanner(notice);
            }}
          />
        )}

        {activeTab === 'honor' && (
          <HonorRollBoard
            profile={profile}
            lang={lang}
            onChallengeMember={handleChallengeFromCommunity}
          />
        )}

        {activeTab === 'social' && (
          <ChessSocialHub
            profile={profile}
            userEmail={firebaseUser.email}
            lang={lang}
            boardTheme={boardTheme}
            hasActiveOnlineMatch={Boolean(activeOnlineMatch)}
            targetDmMember={pendingDmMember}
            onClearTargetDm={() => setPendingDmMember(null)}
            onOpenInEngineLab={handleOpenInEngineLab}
            onChallengeMember={handleChallengeFromCommunity}
          />
        )}

        {activeTab === 'replay' && (
          <MatchReplayView
            key={replayPuzzle.id}
            puzzle={replayPuzzle}
            lang={lang}
            boardTheme={boardTheme}
            engineProfile={engineProfile}
            onChangeEngineProfile={setEngineProfile}
            onPlayAsGm={handleSelectPuzzleById}
            onBack={() => setActiveTab('archive')}
          />
        )}

        {activeTab === 'engine' && !activeOnlineMatch && (
          <EngineLab
            initialFen={engineLabFen}
            lang={lang}
            boardTheme={boardTheme}
            engineProfile={engineProfile}
            onChangeEngineProfile={setEngineProfile}
          />
        )}

        {activeTab === 'dashboard' && (
          <MemberDashboard
            profile={profile}
            googlePhotoUrl={firebaseUser.photoURL}
            attempts={attempts}
            lang={lang}
            onSaveProfile={handleSaveProfile}
            onStartPuzzle={() => setActiveTab('puzzles')}
            onSelectPuzzleById={handleSelectPuzzleById}
          />
        )}

        {activeTab === 'archive' && (
          <SacrificeArchive
            puzzles={allPuzzles}
            solvedIds={solvedIds}
            lang={lang}
            updatingPuzzles={updatingPuzzles}
            onSelectPuzzle={handleSelectPuzzleById}
            onWatchMatch={handleWatchMatch}
            onUpdatePuzzles={handleUpdatePuzzles}
          />
        )}

        {activeTab === 'admin' && userIsAdmin && (
          <AdminDashboard
            currentAdminEmail={(firebaseUser.email || '').toLowerCase()}
            lang={lang}
            appConfig={appConfig}
            builtInPuzzleCount={PUZZLES.length}
            antiCheatAlerts={antiCheatAlerts}
            onConfigUpdated={setAppConfig}
            onCustomPuzzlesUpdated={setCustomPuzzles}
            onSelectPuzzleById={handleSelectPuzzleById}
          />
        )}
      </main>

      {!isReplayTab && (
        <footer className="px-4 py-4 border-t border-slate-200/80 dark:border-slate-800/80 text-center text-xs text-slate-500 dark:text-slate-400">
          {lang === 'ar'
            ? `جميع حقوق الملكية الفكرية محفوظة © ${new Date().getFullYear()} Mohamed Hesham`
            : `All Intellectual Property Rights Reserved © ${new Date().getFullYear()} Mohamed Hesham`}
        </footer>
      )}

      <SignOutConfirmModal
        open={showSignOutConfirm}
        lang={lang}
        loading={signingOut}
        onCancel={() => setShowSignOutConfirm(false)}
        onConfirm={confirmSignOut}
      />

      {!profile.onboardingCompleted && (
        <SkillTierOnboardingModal
          profile={profile}
          lang={lang}
          onConfirmTier={handleConfirmOnboardingTier}
        />
      )}
    </div>
  );
}

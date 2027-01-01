import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Color, PieceSymbol, Square } from 'chess.js';
import {
  AlertTriangle,
  Bot,
  Check,
  Clock,
  Copy,
  Cpu,
  Flag,
  FlaskConical,
  Handshake,
  Lightbulb,
  Loader2,
  Lock,
  MessageCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Swords,
  Trophy,
  Undo2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  AntiCheatSource,
  BoardTheme,
  FairMatchMode,
  FriendshipRecord,
  Language,
  MemberProfile,
  OnlineMatchChatMessage,
  OnlineMatchRecord,
  PublicLeaderboardEntry,
} from '../types/chess';
import {
  ENGINE_BANDS,
  ENGINE_LEVELS,
  EngineBandId,
  EngineLevelProfile,
  stockfishPlayEngine,
} from '../engine/stockfishPlayEngine';
import { audioFx } from '../engine/audioFx';
import {
  abortWaitingMatch,
  claimOnlineTimeout,
  createOnlineMatch,
  fetchMemberDirectory,
  joinOnlineMatch,
  offerOrRespondDraw,
  reportOnlineAntiCheatStrike,
  resignOnlineMatch,
  sendMatchChatMessage,
  submitOnlineMatchMove,
  subscribeFriendships,
  subscribeMatchChat,
  subscribeMyMatches,
  subscribeOpenMatches,
  subscribeSingleMatch,
} from '../services/communityService';
import { recordMatchOutcome } from '../services/firebaseService';
import { getMatchParityStatus, getSkillTierFromElo, SKILL_TIER_META } from '../utils/storage';
import { BoardArrow, ChessBoard } from './ChessBoard';
import { MemberAvatar } from './MemberAvatar';
import { copyFenSafely } from '../utils/fenUtils';

interface PlayArenaProps {
  profile: MemberProfile;
  lang: Language;
  boardTheme: BoardTheme;
  targetOpponent?: { uid: string; displayName: string; avatarUrl?: string; rating?: number } | null;
  onClearTargetOpponent: () => void;
  onOpenInEngineLab: (fen: string) => void;
  onActiveMatchChange: (match: OnlineMatchRecord | null) => void;
  onProfileUpdated: (updated: MemberProfile, calibrationNotice?: string | null) => void;
}

type ArenaMode = 'engine' | 'pvp';

const TIME_CONTROLS = [
  { id: '3_2', label: '3+2', seconds: 180, increment: 2 },
  { id: '5_3', label: '5+3', seconds: 300, increment: 3 },
  { id: '10_5', label: '10+5', seconds: 600, increment: 5 },
];

function formatClock(ms: number): string {
  const safe = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

const DEFAULT_PARITY_DIFF = 300;
export const PlayArena: React.FC<PlayArenaProps> = ({
  profile,
  lang,
  boardTheme,
  targetOpponent,
  onClearTargetOpponent,
  onOpenInEngineLab,
  onActiveMatchChange,
  onProfileUpdated,
}) => {
  const INITIAL_FEN = useMemo(() => new Chess().fen(), []);
  const [mode, setMode] = useState<ArenaMode>(targetOpponent ? 'pvp' : 'engine');

  // ---------- Play vs Engine State ----------
  const [selectedBand, setSelectedBand] = useState<EngineBandId>(() =>
    profile.skillTier === 'beginner'
      ? 'beginner'
      : profile.skillTier === 'professional'
      ? 'master'
      : 'intermediate'
  );
  const [selectedElo, setSelectedElo] = useState<number>(() =>
    profile.skillTier === 'beginner'
      ? 700
      : profile.skillTier === 'professional'
      ? 1750
      : 1100
  );
  const [engineSideChoice, setEngineSideChoice] = useState<'w' | 'b' | 'random'>('w');
  const [playerColor, setPlayerColor] = useState<Color>('w');
  const [engineOrientation, setEngineOrientation] = useState<Color>('w');
  const [engineFen, setEngineFen] = useState<string>(INITIAL_FEN);
  const [engineHistoryFens, setEngineHistoryFens] = useState<string[]>([]);
  const [engineMoves, setEngineMoves] = useState<string[]>([]);
  const [engineLastMove, setEngineLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [engineThinking, setEngineThinking] = useState(false);
  const [engineTimeIdx, setEngineTimeIdx] = useState<number>(1); // 5+3 default, -1 unlimited
  const [engWhiteMs, setEngWhiteMs] = useState<number>(300000);
  const [engBlackMs, setEngBlackMs] = useState<number>(300000);
  const [engStarted, setEngStarted] = useState(false);
  const [engResigned, setEngResigned] = useState<Color | null>(null);
  const [engTimeoutWinner, setEngTimeoutWinner] = useState<Color | null>(null);
  const [engGameSeq, setEngGameSeq] = useState<number>(1);
  const [engUsedAssist, setEngUsedAssist] = useState<boolean>(false);
  const [hintMove, setHintMove] = useState<{ from: Square; to: Square; san: string } | null>(null);
  const [hintLoading, setHintLoading] = useState(false);
  const [copiedEngineFen, setCopiedEngineFen] = useState(false);
  const [matchResultBanner, setMatchResultBanner] = useState<string | null>(null);
  const engineFenRef = useRef(engineFen);
  engineFenRef.current = engineFen;
  const recordedEngineGamesRef = useRef<Set<number>>(new Set());
  const recordedPvpMatchesRef = useRef<Set<string>>(new Set());

  const activeEngineLevel: EngineLevelProfile = useMemo(
    () => ENGINE_LEVELS.find((l) => l.elo === selectedElo) || ENGINE_LEVELS[5],
    [selectedElo]
  );

  const activeBandMeta = useMemo(
    () => ENGINE_BANDS.find((b) => b.id === selectedBand) || ENGINE_BANDS[1],
    [selectedBand]
  );

  const bandLevels = useMemo(
    () => ENGINE_LEVELS.filter((l) => l.band === selectedBand),
    [selectedBand]
  );

  // ---------- Online PvP State ----------
  const [openMatches, setOpenMatches] = useState<OnlineMatchRecord[]>([]);
  const [myMatches, setMyMatches] = useState<OnlineMatchRecord[]>([]);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [liveMatch, setLiveMatch] = useState<OnlineMatchRecord | null>(null);
  const [directory, setDirectory] = useState<PublicLeaderboardEntry[]>([]);
  const [friendships, setFriendships] = useState<FriendshipRecord[]>([]);
  const [pvpTimeIdx, setPvpTimeIdx] = useState<number>(1);
  const [pvpColorChoice, setPvpColorChoice] = useState<'w' | 'b' | 'random'>('random');
  const [pvpFairMode, setPvpFairMode] = useState<FairMatchMode>('balanced');
  const [pvpMaxEloDiff, setPvpMaxEloDiff] = useState<number>(DEFAULT_PARITY_DIFF);
  const [selectedOpponentUid, setSelectedOpponentUid] = useState<string>(targetOpponent?.uid || '');
  const [pvpBusy, setPvpBusy] = useState(false);
  const [pvpError, setPvpError] = useState<string | null>(null);
  const [antiCheatToast, setAntiCheatToast] = useState<string | null>(null);
  const [clockNowMs, setClockNowMs] = useState<number>(() => Date.now());
  const [matchChatMessages, setMatchChatMessages] = useState<OnlineMatchChatMessage[]>([]);
  const [matchChatText, setMatchChatText] = useState('');
  const [sendingMatchChat, setSendingMatchChat] = useState(false);
  const matchChatScrollRef = useRef<HTMLDivElement | null>(null);
  const prevPvpMoveCountRef = useRef<number>(0);
  const lastStrikeAtRef = useRef<number>(0);

  useEffect(() => {
    if (targetOpponent) {
      setMode('pvp');
      setSelectedOpponentUid(targetOpponent.uid);
    }
  }, [targetOpponent]);

  // Load directory + friendships for targeted fair-play challenges
  useEffect(() => {
    void fetchMemberDirectory()
      .then((list) => setDirectory(list.filter((m) => m.ownerUid !== profile.uid)))
      .catch(() => {});
    const unsubFriends = subscribeFriendships(
      profile.uid,
      (list) => setFriendships(list.filter((f) => f.status === 'accepted')),
      () => {}
    );
    return () => unsubFriends();
  }, [profile.uid]);

  // Subscribe to open lobby and user matches
  useEffect(() => {
    const unsubOpen = subscribeOpenMatches(
      (list) => setOpenMatches(list),
      () => {}
    );
    const unsubMine = subscribeMyMatches(
      profile.uid,
      (list) => {
        setMyMatches(list);
        const active = list.find((m) => m.status === 'active');
        if (active) {
          setSelectedMatchId((prev) => prev || active.matchId);
        }
      },
      () => {}
    );
    return () => {
      unsubOpen();
      unsubMine();
    };
  }, [profile.uid]);

  // Subscribe to currently selected PvP match
  useEffect(() => {
    if (!selectedMatchId) {
      setLiveMatch(null);
      return;
    }
    const unsub = subscribeSingleMatch(
      selectedMatchId,
      (match) => {
        setLiveMatch(match);
        if (match && match.pgnMoves.length > prevPvpMoveCountRef.current) {
          try {
            const g = new Chess(match.fen);
            if (g.inCheck()) audioFx.playCheck();
            else audioFx.playMove();
          } catch {
            audioFx.playMove();
          }
        }
        prevPvpMoveCountRef.current = match ? match.pgnMoves.length : 0;
      },
      () => {}
    );
    return () => unsub();
  }, [selectedMatchId]);

  // Notify App.tsx whenever an active PvP match exists (for Engine Lab Fair-Play lock)
  const activePvpMatch = useMemo(
    () => myMatches.find((m) => m.status === 'active') || null,
    [myMatches]
  );

  useEffect(() => {
    onActiveMatchChange(activePvpMatch);
    if (activePvpMatch && mode === 'engine') {
      setMode('pvp');
    }
  }, [activePvpMatch, mode, onActiveMatchChange]);

  const isLiveMatchParticipant = Boolean(
    liveMatch && (liveMatch.whiteUid === profile.uid || liveMatch.blackUid === profile.uid)
  );

  // Subscribe to private in-match chat strictly between the two players
  useEffect(() => {
    if (!liveMatch || !isLiveMatchParticipant) {
      setMatchChatMessages([]);
      return;
    }
    const unsub = subscribeMatchChat(
      liveMatch.matchId,
      (msgs) => setMatchChatMessages(msgs),
      () => {}
    );
    return () => unsub();
  }, [liveMatch?.matchId, isLiveMatchParticipant]);

  useEffect(() => {
    if (!matchChatScrollRef.current) return;
    matchChatScrollRef.current.scrollTop = matchChatScrollRef.current.scrollHeight;
  }, [matchChatMessages]);

  // Live clock tick for PvP
  useEffect(() => {
    if (!liveMatch || liveMatch.status !== 'active') return;
    const timer = window.setInterval(() => setClockNowMs(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [liveMatch]);

  const triggerFairPlayViolation = (
    source: AntiCheatSource,
    reasonAr: string,
    reasonEn: string
  ) => {
    if (!activePvpMatch || activePvpMatch.status !== 'active') return;
    const now = Date.now();
    if (now - lastStrikeAtRef.current < 3000) return;
    lastStrikeAtRef.current = now;

    const fullReasonAr = `${profile.displayName}: ${reasonAr}`;
    const fullReasonEn = `${profile.displayName}: ${reasonEn}`;
    const notice = lang === 'ar' ? fullReasonAr : fullReasonEn;

    void reportOnlineAntiCheatStrike(activePvpMatch.matchId, profile.uid, notice, {
      violatorName: profile.displayName,
      violatorEmail: profile.email,
      reasonAr: fullReasonAr,
      reasonEn: fullReasonEn,
      source,
    }).then((res) => {
      if (res.forfeited) {
        setAntiCheatToast(
          lang === 'ar'
            ? 'تم إنهاء المباراة تلقائياً لمخالفة قواعد اللعب النظيف وتم إرسال تقرير للأدمن.'
            : 'Match forfeited automatically by Fair-Play Shield and reported to the admin.'
        );
      } else if (res.flags > 0) {
        setAntiCheatToast(
          lang === 'ar'
            ? `تنبيه اللعب النظيف (${res.flags}/3): ${reasonAr} — تم إرسال إشعار فوري للأدمن.`
            : `Fair-Play Warning (${res.flags}/3): ${reasonEn} — Admin has been notified.`
        );
      }
    });
  };

  // Anti-Cheat Shield: Tab switch, window blur, copy shortcut & DevTools monitoring during active PvP match
  useEffect(() => {
    if (!activePvpMatch || activePvpMatch.status !== 'active') return;

    const handleVisibility = () => {
      if (document.hidden) {
        triggerFairPlayViolation(
          'tab_switch',
          'تم رصد مغادرة تبويب المباراة أثناء اللعب المباشر',
          'Tab switch detected during live match'
        );
      }
    };

    const handleBlur = () => {
      triggerFairPlayViolation(
        'window_blur',
        'تم رصد فقدان تركيز نافذة المباراة أو فتح تطبيق خارجي',
        'Window focus loss detected during live match'
      );
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === 'c') {
        const activeEl = document.activeElement as HTMLElement | null;
        const inChatInput = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA');
        if (!inChatInput) {
          e.preventDefault();
          triggerFairPlayViolation(
            'attempt_copy_fen',
            'محاولة نسخ الرقعة أو FEN أثناء مباراة أون لاين نشطة',
            'Attempted to copy board/FEN during active online match'
          );
        }
      } else if (
        e.key === 'F12' ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && (key === 'i' || key === 'j' || key === 'c'))
      ) {
        e.preventDefault();
        triggerFairPlayViolation(
          'attempt_devtools',
          'محاولة فتح أدوات المطور أثناء مباراة أون لاين نشطة',
          'Attempted to open developer tools during active online match'
        );
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activePvpMatch, lang, profile.displayName, profile.email, profile.uid]);

  const handleSendMatchChat = async (e: React.FormEvent, quickText?: string) => {
    e.preventDefault();
    if (!liveMatch || !isLiveMatchParticipant) return;
    const content = (quickText ?? matchChatText).trim();
    if (!content || sendingMatchChat) return;
    setSendingMatchChat(true);
    try {
      await sendMatchChatMessage(liveMatch.matchId, profile, content);
      if (!quickText) setMatchChatText('');
    } catch (err) {
      setPvpError(err instanceof Error ? err.message : 'Failed to send match message');
    } finally {
      setSendingMatchChat(false);
    }
  };

  // ---------- Play vs Engine Computed & Effects ----------
  const engineGame = useMemo(() => new Chess(engineFen), [engineFen]);
  const engineTurn = engineGame.turn();
  const engineStatusInfo = useMemo(() => {
    if (engResigned) {
      const playerWon = engResigned !== playerColor;
      return {
        over: true,
        won: playerWon,
        draw: false,
        text:
          engResigned === playerColor
            ? lang === 'ar'
              ? 'استسلمت — فاز المحرك'
              : 'You resigned — Engine wins'
            : lang === 'ar'
            ? 'استسلم المحرك — فزت!'
            : 'Engine resigned — You win!',
      };
    }
    if (engTimeoutWinner) {
      const playerWon = engTimeoutWinner === playerColor;
      return {
        over: true,
        won: playerWon,
        draw: false,
        text:
          engTimeoutWinner === playerColor
            ? lang === 'ar'
              ? 'انتهى وقت المحرك — فزت!'
              : 'Engine flagged — You win!'
            : lang === 'ar'
            ? 'انتهى وقتك — فاز المحرك'
            : 'Time expired — Engine wins',
      };
    }
    if (engineGame.isCheckmate()) {
      const winner = engineTurn === 'w' ? 'b' : 'w';
      const playerWon = winner === playerColor;
      return {
        over: true,
        won: playerWon,
        draw: false,
        text:
          winner === playerColor
            ? lang === 'ar'
              ? 'كش مات! تهانينا بالفوز على المحرك!'
              : 'Checkmate! You defeated the engine!'
            : lang === 'ar'
            ? 'كش مات — فاز المحرك'
            : 'Checkmate — Engine wins',
      };
    }
    if (engineGame.isStalemate() || engineGame.isDraw() || engineGame.isThreefoldRepetition() || engineGame.isInsufficientMaterial()) {
      return {
        over: true,
        won: false,
        draw: true,
        text: lang === 'ar' ? 'تعادل!' : 'Draw!',
      };
    }
    return { over: false, won: false, draw: false, text: '' };
  }, [engineGame, engineTurn, engResigned, engTimeoutWinner, playerColor, lang]);

  // Record Engine Match Outcome (Elo, Win Streak & First-Match Calibration)
  useEffect(() => {
    if (!engineStatusInfo.over) return;
    if (recordedEngineGamesRef.current.has(engGameSeq)) return;
    // Ignore resignations with zero/one moves unless already played meaningfully
    if (engResigned === playerColor && engineMoves.length === 0) return;

    recordedEngineGamesRef.current.add(engGameSeq);
    const isLoss = !engineStatusInfo.won && !engineStatusInfo.draw;
    const isFirstMatchLoss = profile.matchesPlayed === 0 && isLoss;
    const ranked = !engUsedAssist || isFirstMatchLoss;

    void recordMatchOutcome(profile, {
      won: engineStatusInfo.won,
      draw: engineStatusInfo.draw,
      opponentRating: activeEngineLevel.elo,
      isOnlinePvp: false,
      ranked,
    }).then((res) => {
      let calibrationMsg: string | null = null;
      if (res.calibratedFromTier && res.calibratedToTier) {
        const fromLabel = SKILL_TIER_META[res.calibratedFromTier][lang === 'ar' ? 'labelAr' : 'labelEn'];
        const toLabel = SKILL_TIER_META[res.calibratedToTier][lang === 'ar' ? 'labelAr' : 'labelEn'];
        calibrationMsg =
          lang === 'ar'
            ? `تم تعديل مستواك تلقائياً من «${fromLabel}» إلى «${toLabel}» (${res.updatedProfile.rating} Elo) بعد خسارة أول مباراة.`
            : `Your tier calibrated automatically from ${fromLabel} to ${toLabel} (${res.updatedProfile.rating} Elo) after your first-match loss.`;
      } else if (res.ratingDelta !== 0) {
        calibrationMsg =
          lang === 'ar'
            ? `تحديث التصنيف: ${res.ratingDelta > 0 ? `+${res.ratingDelta}` : res.ratingDelta} Elo · تصنيفك الآن ${res.updatedProfile.rating}`
            : `Rating update: ${res.ratingDelta > 0 ? `+${res.ratingDelta}` : res.ratingDelta} Elo · Now ${res.updatedProfile.rating}`;
      }
      if (calibrationMsg) setMatchResultBanner(calibrationMsg);
      onProfileUpdated(res.updatedProfile, res.calibratedFromTier ? calibrationMsg : null);
    });
  }, [
    engineStatusInfo,
    engGameSeq,
    engResigned,
    playerColor,
    engineMoves.length,
    engUsedAssist,
    activeEngineLevel.elo,
    profile,
    lang,
    onProfileUpdated,
  ]);

  // Engine Countdown Clock
  useEffect(() => {
    if (mode !== 'engine' || !engStarted || engineStatusInfo.over || engineTimeIdx < 0) return;
    const id = window.setInterval(() => {
      if (engineTurn === 'w') {
        setEngWhiteMs((prev) => {
          if (prev <= 250) {
            setEngTimeoutWinner('b');
            return 0;
          }
          return prev - 250;
        });
      } else {
        setEngBlackMs((prev) => {
          if (prev <= 250) {
            setEngTimeoutWinner('w');
            return 0;
          }
          return prev - 250;
        });
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [mode, engStarted, engineStatusInfo.over, engineTimeIdx, engineTurn]);

  // Trigger Real Stockfish Engine Move when it's engine's turn
  useEffect(() => {
    if (mode !== 'engine' || engineStatusInfo.over) return;
    if (engineTurn === playerColor) return;

    let cancelled = false;
    setEngineThinking(true);

    const thinkDelay = activeEngineLevel.elo <= 700 ? 220 : 120;
    const timer = window.setTimeout(() => {
      void stockfishPlayEngine.chooseMove(engineFen, activeEngineLevel).then((chosenUci) => {
        if (cancelled) return;

        const g = new Chess(engineFen);
        const legal = g.moves({ verbose: true });
        if (legal.length === 0) {
          setEngineThinking(false);
          return;
        }

        let played = null;
        if (chosenUci && chosenUci.length >= 4) {
          try {
            played = g.move({
              from: chosenUci.slice(0, 2) as Square,
              to: chosenUci.slice(2, 4) as Square,
              promotion: (chosenUci.length > 4 ? chosenUci.slice(4, 5) : 'q') as PieceSymbol,
            });
          } catch {
            played = null;
          }
        }
        if (!played) {
          const fallback = legal[Math.floor(Math.random() * legal.length)];
          played = g.move(fallback);
        }

        if (played) {
          if (g.inCheck()) audioFx.playCheck();
          else if (played.san === 'O-O' || played.san === 'O-O-O') audioFx.playCastle();
          else if (played.captured) audioFx.playCapture();
          else audioFx.playMove();

          const incMs = engineTimeIdx >= 0 ? TIME_CONTROLS[engineTimeIdx].increment * 1000 : 0;
          if (incMs > 0) {
            if (engineTurn === 'w') setEngWhiteMs((m) => m + incMs);
            else setEngBlackMs((m) => m + incMs);
          }

          setEngineHistoryFens((prev) => [...prev, engineFen]);
          setEngineMoves((prev) => [...prev, played.san]);
          setEngineLastMove({ from: played.from, to: played.to });
          setEngineFen(g.fen());
          setEngStarted(true);
        }
        setEngineThinking(false);
      });
    }, thinkDelay);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      stockfishPlayEngine.stop();
    };
  }, [mode, engineFen, engineTurn, playerColor, activeEngineLevel, engineStatusInfo.over, engineTimeIdx]);

  const startNewEngineGame = (overrideSide?: 'w' | 'b' | 'random', overrideTimeIdx?: number) => {
    stockfishPlayEngine.stop();
    const chosenSide = overrideSide ?? engineSideChoice;
    const tIdx = overrideTimeIdx ?? engineTimeIdx;
    const actualColor: Color =
      chosenSide === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : chosenSide;
    const startMs = tIdx >= 0 ? TIME_CONTROLS[tIdx].seconds * 1000 : 0;

    setPlayerColor(actualColor);
    setEngineOrientation(actualColor);
    setEngineFen(INITIAL_FEN);
    setEngineHistoryFens([]);
    setEngineMoves([]);
    setEngineLastMove(null);
    setEngineThinking(false);
    setEngWhiteMs(startMs);
    setEngBlackMs(startMs);
    setEngStarted(false);
    setEngResigned(null);
    setEngTimeoutWinner(null);
    setEngGameSeq((s) => s + 1);
    setEngUsedAssist(false);
    setMatchResultBanner(null);
    setHintMove(null);
    setHintLoading(false);
  };

  useEffect(() => {
    setHintMove(null);
    setHintLoading(false);
  }, [engineFen]);

  const undoTargetIdx = useMemo(() => {
    for (let i = engineHistoryFens.length - 1; i >= 0; i--) {
      try {
        if (new Chess(engineHistoryFens[i]).turn() === playerColor) {
          return i;
        }
      } catch {
        // ignore invalid snapshot
      }
    }
    return -1;
  }, [engineHistoryFens, playerColor]);

  const handleEnginePlayerMove = (from: Square, to: Square, promotion?: PieceSymbol) => {
    if (engineStatusInfo.over || engineThinking || engineTurn !== playerColor) return false;
    const g = new Chess(engineFen);
    try {
      const m = g.move({ from, to, promotion: promotion || 'q' });
      if (!m) return false;
      if (g.inCheck()) audioFx.playCheck();
      else if (m.san === 'O-O' || m.san === 'O-O-O') audioFx.playCastle();
      else if (m.captured) audioFx.playCapture();
      else audioFx.playMove();

      const incMs = engineTimeIdx >= 0 ? TIME_CONTROLS[engineTimeIdx].increment * 1000 : 0;
      if (incMs > 0) {
        if (playerColor === 'w') setEngWhiteMs((t) => t + incMs);
        else setEngBlackMs((t) => t + incMs);
      }

      setHintMove(null);
      setEngineHistoryFens((prev) => [...prev, engineFen]);
      setEngineMoves((prev) => [...prev, m.san]);
      setEngineLastMove({ from: m.from, to: m.to });
      setEngineFen(g.fen());
      setEngStarted(true);
      return true;
    } catch {
      return false;
    }
  };

  const handleEngineUndo = () => {
    if (undoTargetIdx < 0) return;
    stockfishPlayEngine.stop();
    const restoredFen = engineHistoryFens[undoTargetIdx];
    setEngineHistoryFens((prev) => prev.slice(0, undoTargetIdx));
    setEngineMoves((prev) => prev.slice(0, undoTargetIdx));
    setEngineFen(restoredFen);
    setEngineLastMove(null);
    setEngineThinking(false);
    setEngResigned(null);
    setEngTimeoutWinner(null);
    setEngUsedAssist(true);
    setHintMove(null);
    setHintLoading(false);
  };

  const handleRequestEngineHint = async () => {
    if (
      mode !== 'engine' ||
      engineStatusInfo.over ||
      engineThinking ||
      hintLoading ||
      engineTurn !== playerColor
    ) {
      return;
    }
    setEngUsedAssist(true);
    const snapshotFen = engineFen;
    setHintLoading(true);
    try {
      const hintProfile: EngineLevelProfile = {
        elo: 2400,
        band: 'grandmaster',
        labelAr: 'تلميح',
        labelEn: 'Hint',
        skillLevel: 20,
        depth: 12,
        movetimeMs: 750,
        multiPv: 1,
        bestMoveProb: 1,
        maxCpDrop: 0,
      };
      const bestUci = await stockfishPlayEngine.chooseMove(snapshotFen, hintProfile);
      if (engineFenRef.current !== snapshotFen || !bestUci || bestUci.length < 4) {
        return;
      }
      const g = new Chess(snapshotFen);
      const moved = g.move({
        from: bestUci.slice(0, 2) as Square,
        to: bestUci.slice(2, 4) as Square,
        promotion: (bestUci.length > 4 ? bestUci.slice(4, 5) : 'q') as PieceSymbol,
      });
      if (moved) {
        setHintMove({ from: moved.from, to: moved.to, san: moved.san });
      }
    } catch {
      // ignore hint abort
    } finally {
      setHintLoading(false);
    }
  };

  const handleCopyEngineFen = async () => {
    const ok = await copyFenSafely(engineFen);
    if (ok) {
      setCopiedEngineFen(true);
      window.setTimeout(() => setCopiedEngineFen(false), 2000);
    }
  };

  const engineShortcutsRef = useRef({
    hint: () => {},
    undo: () => {},
    flip: () => {},
    restart: () => {},
    copyFen: () => {},
  });

  engineShortcutsRef.current = {
    hint: () => void handleRequestEngineHint(),
    undo: handleEngineUndo,
    flip: () => setEngineOrientation((o) => (o === 'w' ? 'b' : 'w')),
    restart: () => startNewEngineGame(),
    copyFen: () => void handleCopyEngineFen(),
  };

  useEffect(() => {
    if (mode !== 'engine') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.code === 'KeyH') {
        e.preventDefault();
        engineShortcutsRef.current.hint();
      } else if (e.code === 'KeyZ') {
        e.preventDefault();
        engineShortcutsRef.current.undo();
      } else if (e.code === 'KeyF') {
        e.preventDefault();
        engineShortcutsRef.current.flip();
      } else if (e.code === 'KeyR') {
        e.preventDefault();
        engineShortcutsRef.current.restart();
      } else if (e.code === 'KeyC') {
        e.preventDefault();
        engineShortcutsRef.current.copyFen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode]);

  const engineArrows: BoardArrow[] = useMemo(
    () => (hintMove ? [{ from: hintMove.from, to: hintMove.to, color: 'cyan' }] : []),
    [hintMove]
  );

  // ---------- PvP Handlers ----------
  const handleCreateChallenge = async () => {
    setPvpBusy(true);
    setPvpError(null);
    setMatchResultBanner(null);
    try {
      const tc = TIME_CONTROLS[pvpTimeIdx];
      const matchId = await createOnlineMatch(profile, {
        timeControlSeconds: tc.seconds,
        incrementSeconds: tc.increment,
        creatorColor: pvpColorChoice,
        targetOpponentUid: selectedOpponentUid,
        fairMatchMode: pvpFairMode,
        maxEloDiff: pvpFairMode === 'balanced' ? pvpMaxEloDiff : 4000,
      });
      setSelectedMatchId(matchId);
      onClearTargetOpponent();
    } catch (err) {
      setPvpError(
        err instanceof Error
          ? err.message
          : lang === 'ar'
          ? 'تعذّر إنشاء التحدي أون لاين'
          : 'Could not create online match'
      );
    } finally {
      setPvpBusy(false);
    }
  };

  const handleJoinMatch = async (matchId: string) => {
    setPvpBusy(true);
    setPvpError(null);
    setMatchResultBanner(null);
    try {
      await joinOnlineMatch(matchId, profile);
      setSelectedMatchId(matchId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.startsWith('ELO_GAP_TOO_WIDE:')) {
        const limitVal = msg.split(':')[1] || '350';
        setPvpError(
          lang === 'ar'
            ? `هذه الطاولة مخصصة لمنافسة شريفة متكافئة ضمن فارق ±${limitVal} Elo لضمان تكافؤ المستويات.`
            : `This balanced match enforces a fair rating gap of ±${limitVal} Elo.`
        );
      } else {
        setPvpError(
          msg || (lang === 'ar' ? 'تعذّر الانضمام للمباراة' : 'Could not join match')
        );
      }
    } finally {
      setPvpBusy(false);
    }
  };

  const handlePvpMove = (from: Square, to: Square, promotion?: PieceSymbol) => {
    if (!liveMatch || liveMatch.status !== 'active') return false;
    const myColor: Color | null =
      liveMatch.whiteUid === profile.uid
        ? 'w'
        : liveMatch.blackUid === profile.uid
        ? 'b'
        : null;
    if (!myColor || liveMatch.turn !== myColor) return false;

    const g = new Chess(liveMatch.fen);
    try {
      const preview = g.move({ from, to, promotion: promotion || 'q' });
      if (!preview) return false;
    } catch {
      return false;
    }

    void submitOnlineMatchMove(liveMatch.matchId, profile.uid, from, to, promotion).catch((err) => {
      setPvpError(err instanceof Error ? err.message : 'Move failed');
    });
    return true;
  };

  // Live remaining clocks for PvP
  const liveWhiteMs = useMemo(() => {
    if (!liveMatch) return 0;
    if (liveMatch.status !== 'active' || liveMatch.turn !== 'w' || liveMatch.pgnMoves.length < 2) {
      return liveMatch.whiteTimeMs;
    }
    return Math.max(0, liveMatch.whiteTimeMs - Math.max(0, clockNowMs - liveMatch.lastMoveAtMs));
  }, [liveMatch, clockNowMs]);

  const liveBlackMs = useMemo(() => {
    if (!liveMatch) return 0;
    if (liveMatch.status !== 'active' || liveMatch.turn !== 'b' || liveMatch.pgnMoves.length < 2) {
      return liveMatch.blackTimeMs;
    }
    return Math.max(0, liveMatch.blackTimeMs - Math.max(0, clockNowMs - liveMatch.lastMoveAtMs));
  }, [liveMatch, clockNowMs]);

  const pvpMyColor: Color =
    liveMatch && liveMatch.blackUid === profile.uid ? 'b' : 'w';
  const pvpLastMoveObj = useMemo(() => {
    if (!liveMatch?.lastMove || liveMatch.lastMove.length < 4) return null;
    return {
      from: liveMatch.lastMove.slice(0, 2) as Square,
      to: liveMatch.lastMove.slice(2, 4) as Square,
    };
  }, [liveMatch]);

  const renderMovePairs = (moves: string[]) => {
    const rows: { num: number; w: string; b?: string }[] = [];
    for (let i = 0; i < moves.length; i += 2) {
      rows.push({ num: Math.floor(i / 2) + 1, w: moves[i], b: moves[i + 1] });
    }
    return rows;
  };

  const visibleLobbyMatches = useMemo(() => {
    return openMatches.filter(
      (m) =>
        m.status === 'waiting' &&
        (!m.targetOpponentUid ||
          m.targetOpponentUid === profile.uid ||
          m.createdBy === profile.uid)
    );
  }, [openMatches, profile.uid]);

  const pvpEndBanner = useMemo(() => {
    if (!liveMatch || liveMatch.status !== 'finished') return null;
    if (liveMatch.winner === 'draw') {
      return lang === 'ar' ? 'انتهت المباراة بالتعادل' : 'Match ended in a Draw';
    }
    const iWon = liveMatch.winner === pvpMyColor;
    const reasonMap: Record<string, { ar: string; en: string }> = {
      checkmate: { ar: 'بكش مات', en: 'by Checkmate' },
      resign: { ar: 'بالاستسلام', en: 'by Resignation' },
      timeout: { ar: 'بانتهاء الوقت', en: 'on Time' },
      anticheat_forfeit: { ar: 'بمخالفة الحماية من الغش', en: 'by Anti-Cheat Forfeit' },
    };
    const r = reasonMap[liveMatch.endReason] || { ar: '', en: '' };
    return lang === 'ar'
      ? `${iWon ? 'فزت في المباراة!' : 'فاز الخصم'} ${r.ar}`
      : `${iWon ? 'You Won!' : 'Opponent Won'} ${r.en}`;
  }, [liveMatch, pvpMyColor, lang]);

  // Sync Online PvP Match Result -> Elo, Continuous Win Streak, and First-Match Calibration
  useEffect(() => {
    if (!liveMatch || liveMatch.status !== 'finished' || !isLiveMatchParticipant) return;
    if (liveMatch.winner !== 'w' && liveMatch.winner !== 'b' && liveMatch.winner !== 'draw') return;
    if (recordedPvpMatchesRef.current.has(liveMatch.matchId)) return;

    const storageKey = `mab_pvp_recorded_${profile.uid}_${liveMatch.matchId}`;
    try {
      if (window.localStorage.getItem(storageKey)) {
        recordedPvpMatchesRef.current.add(liveMatch.matchId);
        return;
      }
      window.localStorage.setItem(storageKey, '1');
    } catch {
      // ignore localStorage failures
    }
    recordedPvpMatchesRef.current.add(liveMatch.matchId);

    const draw = liveMatch.winner === 'draw';
    const won = !draw && liveMatch.winner === pvpMyColor;
    const opponentRating =
      pvpMyColor === 'w'
        ? liveMatch.blackRating || profile.rating
        : liveMatch.whiteRating || profile.rating;

    void recordMatchOutcome(profile, {
      won,
      draw,
      opponentRating,
      isOnlinePvp: true,
      ranked: liveMatch.ranked !== false,
    }).then((res) => {
      let msg: string | null = null;
      if (res.calibratedFromTier && res.calibratedToTier) {
        const fromLabel = SKILL_TIER_META[res.calibratedFromTier][lang === 'ar' ? 'labelAr' : 'labelEn'];
        const toLabel = SKILL_TIER_META[res.calibratedToTier][lang === 'ar' ? 'labelAr' : 'labelEn'];
        msg =
          lang === 'ar'
            ? `تم تعديل مستواك تلقائياً من «${fromLabel}» إلى «${toLabel}» (${res.updatedProfile.rating} Elo) بعد خسارة أول مباراة.`
            : `Your tier calibrated automatically from ${fromLabel} to ${toLabel} (${res.updatedProfile.rating} Elo) after your first-match loss.`;
      } else if (res.ratingDelta !== 0) {
        msg =
          lang === 'ar'
            ? `نتيجة المباراة المصنفة: ${res.ratingDelta > 0 ? `+${res.ratingDelta}` : res.ratingDelta} Elo · تصنيفك الآن ${res.updatedProfile.rating}`
            : `Ranked Match Result: ${res.ratingDelta > 0 ? `+${res.ratingDelta}` : res.ratingDelta} Elo · Now ${res.updatedProfile.rating}`;
      }
      if (msg) setMatchResultBanner(msg);
      onProfileUpdated(res.updatedProfile, res.calibratedFromTier ? msg : null);
    });
  }, [liveMatch, isLiveMatchParticipant, pvpMyColor, profile, lang, onProfileUpdated]);

  const friendUids = useMemo(() => {
    const set = new Set<string>();
    for (const f of friendships) {
      for (const uid of f.users) {
        if (uid !== profile.uid) set.add(uid);
      }
    }
    return set;
  }, [friendships, profile.uid]);

  const selectedOpponentInfo = useMemo(() => {
    if (!selectedOpponentUid) return null;
    if (targetOpponent && targetOpponent.uid === selectedOpponentUid) {
      return {
        uid: targetOpponent.uid,
        displayName: targetOpponent.displayName,
        rating: targetOpponent.rating ?? 1400,
        skillTier: getSkillTierFromElo(targetOpponent.rating ?? 1400),
      };
    }
    const found = directory.find((m) => m.ownerUid === selectedOpponentUid);
    if (!found) return null;
    return {
      uid: found.ownerUid,
      displayName: found.displayName,
      rating: found.rating,
      skillTier: found.skillTier,
    };
  }, [selectedOpponentUid, targetOpponent, directory]);

  const selectedOpponentParity = useMemo(() => {
    if (!selectedOpponentInfo) return null;
    return getMatchParityStatus(profile.rating, selectedOpponentInfo.rating, lang);
  }, [profile.rating, selectedOpponentInfo, lang]);

  return (
    <div className="space-y-4">
      {/* Arena Header + Sub-mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-4">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[#1BA6B8]/15 border border-[#1BA6B8]/30 flex items-center justify-center text-[#0E7490] dark:text-[#22D3EE]">
            <Swords className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'ساحة اللعب المباشر والذكاء الاصطناعي' : 'Live Play & Engine Arena'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'ar'
                ? 'تحدَّ المحرك بمستويات متعددة أو نافس الأعضاء أون لاين مع حماية كاملة من الغش.'
                : 'Challenge calibrated AI engines or play real-time PvP protected by Anti-Cheat Shield.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              if (activePvpMatch) {
                triggerFairPlayViolation(
                  'attempt_vs_engine',
                  'محاولة فتح وضع اللعب ضد المحرك أثناء مباراة أون لاين نشطة',
                  'Attempted to switch to vs Engine mode during active online match'
                );
                return;
              }
              setMode('engine');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              mode === 'engine'
                ? 'bg-[#1BA6B8] text-white'
                : activePvpMatch
                ? 'text-slate-400 dark:text-slate-600'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {activePvpMatch ? <Lock className="w-3.5 h-3.5 text-rose-500" /> : <Bot className="w-4 h-4" />}
            <span>{lang === 'ar' ? 'ضد المحرك' : 'vs Engine'}</span>
          </button>

          <button
            type="button"
            onClick={() => setMode('pvp')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              mode === 'pvp'
                ? 'bg-[#1BA6B8] text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>{lang === 'ar' ? 'أون لاين مع مشترك' : 'Online PvP'}</span>
            {(visibleLobbyMatches.length > 0 || activePvpMatch) && (
              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono-tabular bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                {activePvpMatch ? 'LIVE' : visibleLobbyMatches.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* ================== PLAY VS ENGINE ================== */}
      {mode === 'engine' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Board + Player Bars */}
          <div className="lg:col-span-7 flex flex-col items-center gap-2.5">
            {/* Top Opponent Bar (Engine or Player depending on orientation) */}
            <div className="w-full max-w-[min(100%,520px)] lg:max-w-[min(100%,max(340px,calc(100dvh-295px)))] flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-[#0E7490] dark:text-[#22D3EE] shrink-0">
                  <Cpu className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    Stockfish · {lang === 'ar' ? activeEngineLevel.labelAr : activeEngineLevel.labelEn}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {engineThinking
                      ? lang === 'ar'
                        ? `يحسب (عمق ${activeEngineLevel.depth})...`
                        : `Calculating (depth ${activeEngineLevel.depth})...`
                      : `${lang === 'ar' ? 'نطاق' : 'Tier'} ${activeBandMeta.rangeLabel} · Skill ${activeEngineLevel.skillLevel}/20`}
                  </p>
                </div>
              </div>
              {engineTimeIdx >= 0 && (
                <div className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 font-mono-tabular text-sm font-bold shrink-0">
                  {formatClock(playerColor === 'w' ? engBlackMs : engWhiteMs)}
                </div>
              )}
            </div>

            <div className="w-full max-w-[min(100%,520px)] lg:max-w-[min(100%,max(340px,calc(100dvh-295px)))]">
              <ChessBoard
                fen={engineFen}
                orientation={engineOrientation}
                boardTheme={boardTheme}
                interactive={!engineStatusInfo.over && !engineThinking && engineTurn === playerColor}
                lastMove={engineLastMove}
                arrows={engineArrows}
                promoteTitle={lang === 'ar' ? 'اختر قطعة الترقية' : 'Promote to'}
                onMoveAttempt={handleEnginePlayerMove}
              />
            </div>

            {/* Quick Board Shortcuts Bar (Hint, Undo, Flip, Restart, Copy FEN) */}
            <div className="w-full max-w-[min(100%,520px)] lg:max-w-[min(100%,max(340px,calc(100dvh-295px)))] rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 px-2.5 py-2 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleRequestEngineHint()}
                    disabled={engineStatusInfo.over || engineThinking || hintLoading || engineTurn !== playerColor}
                    title={lang === 'ar' ? 'مساعدة: إظهار أفضل نقلة (H)' : 'Hint: Show best move (H)'}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-[#0E7490] dark:text-[#22D3EE] border border-cyan-500/30 text-xs font-bold disabled:opacity-40 cursor-pointer transition-colors"
                  >
                    {hintLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Lightbulb className="w-3.5 h-3.5" />
                    )}
                    <span>{lang === 'ar' ? 'مساعدة' : 'Hint'}</span>
                    <kbd className="hidden sm:inline-block px-1 py-0.2 rounded bg-white/70 dark:bg-slate-900/70 text-[10px] font-mono-tabular opacity-80">
                      H
                    </kbd>
                  </button>

                  <button
                    type="button"
                    onClick={handleEngineUndo}
                    disabled={undoTargetIdx < 0}
                    title={lang === 'ar' ? 'رجوع خطوة للخلف (Z)' : 'Undo last turn (Z)'}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold disabled:opacity-40 cursor-pointer transition-colors"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'رجوع' : 'Undo'}</span>
                    <kbd className="hidden sm:inline-block px-1 py-0.2 rounded bg-white/70 dark:bg-slate-900/70 text-[10px] font-mono-tabular opacity-75">
                      Z
                    </kbd>
                  </button>

                  <button
                    type="button"
                    onClick={() => setEngineOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                    title={lang === 'ar' ? 'عكس اتجاه الرقعة (F)' : 'Flip board (F)'}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'عكس' : 'Flip'}</span>
                    <kbd className="hidden sm:inline-block px-1 py-0.2 rounded bg-white/70 dark:bg-slate-900/70 text-[10px] font-mono-tabular opacity-75">
                      F
                    </kbd>
                  </button>

                  <button
                    type="button"
                    onClick={() => startNewEngineGame()}
                    title={lang === 'ar' ? 'بدء مباراة جديدة (R)' : 'Restart game (R)'}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'إعادة' : 'Reset'}</span>
                    <kbd className="hidden sm:inline-block px-1 py-0.2 rounded bg-white/70 dark:bg-slate-900/70 text-[10px] font-mono-tabular opacity-75">
                      R
                    </kbd>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCopyEngineFen()}
                  title={lang === 'ar' ? 'نسخ FEN للوضع الحالي (C)' : 'Copy current FEN (C)'}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer transition-colors"
                >
                  {copiedEngineFen ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {copiedEngineFen
                      ? lang === 'ar'
                        ? 'تم نسخ FEN'
                        : 'FEN Copied'
                      : lang === 'ar'
                      ? 'نسخ FEN'
                      : 'Copy FEN'}
                  </span>
                  <kbd className="hidden sm:inline-block px-1 py-0.2 rounded bg-white/70 dark:bg-slate-900/70 text-[10px] font-mono-tabular opacity-75">
                    C
                  </kbd>
                </button>
              </div>

              {hintMove && (
                <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-cyan-500/12 border border-cyan-500/30 text-xs">
                  <div className="flex items-center gap-1.5 text-[#0E7490] dark:text-[#22D3EE] font-bold">
                    <Lightbulb className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {lang === 'ar' ? 'أفضل نقلة مقترحة:' : 'Recommended move:'}
                    </span>
                    <span className="font-mono-tabular px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-900/80" dir="ltr">
                      {hintMove.san} ({hintMove.from}→{hintMove.to})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setHintMove(null)}
                    className="text-slate-400 hover:text-slate-600 cursor-pointer"
                    aria-label="Dismiss hint"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Bottom Player Bar */}
            <div className="w-full max-w-[min(100%,520px)] lg:max-w-[min(100%,max(340px,calc(100dvh-295px)))] flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <MemberAvatar
                  name={profile.displayName}
                  avatarUrl={profile.avatarUrl}
                  customAvatarDataUrl={profile.customAvatarDataUrl}
                  size="sm"
                />
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    {profile.displayName} ({profile.rating})
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {playerColor === 'w'
                      ? lang === 'ar'
                        ? 'تلعب بالأبيض'
                        : 'Playing White'
                      : lang === 'ar'
                      ? 'تلعب بالأسود'
                      : 'Playing Black'}
                  </p>
                </div>
              </div>
              {engineTimeIdx >= 0 && (
                <div className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 font-mono-tabular text-sm font-bold text-[#0E7490] dark:text-[#22D3EE]">
                  {formatClock(playerColor === 'w' ? engWhiteMs : engBlackMs)}
                </div>
              )}
            </div>
          </div>

          {/* Right Engine Settings & Notation Panel */}
          <div className="lg:col-span-5 space-y-3">
            {engineStatusInfo.over && (
              <div className="rounded-2xl bg-[#1BA6B8]/15 border border-[#1BA6B8]/40 p-4 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Trophy className="w-5 h-5 text-[#22D3EE]" />
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {engineStatusInfo.text}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => startNewEngineGame()}
                    className="px-3 py-1.5 rounded-lg bg-[#1BA6B8] text-white text-xs font-bold cursor-pointer shrink-0"
                  >
                    {lang === 'ar' ? 'إعادة اللعب' : 'Rematch'}
                  </button>
                </div>
                {matchResultBanner && (
                  <p className="text-xs font-semibold text-[#0E7490] dark:text-[#22D3EE]">
                    {matchResultBanner}
                  </p>
                )}
              </div>
            )}

            <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {lang === 'ar' ? 'إعدادات المباراة ضد المحرك' : 'Engine Match Setup'}
              </h2>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {lang === 'ar' ? 'نطاق صعوبة المحرك (Elo)' : 'Engine Difficulty Band (Elo)'}
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {ENGINE_BANDS.map((band) => {
                    const isSelected = selectedBand === band.id;
                    return (
                      <button
                        key={band.id}
                        type="button"
                        onClick={() => {
                          setSelectedBand(band.id);
                          const firstInBand = ENGINE_LEVELS.find((l) => l.band === band.id);
                          if (firstInBand) setSelectedElo(firstInBand.elo);
                        }}
                        className={`px-2.5 py-2 rounded-xl text-xs border transition-colors cursor-pointer text-start ${
                          isSelected
                            ? 'bg-[#1BA6B8]/15 border-[#1BA6B8] text-[#0E7490] dark:text-[#22D3EE]'
                            : 'bg-slate-50 dark:bg-[#0B0F17] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <div className="font-bold">
                          {lang === 'ar' ? band.titleAr : band.titleEn}
                        </div>
                        <div className="text-[11px] font-mono-tabular opacity-85">
                          {band.rangeLabel} Elo
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Specific Elo Steps Inside Selected Band */}
                <div className="rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 p-2.5 space-y-2">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {lang === 'ar' ? activeBandMeta.descAr : activeBandMeta.descEn}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {bandLevels.map((lvl) => (
                      <button
                        key={lvl.elo}
                        type="button"
                        onClick={() => setSelectedElo(lvl.elo)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold font-mono-tabular border cursor-pointer transition-colors ${
                          selectedElo === lvl.elo
                            ? 'bg-[#1BA6B8] text-white border-[#1BA6B8]'
                            : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {lang === 'ar' ? lvl.labelAr : lvl.labelEn}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {lang === 'ar' ? 'لون قطعك' : 'Your Color'}
                  </label>
                  <div className="flex gap-1">
                    {(['w', 'b', 'random'] as const).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          setEngineSideChoice(c);
                          startNewEngineGame(c);
                        }}
                        className={`flex-1 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                          engineSideChoice === c
                            ? 'bg-[#1BA6B8] text-white border-[#1BA6B8]'
                            : 'bg-slate-50 dark:bg-[#0B0F17] border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        {c === 'w'
                          ? lang === 'ar'
                            ? 'أبيض'
                            : 'White'
                          : c === 'b'
                          ? lang === 'ar'
                            ? 'أسود'
                            : 'Black'
                          : lang === 'ar'
                          ? 'عشوائي'
                          : 'Rand'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {lang === 'ar' ? 'الساعة' : 'Clock'}
                  </label>
                  <div className="flex gap-1">
                    {TIME_CONTROLS.map((tc, idx) => (
                      <button
                        key={tc.id}
                        type="button"
                        onClick={() => {
                          setEngineTimeIdx(idx);
                          startNewEngineGame(undefined, idx);
                        }}
                        className={`flex-1 py-1.5 rounded-lg text-xs font-mono-tabular font-bold border cursor-pointer ${
                          engineTimeIdx === idx
                            ? 'bg-[#1BA6B8] text-white border-[#1BA6B8]'
                            : 'bg-slate-50 dark:bg-[#0B0F17] border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        {tc.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setEngineTimeIdx(-1);
                        startNewEngineGame(undefined, -1);
                      }}
                      className={`px-2 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                        engineTimeIdx === -1
                          ? 'bg-[#1BA6B8] text-white border-[#1BA6B8]'
                          : 'bg-slate-50 dark:bg-[#0B0F17] border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      ∞
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => startNewEngineGame()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1BA6B8] hover:bg-[#1793A4] text-white text-xs font-bold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'مباراة جديدة' : 'New Game'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleEngineUndo}
                  disabled={undoTargetIdx < 0}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'تراجع' : 'Undo'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setEngineOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'عكس الرقعة' : 'Flip'}</span>
                </button>

                {!engineStatusInfo.over && engineMoves.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setEngResigned(playerColor)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-400 text-xs font-semibold cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'استسلام' : 'Resign'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onOpenInEngineLab(engineFen)}
                  disabled={Boolean(activePvpMatch)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  <FlaskConical className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'تحليل في المختبر' : 'Analyze in Lab'}</span>
                </button>
              </div>
            </div>

            {/* Moves List */}
            <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4">
              <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-2">
                {lang === 'ar' ? 'سجل النقلات' : 'Move History'}
              </h3>
              <div className="max-h-56 overflow-y-auto space-y-1 font-mono-tabular text-xs" dir="ltr">
                {renderMovePairs(engineMoves).length === 0 ? (
                  <p className="text-slate-400 text-center py-4">
                    {lang === 'ar' ? 'ابدأ اللعب بتحريك قطعة' : 'Make a move to start'}
                  </p>
                ) : (
                  renderMovePairs(engineMoves).map((r) => (
                    <div key={r.num} className="grid grid-cols-12 gap-1 px-2 py-1 rounded bg-slate-50 dark:bg-[#0B0F17]">
                      <span className="col-span-2 text-slate-400">{r.num}.</span>
                      <span className="col-span-5 font-semibold text-slate-800 dark:text-slate-100">{r.w}</span>
                      <span className="col-span-5 font-semibold text-slate-600 dark:text-slate-300">{r.b || ''}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================== PLAY ONLINE PVP + ANTI-CHEAT ================== */}
      {mode === 'pvp' && (
        <div className="space-y-4">
          {/* Anti-Cheat Status Banner */}
          <div
            className={`rounded-2xl px-4 py-3 border flex flex-wrap items-center justify-between gap-2 text-xs ${
              activePvpMatch
                ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-800 dark:text-emerald-200'
                : 'bg-slate-100 dark:bg-[#111827] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold">
              <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>
                {lang === 'ar'
                  ? 'درع الحماية من الغش (Fair-Play Shield): يتحقق من الأدوار، يغلق مختبر المحرك تلقائياً، ويرصد مغادرة نافذة اللعب (3 مخالفات = خسارة تلقائية).'
                  : 'Fair-Play Anti-Cheat Shield: Enforces server-verified turns, locks Engine Lab during live games, and monitors tab switching (3 flags = automatic forfeit).'}
              </span>
            </div>
            {activePvpMatch && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600 text-white font-bold">
                <Lock className="w-3 h-3" />
                {lang === 'ar' ? 'المختبر مغلق لحماية المباراة' : 'Engine Lab Locked'}
              </span>
            )}
          </div>

          {antiCheatToast && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-3 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-200 font-semibold">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 text-rose-500" />
                <span>{antiCheatToast}</span>
              </div>
              <button type="button" onClick={() => setAntiCheatToast(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {pvpError && (
            <div className="rounded-xl bg-amber-500/15 border border-amber-500/40 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-200 font-semibold">
              {pvpError}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left/Center: Live PvP Board OR Placeholder */}
            <div className="lg:col-span-7 flex flex-col items-center gap-2.5">
              {liveMatch ? (
                <div
                  className="w-full max-w-[min(100%,520px)] lg:max-w-[min(100%,max(340px,calc(100dvh-295px)))] space-y-2.5"
                  onCopy={(e) => {
                    if (liveMatch.status === 'active') {
                      e.preventDefault();
                      triggerFairPlayViolation(
                        'attempt_copy_fen',
                        'محاولة نسخ من رقعة المباراة المباشرة',
                        'Attempted to copy from live match board'
                      );
                    }
                  }}
                  onContextMenu={(e) => {
                    if (liveMatch.status === 'active') {
                      e.preventDefault();
                    }
                  }}
                >
                  {/* Top Opponent Info */}
                  {(() => {
                    const topIsBlack = pvpMyColor === 'w';
                    const topName = topIsBlack
                      ? liveMatch.blackName || (lang === 'ar' ? 'بانتظار خصم...' : 'Waiting for opponent...')
                      : liveMatch.whiteName || (lang === 'ar' ? 'بانتظار خصم...' : 'Waiting for opponent...');
                    const topRating = topIsBlack ? liveMatch.blackRating : liveMatch.whiteRating;
                    const topAvatar = topIsBlack ? liveMatch.blackAvatar : liveMatch.whiteAvatar;
                    const topTime = topIsBlack ? liveBlackMs : liveWhiteMs;
                    const topFlags = topIsBlack ? liveMatch.blackCheatFlags : liveMatch.whiteCheatFlags;
                    const topTurn = liveMatch.status === 'active' && liveMatch.turn === (topIsBlack ? 'b' : 'w');

                    return (
                      <div className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-[#111827] border ${topTurn ? 'border-[#1BA6B8]' : 'border-slate-200 dark:border-slate-800'}`}>
                        <div className="flex items-center gap-2.5">
                          <MemberAvatar name={topName} avatarUrl={topAvatar} size="sm" />
                          <div>
                            <p className="text-xs font-bold text-slate-900 dark:text-white">
                              {topName} {topRating > 0 ? `(${topRating})` : ''}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {lang === 'ar' ? `تحذيرات الغش: ${topFlags}/3` : `Fair-Play Flags: ${topFlags}/3`}
                            </p>
                          </div>
                        </div>
                        <div className={`px-3 py-1 rounded-lg font-mono-tabular text-sm font-bold border ${topTurn ? 'bg-[#1BA6B8]/15 border-[#1BA6B8] text-[#0E7490] dark:text-[#22D3EE]' : 'bg-slate-100 dark:bg-[#0B0F17] border-slate-200 dark:border-slate-800'}`}>
                          {formatClock(topTime)}
                        </div>
                      </div>
                    );
                  })()}

                  <ChessBoard
                    fen={liveMatch.fen}
                    orientation={pvpMyColor}
                    boardTheme={boardTheme}
                    interactive={
                      liveMatch.status === 'active' &&
                      ((liveMatch.turn === 'w' && liveMatch.whiteUid === profile.uid) ||
                        (liveMatch.turn === 'b' && liveMatch.blackUid === profile.uid))
                    }
                    lastMove={pvpLastMoveObj}
                    promoteTitle={lang === 'ar' ? 'اختر قطعة الترقية' : 'Promote to'}
                    onMoveAttempt={handlePvpMove}
                  />

                  {/* Bottom Player Info */}
                  {(() => {
                    const botIsBlack = pvpMyColor === 'b';
                    const botName = botIsBlack ? liveMatch.blackName : liveMatch.whiteName;
                    const botRating = botIsBlack ? liveMatch.blackRating : liveMatch.whiteRating;
                    const botAvatar = botIsBlack ? liveMatch.blackAvatar : liveMatch.whiteAvatar;
                    const botTime = botIsBlack ? liveBlackMs : liveWhiteMs;
                    const botFlags = botIsBlack ? liveMatch.blackCheatFlags : liveMatch.whiteCheatFlags;
                    const botTurn = liveMatch.status === 'active' && liveMatch.turn === (botIsBlack ? 'b' : 'w');

                    return (
                      <div className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-[#111827] border ${botTurn ? 'border-[#1BA6B8]' : 'border-slate-200 dark:border-slate-800'}`}>
                        <div className="flex items-center gap-2.5">
                          <MemberAvatar
                            name={botName || profile.displayName}
                            avatarUrl={botAvatar || profile.avatarUrl}
                            customAvatarDataUrl={profile.customAvatarDataUrl}
                            size="sm"
                          />
                          <div>
                            <p className="text-xs font-bold text-slate-900 dark:text-white">
                              {botName || profile.displayName} ({botRating || profile.rating})
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {lang === 'ar' ? `تحذيراتك: ${botFlags}/3` : `Your Flags: ${botFlags}/3`}
                            </p>
                          </div>
                        </div>
                        <div className={`px-3 py-1 rounded-lg font-mono-tabular text-sm font-bold border ${botTurn ? 'bg-[#1BA6B8]/15 border-[#1BA6B8] text-[#0E7490] dark:text-[#22D3EE]' : 'bg-slate-100 dark:bg-[#0B0F17] border-slate-200 dark:border-slate-800'}`}>
                          {formatClock(botTime)}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Match Controls */}
                  {liveMatch.status === 'waiting' && (
                    <div className="rounded-xl bg-amber-500/12 border border-amber-500/35 p-3 flex items-center justify-between gap-3 text-xs">
                      <span className="font-semibold text-amber-800 dark:text-amber-200">
                        {lang === 'ar'
                          ? 'في انتظار انضمام المنافس إلى الطاولة...'
                          : 'Waiting for opponent to join the table...'}
                      </span>
                      {liveMatch.createdBy === profile.uid && (
                        <button
                          type="button"
                          onClick={() => void abortWaitingMatch(liveMatch.matchId)}
                          className="px-3 py-1 rounded-lg bg-rose-500 text-white font-bold cursor-pointer"
                        >
                          {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                        </button>
                      )}
                    </div>
                  )}

                  {liveMatch.status === 'active' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-3">
                      <div className="flex flex-wrap gap-2">
                        {!liveMatch.drawOfferBy && (
                          <button
                            type="button"
                            onClick={() => void offerOrRespondDraw(liveMatch.matchId, profile.uid, 'offer')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold cursor-pointer"
                          >
                            <Handshake className="w-3.5 h-3.5" />
                            <span>{lang === 'ar' ? 'عرض تعادل' : 'Offer Draw'}</span>
                          </button>
                        )}
                        {liveMatch.drawOfferBy && liveMatch.drawOfferBy !== pvpMyColor && (
                          <>
                            <button
                              type="button"
                              onClick={() => void offerOrRespondDraw(liveMatch.matchId, profile.uid, 'accept')}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                            >
                              {lang === 'ar' ? 'قبول التعادل' : 'Accept Draw'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void offerOrRespondDraw(liveMatch.matchId, profile.uid, 'decline')}
                              className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-xs font-semibold cursor-pointer"
                            >
                              {lang === 'ar' ? 'رفض' : 'Decline'}
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => void resignOnlineMatch(liveMatch.matchId, profile.uid)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-400 text-xs font-semibold cursor-pointer"
                        >
                          <Flag className="w-3.5 h-3.5" />
                          <span>{lang === 'ar' ? 'استسلام' : 'Resign'}</span>
                        </button>
                        {((liveMatch.turn === 'w' && liveWhiteMs === 0) ||
                          (liveMatch.turn === 'b' && liveBlackMs === 0)) && (
                          <button
                            type="button"
                            onClick={() => void claimOnlineTimeout(liveMatch.matchId)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 text-white text-xs font-bold cursor-pointer"
                          >
                            <Clock className="w-3.5 h-3.5" />
                            <span>{lang === 'ar' ? 'احتساب الفوز بالوقت' : 'Claim Timeout'}</span>
                          </button>
                        )}
                      </div>
                      <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        {lang === 'ar' ? 'مباراة محمية' : 'Protected'}
                      </span>
                    </div>
                  )}

                  {pvpEndBanner && (
                    <div className="rounded-xl bg-[#1BA6B8]/15 border border-[#1BA6B8]/40 p-3 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {pvpEndBanner}
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenInEngineLab(liveMatch.fen)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1BA6B8] text-white text-xs font-bold cursor-pointer"
                        >
                          <FlaskConical className="w-3.5 h-3.5" />
                          <span>{lang === 'ar' ? 'تحليل المباراة' : 'Analyze Match'}</span>
                        </button>
                      </div>
                      {matchResultBanner && (
                        <p className="text-xs font-semibold text-[#0E7490] dark:text-[#22D3EE]">
                          {matchResultBanner}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="w-full max-w-[min(100%,520px)] rounded-2xl bg-white dark:bg-[#111827] border border-dashed border-slate-300 dark:border-slate-700 p-6 sm:p-8 text-center space-y-3">
                  <Swords className="w-10 h-10 text-[#1BA6B8] mx-auto" />
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {lang === 'ar' ? 'لا توجد مباراة أون لاين مفتوحة حالياً' : 'No Online Match Selected'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                    {lang === 'ar'
                      ? 'أنشئ تحدياً جديداً من اللوحة المجاورة أو انضم لتحدي أحد المشتركين المتاحين في الغرفة.'
                      : 'Create an open or direct challenge on the right, or accept a waiting challenge from the lobby.'}
                  </p>
                </div>
              )}
            </div>

            {/* Right: Private Match Chat + Create Challenge + Open Lobby + My Matches */}
            <div className="lg:col-span-5 space-y-3">
              {/* Private In-Match Player Chat (Visible strictly to the two match players) */}
              {liveMatch && isLiveMatchParticipant && (
                <div className="rounded-2xl bg-white dark:bg-[#111827] border border-[#1BA6B8]/40 p-4 space-y-2.5 shadow-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <MessageCircle className="w-4 h-4 text-[#1BA6B8] shrink-0" />
                      <div className="min-w-0">
                        <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                          {lang === 'ar' ? 'شات خاص بين لاعبي المباراة' : 'Private Match Chat'}
                        </h2>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {(() => {
                            const oppName =
                              pvpMyColor === 'w'
                                ? liveMatch.blackName || (lang === 'ar' ? 'بانتظار الخصم' : 'Waiting opponent')
                                : liveMatch.whiteName || (lang === 'ar' ? 'بانتظار الخصم' : 'Waiting opponent');
                            return lang === 'ar' ? `محادثة مباشرة مع: ${oppName}` : `Direct with: ${oppName}`;
                          })()}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/12 border border-emerald-500/30 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
                      <Lock className="w-2.5 h-2.5" />
                      {lang === 'ar' ? 'خاص باللاعبين' : 'Players Only'}
                    </span>
                  </div>

                  <div
                    ref={matchChatScrollRef}
                    className="h-44 overflow-y-auto rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 p-2.5 space-y-2"
                  >
                    {matchChatMessages.length === 0 ? (
                      <p className="text-[11px] text-slate-400 text-center py-12">
                        {lang === 'ar'
                          ? 'ابدأ محادثة خاصة وسريعة مع منافسك في هذه المباراة...'
                          : 'Start a private conversation with your opponent in this match...'}
                      </p>
                    ) : (
                      matchChatMessages.map((msg) => {
                        const mine = msg.senderUid === profile.uid;
                        return (
                          <div
                            key={msg.id}
                            className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                          >
                            <div
                              className={`max-w-[85%] rounded-xl px-3 py-1.5 text-xs ${
                                mine
                                  ? 'bg-[#1BA6B8] text-white'
                                  : 'bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 text-[10px] opacity-75 mb-0.5">
                                <span className="font-bold">{mine ? (lang === 'ar' ? 'أنت' : 'You') : msg.senderName}</span>
                                <span className="font-mono-tabular">
                                  {new Date(msg.timestamp).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </span>
                              </div>
                              <p className="leading-relaxed break-words">{msg.text}</p>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(lang === 'ar'
                      ? ['بالتوفيق!', 'نقلة رائعة!', 'أحسنت!', 'مباراة ممتعة']
                      : ['Good luck!', 'Nice move!', 'Well played!', 'Good game!']
                    ).map((quick) => (
                      <button
                        key={quick}
                        type="button"
                        disabled={sendingMatchChat}
                        onClick={(e) => void handleSendMatchChat(e, quick)}
                        className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-[#1BA6B8]/15 hover:text-[#0E7490] dark:hover:text-[#22D3EE] text-[11px] font-semibold cursor-pointer transition-colors"
                      >
                        {quick}
                      </button>
                    ))}
                  </div>

                  <form onSubmit={(e) => void handleSendMatchChat(e)} className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={500}
                      value={matchChatText}
                      onChange={(e) => setMatchChatText(e.target.value)}
                      placeholder={
                        lang === 'ar' ? 'اكتب رسالة خاصة لخصمك...' : 'Send a private message to opponent...'
                      }
                      className="flex-1 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs focus:outline-none focus:border-[#1BA6B8]"
                    />
                    <button
                      type="submit"
                      disabled={sendingMatchChat || !matchChatText.trim()}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#1BA6B8] hover:bg-[#1793A4] text-white text-xs font-bold disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      {sendingMatchChat ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>{lang === 'ar' ? 'إرسال' : 'Send'}</span>
                    </button>
                  </form>
                </div>
              )}

              {/* Create Challenge Card with Fair Matchmaking & Equal Opportunity Parity */}
              <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Plus className="w-4 h-4 text-[#1BA6B8]" />
                    <span>{lang === 'ar' ? 'إنشاء تحدي أون لاين متكافئ' : 'Create Fair Online Challenge'}</span>
                  </h2>
                  <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                    {SKILL_TIER_META[profile.skillTier || 'intermediate'][lang === 'ar' ? 'labelAr' : 'labelEn']} · {profile.rating} Elo
                  </span>
                </div>

                {targetOpponent && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#1BA6B8]/12 border border-[#1BA6B8]/30 text-xs">
                    <span className="font-semibold text-[#0E7490] dark:text-[#22D3EE]">
                      {lang === 'ar'
                        ? `تحدي مباشر إلى: ${targetOpponent.displayName}`
                        : `Direct challenge to: ${targetOpponent.displayName}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onClearTargetOpponent();
                        setSelectedOpponentUid('');
                      }}
                      className="text-slate-500 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {lang === 'ar' ? 'اختيار الخصم (الأصدقاء والمشتركين)' : 'Choose Opponent (Friends & Members)'}
                  </label>
                  <select
                    value={selectedOpponentUid}
                    onChange={(e) => setSelectedOpponentUid(e.target.value)}
                    className="w-full rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-medium"
                  >
                    <option value="">
                      {lang === 'ar' ? 'تحدي مفتوح لجميع المشتركين المتكافئين' : 'Open Challenge (Matched Members)'}
                    </option>
                    {directory.some((m) => friendUids.has(m.ownerUid)) && (
                      <optgroup label={lang === 'ar' ? 'الأصدقاء' : 'Friends'}>
                        {directory
                          .filter((m) => friendUids.has(m.ownerUid))
                          .map((m) => (
                            <option key={`fr-${m.ownerUid}`} value={m.ownerUid}>
                              ★ {m.displayName} ({m.rating} Elo · {SKILL_TIER_META[m.skillTier][lang === 'ar' ? 'labelAr' : 'labelEn']})
                            </option>
                          ))}
                      </optgroup>
                    )}
                    <optgroup label={lang === 'ar' ? 'باقي الأعضاء' : 'All Members'}>
                      {directory
                        .filter((m) => !friendUids.has(m.ownerUid))
                        .map((m) => (
                          <option key={m.ownerUid} value={m.ownerUid}>
                            {m.displayName} ({m.rating} Elo · {SKILL_TIER_META[m.skillTier][lang === 'ar' ? 'labelAr' : 'labelEn']})
                          </option>
                        ))}
                    </optgroup>
                  </select>
                </div>

                {/* Opponent Skill Parity Check */}
                {selectedOpponentInfo && selectedOpponentParity && (
                  <div className="rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {selectedOpponentInfo.displayName} · {SKILL_TIER_META[selectedOpponentInfo.skillTier][lang === 'ar' ? 'labelAr' : 'labelEn']} · {selectedOpponentInfo.rating} Elo
                      </span>
                      <span className={`font-bold font-mono-tabular ${selectedOpponentParity.colorClass}`}>
                        {selectedOpponentParity.label}
                      </span>
                    </div>
                    {pvpFairMode === 'balanced' && selectedOpponentParity.diff > pvpMaxEloDiff && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-600 dark:text-amber-300 pt-1">
                        <span>
                          {lang === 'ar'
                            ? `فارق المستوى أكبر من ±${pvpMaxEloDiff} Elo. يمكنك التبديل لمباراة ودية عادلة أو توسيع نطاق التكافؤ.`
                            : `Rating gap exceeds ±${pvpMaxEloDiff} Elo. Switch to Friendly Unrated or widen parity limit.`}
                        </span>
                        <button
                          type="button"
                          onClick={() => setPvpFairMode('friendly')}
                          className="underline font-bold cursor-pointer"
                        >
                          {lang === 'ar' ? 'تبديل لودي غير مصنف' : 'Use Friendly Mode'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Fair Competition & Parity Policy Selector */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {lang === 'ar' ? 'نظام المنافسة وتكافؤ الفرص' : 'Fair Competition & Parity'}
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPvpFairMode('balanced')}
                      className={`py-2 px-2.5 rounded-xl text-xs font-bold border text-start cursor-pointer transition-colors ${
                        pvpFairMode === 'balanced'
                          ? 'bg-[#1BA6B8]/15 border-[#1BA6B8] text-[#0E7490] dark:text-[#22D3EE]'
                          : 'bg-slate-50 dark:bg-[#0B0F17] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <div>{lang === 'ar' ? 'منافسة شريفة متكافئة' : 'Balanced Ranked'}</div>
                      <div className="text-[10px] font-normal opacity-80">
                        {lang === 'ar' ? 'تحتسب Elo ضمن نطاق متقارب' : 'Rated · Enforces Elo parity'}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPvpFairMode('friendly')}
                      className={`py-2 px-2.5 rounded-xl text-xs font-bold border text-start cursor-pointer transition-colors ${
                        pvpFairMode === 'friendly'
                          ? 'bg-[#1BA6B8]/15 border-[#1BA6B8] text-[#0E7490] dark:text-[#22D3EE]'
                          : 'bg-slate-50 dark:bg-[#0B0F17] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <div>{lang === 'ar' ? 'تحدي ودي مفتوح' : 'Friendly Unrated'}</div>
                      <div className="text-[10px] font-normal opacity-80">
                        {lang === 'ar' ? 'لعب حر مع الأصدقاء دون قيود' : 'Casual match · No Elo gap limit'}
                      </div>
                    </button>
                  </div>

                  {pvpFairMode === 'balanced' && (
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {lang === 'ar' ? 'أقصى فارق مسموح للإيلو:' : 'Max Elo difference:'}
                      </span>
                      <div className="flex gap-1">
                        {[150, 300, 450].map((diffVal) => (
                          <button
                            key={diffVal}
                            type="button"
                            onClick={() => setPvpMaxEloDiff(diffVal)}
                            className={`px-2 py-1 rounded-md text-[11px] font-mono-tabular font-bold border cursor-pointer ${
                              pvpMaxEloDiff === diffVal
                                ? 'bg-[#1BA6B8] text-white border-[#1BA6B8]'
                                : 'bg-slate-50 dark:bg-[#0B0F17] border-slate-200 dark:border-slate-800'
                            }`}
                          >
                            ±{diffVal}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {lang === 'ar' ? 'الزمن' : 'Time Control'}
                    </label>
                    <div className="flex gap-1">
                      {TIME_CONTROLS.map((tc, idx) => (
                        <button
                          key={tc.id}
                          type="button"
                          onClick={() => setPvpTimeIdx(idx)}
                          className={`flex-1 py-1.5 rounded-lg text-xs font-mono-tabular font-bold border cursor-pointer ${
                            pvpTimeIdx === idx
                              ? 'bg-[#1BA6B8] text-white border-[#1BA6B8]'
                              : 'bg-slate-50 dark:bg-[#0B0F17] border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          {tc.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {lang === 'ar' ? 'توزيع اللون (العادل)' : 'Fair Color'}
                    </label>
                    <div className="flex gap-1">
                      {(['w', 'b', 'random'] as const).map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setPvpColorChoice(c)}
                          className={`flex-1 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                            pvpColorChoice === c
                              ? 'bg-[#1BA6B8] text-white border-[#1BA6B8]'
                              : 'bg-slate-50 dark:bg-[#0B0F17] border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          {c === 'w'
                            ? lang === 'ar'
                              ? 'أبيض'
                              : 'W'
                            : c === 'b'
                            ? lang === 'ar'
                              ? 'أسود'
                              : 'B'
                            : lang === 'ar'
                            ? 'عشوائي'
                            : 'Rand'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={
                    pvpBusy ||
                    Boolean(activePvpMatch) ||
                    Boolean(
                      pvpFairMode === 'balanced' &&
                        selectedOpponentParity &&
                        selectedOpponentParity.diff > pvpMaxEloDiff
                    )
                  }
                  onClick={() => void handleCreateChallenge()}
                  className="w-full py-2.5 rounded-xl bg-[#1BA6B8] hover:bg-[#1793A4] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {activePvpMatch
                    ? lang === 'ar'
                      ? 'أنهِ مباراتك النشطة أولاً'
                      : 'Finish active match first'
                    : lang === 'ar'
                    ? 'إرسال التحدي المتكافئ وفتح الطاولة'
                    : 'Create Balanced Challenge'}
                </button>
              </div>

              {/* Open Lobby Challenges */}
              <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
                <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase flex items-center justify-between">
                  <span>{lang === 'ar' ? 'تحديات بانتظار خصم' : 'Open Lobby Challenges'}</span>
                  <span className="font-mono-tabular">{visibleLobbyMatches.length}</span>
                </h3>
                {visibleLobbyMatches.length === 0 ? (
                  <p className="text-xs text-slate-400 py-3 text-center">
                    {lang === 'ar' ? 'لا توجد تحديات مفتوحة حالياً' : 'No open challenges right now'}
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {visibleLobbyMatches.map((m) => {
                      const creatorName = m.whiteName || m.blackName;
                      const creatorRating = m.whiteRating || m.blackRating;
                      const creatorTier =
                        m.whiteUid
                          ? m.whiteSkillTier || getSkillTierFromElo(creatorRating)
                          : m.blackSkillTier || getSkillTierFromElo(creatorRating);
                      const creatorAvatar = m.whiteAvatar || m.blackAvatar;
                      const isMine = m.createdBy === profile.uid;
                      const eloGap = Math.abs(profile.rating - creatorRating);
                      const parityBlocked =
                        !isMine && m.fairMatchMode === 'balanced' && eloGap > m.maxEloDiff;

                      return (
                        <div
                          key={m.matchId}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <MemberAvatar name={creatorName} avatarUrl={creatorAvatar} size="xs" />
                            <div className="min-w-0">
                              <p className="text-xs font-bold truncate">
                                {creatorName}{' '}
                                <span className="text-[10px] font-normal text-slate-500">
                                  ({SKILL_TIER_META[creatorTier][lang === 'ar' ? 'labelAr' : 'labelEn']})
                                </span>
                              </p>
                              <p className="text-[11px] text-slate-500 font-mono-tabular truncate">
                                {creatorRating} Elo · {Math.round(m.timeControlSeconds / 60)}+{m.incrementSeconds}
                                {' · '}
                                {m.fairMatchMode === 'balanced'
                                  ? lang === 'ar'
                                    ? `متكافئ ±${m.maxEloDiff}`
                                    : `Balanced ±${m.maxEloDiff}`
                                  : lang === 'ar'
                                  ? 'ودي مفتوح'
                                  : 'Friendly'}
                                {m.targetOpponentUid === profile.uid && (
                                  <span className="text-[#1BA6B8] font-bold ms-1">
                                    · {lang === 'ar' ? 'تحدي خاص لك' : 'Direct'}
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>
                          {isMine ? (
                            <button
                              type="button"
                              onClick={() => void abortWaitingMatch(m.matchId)}
                              className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[11px] font-bold cursor-pointer shrink-0"
                            >
                              {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                            </button>
                          ) : parityBlocked ? (
                            <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 shrink-0">
                              {lang === 'ar' ? `يتطلب ±${m.maxEloDiff}` : `Need ±${m.maxEloDiff}`}
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={pvpBusy || Boolean(activePvpMatch)}
                              onClick={() => void handleJoinMatch(m.matchId)}
                              className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold disabled:opacity-40 cursor-pointer shrink-0"
                            >
                              {lang === 'ar' ? 'اقبل التحدي' : 'Accept'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* My Matches History / Active */}
              {myMatches.length > 0 && (
                <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                  <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-[#1BA6B8]" />
                    <span>{lang === 'ar' ? 'مبارياتك' : 'Your Matches'}</span>
                  </h3>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto">
                    {myMatches.slice(0, 8).map((m) => (
                      <button
                        key={m.matchId}
                        type="button"
                        onClick={() => setSelectedMatchId(m.matchId)}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs cursor-pointer transition-colors ${
                          selectedMatchId === m.matchId
                            ? 'bg-[#1BA6B8]/12 border-[#1BA6B8]'
                            : 'bg-slate-50 dark:bg-[#0B0F17] border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <span className="font-semibold truncate">
                          {m.whiteName || '?'} vs {m.blackName || '?'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                            m.status === 'active'
                              ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                              : m.status === 'waiting'
                              ? 'bg-amber-500/20 text-amber-600 dark:text-amber-300'
                              : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                          }`}
                        >
                          {m.status === 'active'
                            ? 'LIVE'
                            : m.status === 'waiting'
                            ? lang === 'ar'
                              ? 'بانتظار'
                              : 'Waiting'
                            : lang === 'ar'
                            ? 'منتهية'
                            : 'Finished'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Live Match Move Notation */}
              {liveMatch && liveMatch.pgnMoves.length > 0 && (
                <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">
                      {lang === 'ar' ? 'نقلات المباراة' : 'Match Moves'}
                    </h3>
                    {liveMatch.cheatNotice && (
                      <span className="text-[11px] text-rose-500 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        {liveMatch.cheatNotice}
                      </span>
                    )}
                  </div>
                  <div className="max-h-40 overflow-y-auto space-y-1 font-mono-tabular text-xs" dir="ltr">
                    {renderMovePairs(liveMatch.pgnMoves).map((r) => (
                      <div key={r.num} className="grid grid-cols-12 gap-1 px-2 py-1 rounded bg-slate-50 dark:bg-[#0B0F17]">
                        <span className="col-span-2 text-slate-400">{r.num}.</span>
                        <span className="col-span-5 font-semibold">{r.w}</span>
                        <span className="col-span-5 font-semibold text-slate-500">{r.b || ''}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

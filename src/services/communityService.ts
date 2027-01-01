import { Chess, PieceSymbol, Square } from 'chess.js';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  AntiCheatAlertRecord,
  AntiCheatSource,
  DmMessage,
  DmThread,
  FairMatchMode,
  FriendshipRecord,
  FriendshipStatus,
  GlobalChatMessage,
  MemberProfile,
  OnlineMatchChatMessage,
  OnlineMatchRecord,
  PublicLeaderboardEntry,
  SkillTier,
  SocialComment,
  SocialPost,
  SocialPostCategory,
} from '../types/chess';
import { getPlayerRank, getSkillTierFromElo } from '../utils/storage';

const INITIAL_FEN = new Chess().fen();

function tsToMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function cleanAvatarRef(avatarUrl?: string): string {
  const val = (avatarUrl || '').trim();
  if (!val) return '';
  if (val === 'custom') return 'custom';
  if (val.startsWith('https://') || val.startsWith('/src/assets/images/')) {
    return val.slice(0, 512);
  }
  return '';
}

function parseTier(val: unknown, rating: number): SkillTier {
  if (val === 'beginner' || val === 'intermediate' || val === 'professional') {
    return val;
  }
  return getSkillTierFromElo(rating);
}

function mapOnlineMatch(id: string, data: Record<string, unknown>): OnlineMatchRecord {
  const whiteRating = Number(data.whiteRating ?? 1400);
  const blackRating = Number(data.blackRating ?? 1400);
  const fairMatchMode: FairMatchMode = data.fairMatchMode === 'balanced' ? 'balanced' : 'friendly';
  return {
    matchId: String(data.matchId || id),
    status: (data.status as OnlineMatchRecord['status']) || 'waiting',
    timeControlSeconds: Number(data.timeControlSeconds ?? 300),
    incrementSeconds: Number(data.incrementSeconds ?? 3),
    whiteUid: String(data.whiteUid || ''),
    blackUid: String(data.blackUid || ''),
    whiteName: String(data.whiteName || ''),
    blackName: String(data.blackName || ''),
    whiteAvatar: String(data.whiteAvatar || ''),
    blackAvatar: String(data.blackAvatar || ''),
    whiteRating,
    blackRating,
    whiteSkillTier: data.whiteSkillTier ? parseTier(data.whiteSkillTier, whiteRating) : undefined,
    blackSkillTier: data.blackSkillTier ? parseTier(data.blackSkillTier, blackRating) : undefined,
    fairMatchMode,
    maxEloDiff: Number(data.maxEloDiff ?? (fairMatchMode === 'balanced' ? 350 : 4000)),
    ranked: typeof data.ranked === 'boolean' ? data.ranked : true,
    targetOpponentUid: String(data.targetOpponentUid || ''),
    fen: String(data.fen || INITIAL_FEN),
    pgnMoves: Array.isArray(data.pgnMoves) ? data.pgnMoves.map(String) : [],
    lastMove: String(data.lastMove || ''),
    turn: data.turn === 'b' ? 'b' : 'w',
    whiteTimeMs: Number(data.whiteTimeMs ?? 300000),
    blackTimeMs: Number(data.blackTimeMs ?? 300000),
    lastMoveAtMs: Number(data.lastMoveAtMs ?? Date.now()),
    winner: (data.winner as OnlineMatchRecord['winner']) || '',
    endReason: (data.endReason as OnlineMatchRecord['endReason']) || '',
    drawOfferBy: (data.drawOfferBy as OnlineMatchRecord['drawOfferBy']) || '',
    whiteCheatFlags: Number(data.whiteCheatFlags ?? 0),
    blackCheatFlags: Number(data.blackCheatFlags ?? 0),
    cheatNotice: String(data.cheatNotice || ''),
    createdBy: String(data.createdBy || ''),
    updatedAtMs: tsToMillis(data.updatedAt),
  };
}

// ---------- Member Directory & Search ----------

export function normalizeSearchText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // Arabic diacritics & tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ');
}

export async function fetchMemberDirectory(maxLimit = 150): Promise<PublicLeaderboardEntry[]> {
  const safeLimit = Math.max(10, Math.min(250, maxLimit));
  const q = query(
    collection(db, 'usernames'),
    where('rating', '>=', 800),
    orderBy('rating', 'desc'),
    limit(safeLimit)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    const rating = Number(data.rating ?? 1400);
    return {
      usernameKey: d.id,
      ownerUid: String(data.ownerUid || ''),
      displayName: String(data.displayName || 'Player'),
      avatarUrl: String(data.avatarUrl || ''),
      rating,
      level: Number(data.level ?? getPlayerRank(rating).level),
      skillTier: parseTier(data.skillTier, rating),
      puzzlesSolved: Number(data.puzzlesSolved ?? 0),
      brilliantMovesFound: Number(data.brilliantMovesFound ?? 0),
      matchesPlayed: Number(data.matchesPlayed ?? 0),
      matchWins: Number(data.matchWins ?? 0),
      currentWinStreak: Number(data.currentWinStreak ?? 0),
      bestWinStreak: Number(data.bestWinStreak ?? 0),
      dailyPuzzlesCount: Number(data.dailyPuzzlesCount ?? 0),
      dailyPuzzlesDate: String(data.dailyPuzzlesDate || ''),
      bestDailyPuzzles: Number(data.bestDailyPuzzles ?? 0),
    };
  });
}

export function searchMembersByName(
  queryText: string,
  currentUid: string,
  directory: PublicLeaderboardEntry[]
): PublicLeaderboardEntry[] {
  const needle = normalizeSearchText(queryText);
  const candidates = directory.filter((m) => m.ownerUid && m.ownerUid !== currentUid);
  if (!needle) return candidates;
  return candidates.filter((m) => {
    const normName = normalizeSearchText(m.displayName);
    const normKey = normalizeSearchText(m.usernameKey);
    return normName.includes(needle) || normKey.includes(needle);
  });
}

// ---------- Online Multiplayer Matches ----------

export function subscribeOpenMatches(
  onData: (matches: OnlineMatchRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'online_matches'), where('status', '==', 'waiting'), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapOnlineMatch(d.id, d.data()))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function subscribeMyMatches(
  uid: string,
  onData: (matches: OnlineMatchRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  let whiteMap = new Map<string, OnlineMatchRecord>();
  let blackMap = new Map<string, OnlineMatchRecord>();

  const emit = () => {
    const merged = new Map<string, OnlineMatchRecord>([...whiteMap, ...blackMap]);
    const list = Array.from(merged.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    onData(list);
  };

  const qWhite = query(collection(db, 'online_matches'), where('whiteUid', '==', uid), limit(20));
  const qBlack = query(collection(db, 'online_matches'), where('blackUid', '==', uid), limit(20));

  const u1 = onSnapshot(
    qWhite,
    (snap) => {
      whiteMap = new Map(snap.docs.map((d) => [d.id, mapOnlineMatch(d.id, d.data())]));
      emit();
    },
    (err) => onError?.(err)
  );
  const u2 = onSnapshot(
    qBlack,
    (snap) => {
      blackMap = new Map(snap.docs.map((d) => [d.id, mapOnlineMatch(d.id, d.data())]));
      emit();
    },
    (err) => onError?.(err)
  );

  return () => {
    u1();
    u2();
  };
}

export function subscribeSingleMatch(
  matchId: string,
  onData: (match: OnlineMatchRecord | null) => void,
  onError?: (err: Error) => void
): () => void {
  return onSnapshot(
    doc(db, 'online_matches', matchId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(mapOnlineMatch(snap.id, snap.data()));
    },
    (err) => onError?.(err)
  );
}

export async function createOnlineMatch(
  profile: MemberProfile,
  options: {
    timeControlSeconds: number;
    incrementSeconds: number;
    creatorColor: 'w' | 'b' | 'random';
    targetOpponentUid?: string;
    fairMatchMode?: FairMatchMode;
    maxEloDiff?: number;
  }
): Promise<string> {
  const matchId = `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const chosenColor: 'w' | 'b' =
    options.creatorColor === 'random'
      ? Math.random() < 0.5
        ? 'w'
        : 'b'
      : options.creatorColor;
  const tcSec = Math.max(60, Math.min(3600, Math.round(options.timeControlSeconds)));
  const incSec = Math.max(0, Math.min(60, Math.round(options.incrementSeconds)));
  const initialMs = tcSec * 1000;
  const avatar = cleanAvatarRef(profile.avatarUrl);
  const name = profile.displayName.slice(0, 40);
  const creatorRating = Math.round(profile.rating);
  const creatorTier = profile.skillTier || getSkillTierFromElo(creatorRating);
  const fairMatchMode: FairMatchMode = options.fairMatchMode === 'friendly' ? 'friendly' : 'balanced';
  const maxEloDiff =
    fairMatchMode === 'balanced'
      ? Math.max(100, Math.min(1000, Math.round(options.maxEloDiff ?? 350)))
      : 4000;
  const ranked = fairMatchMode === 'balanced';
  const now = serverTimestamp();

  await setDoc(doc(db, 'online_matches', matchId), {
    matchId,
    status: 'waiting',
    timeControlSeconds: tcSec,
    incrementSeconds: incSec,
    whiteUid: chosenColor === 'w' ? profile.uid : '',
    blackUid: chosenColor === 'b' ? profile.uid : '',
    whiteName: chosenColor === 'w' ? name : '',
    blackName: chosenColor === 'b' ? name : '',
    whiteAvatar: chosenColor === 'w' ? avatar : '',
    blackAvatar: chosenColor === 'b' ? avatar : '',
    whiteRating: chosenColor === 'w' ? creatorRating : 0,
    blackRating: chosenColor === 'b' ? creatorRating : 0,
    whiteSkillTier: chosenColor === 'w' ? creatorTier : 'intermediate',
    blackSkillTier: chosenColor === 'b' ? creatorTier : 'intermediate',
    fairMatchMode,
    maxEloDiff,
    ranked,
    targetOpponentUid: (options.targetOpponentUid || '').trim().slice(0, 128),
    fen: INITIAL_FEN,
    pgnMoves: [],
    lastMove: '',
    turn: 'w',
    whiteTimeMs: initialMs,
    blackTimeMs: initialMs,
    lastMoveAtMs: Date.now(),
    winner: '',
    endReason: '',
    drawOfferBy: '',
    whiteCheatFlags: 0,
    blackCheatFlags: 0,
    cheatNotice: '',
    createdBy: profile.uid,
    createdAt: now,
    updatedAt: now,
  });

  return matchId;
}

export async function joinOnlineMatch(matchId: string, profile: MemberProfile): Promise<void> {
  const ref = doc(db, 'online_matches', matchId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('MATCH_NOT_FOUND');
    const data = snap.data();
    if (data.status !== 'waiting') throw new Error('MATCH_NOT_WAITING');
    if (data.targetOpponentUid && data.targetOpponentUid !== profile.uid) {
      throw new Error('MATCH_PRIVATE');
    }
    const avatar = cleanAvatarRef(profile.avatarUrl);
    const name = profile.displayName.slice(0, 40);
    const rating = Math.round(profile.rating);
    const myTier = profile.skillTier || getSkillTierFromElo(rating);

    const fairMode = data.fairMatchMode === 'balanced' ? 'balanced' : 'friendly';
    const maxDiff = Number(data.maxEloDiff ?? 350);
    const creatorRating = data.whiteUid
      ? Number(data.whiteRating ?? 1400)
      : Number(data.blackRating ?? 1400);

    if (fairMode === 'balanced' && Math.abs(rating - creatorRating) > maxDiff) {
      throw new Error(`ELO_GAP_TOO_WIDE:${maxDiff}`);
    }

    if (data.whiteUid && !data.blackUid) {
      if (data.whiteUid === profile.uid) throw new Error('CANNOT_JOIN_OWN_MATCH');
      tx.update(ref, {
        status: 'active',
        blackUid: profile.uid,
        blackName: name,
        blackAvatar: avatar,
        blackRating: rating,
        blackSkillTier: myTier,
        lastMoveAtMs: Date.now(),
        updatedAt: serverTimestamp(),
      });
    } else if (data.blackUid && !data.whiteUid) {
      if (data.blackUid === profile.uid) throw new Error('CANNOT_JOIN_OWN_MATCH');
      tx.update(ref, {
        status: 'active',
        whiteUid: profile.uid,
        whiteName: name,
        whiteAvatar: avatar,
        whiteRating: rating,
        whiteSkillTier: myTier,
        lastMoveAtMs: Date.now(),
        updatedAt: serverTimestamp(),
      });
    } else {
      throw new Error('MATCH_FULL');
    }
  });
}

export async function abortWaitingMatch(matchId: string): Promise<void> {
  await updateDoc(doc(db, 'online_matches', matchId), {
    status: 'aborted',
    endReason: 'aborted',
    updatedAt: serverTimestamp(),
  });
}

export async function submitOnlineMatchMove(
  matchId: string,
  myUid: string,
  from: Square,
  to: Square,
  promotion?: PieceSymbol
): Promise<{ ok: boolean; san?: string; reason?: string }> {
  const ref = doc(db, 'online_matches', matchId);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return { ok: false, reason: 'MATCH_NOT_FOUND' };
    const d = snap.data();
    if (d.status !== 'active') return { ok: false, reason: 'MATCH_NOT_ACTIVE' };

    const turn = d.turn === 'b' ? 'b' : 'w';
    const expectedUid = turn === 'w' ? d.whiteUid : d.blackUid;
    if (expectedUid !== myUid) return { ok: false, reason: 'NOT_YOUR_TURN' };

    const chess = new Chess(String(d.fen || INITIAL_FEN));
    let move;
    try {
      move = chess.move({ from, to, promotion: promotion || 'q' });
    } catch {
      return { ok: false, reason: 'ILLEGAL_MOVE' };
    }
    if (!move) return { ok: false, reason: 'ILLEGAL_MOVE' };

    const nowMs = Date.now();
    const prevMoveAt = Number(d.lastMoveAtMs || nowMs);
    const elapsed = Math.max(0, nowMs - prevMoveAt);
    const incMs = Number(d.incrementSeconds ?? 0) * 1000;
    const prevMoves: string[] = Array.isArray(d.pgnMoves) ? d.pgnMoves.map(String) : [];
    const nextMoves = [...prevMoves, move.san];

    let whiteTimeMs = Number(d.whiteTimeMs ?? 300000);
    let blackTimeMs = Number(d.blackTimeMs ?? 300000);
    if (prevMoves.length >= 2) {
      if (turn === 'w') {
        whiteTimeMs = Math.max(0, whiteTimeMs - elapsed + incMs);
      } else {
        blackTimeMs = Math.max(0, blackTimeMs - elapsed + incMs);
      }
    }

    let status: OnlineMatchRecord['status'] = 'active';
    let winner: OnlineMatchRecord['winner'] = '';
    let endReason: OnlineMatchRecord['endReason'] = '';

    if (chess.isCheckmate()) {
      status = 'finished';
      winner = turn;
      endReason = 'checkmate';
    } else if (chess.isStalemate()) {
      status = 'finished';
      winner = 'draw';
      endReason = 'stalemate';
    } else if (chess.isDraw() || chess.isThreefoldRepetition() || chess.isInsufficientMaterial()) {
      status = 'finished';
      winner = 'draw';
      endReason = 'stalemate';
    }

    tx.update(ref, {
      fen: chess.fen(),
      pgnMoves: nextMoves,
      lastMove: `${from}${to}`,
      turn: chess.turn(),
      whiteTimeMs: Math.round(whiteTimeMs),
      blackTimeMs: Math.round(blackTimeMs),
      lastMoveAtMs: nowMs,
      status,
      winner,
      endReason,
      drawOfferBy: '',
      updatedAt: serverTimestamp(),
    });

    return { ok: true, san: move.san };
  });
}

export async function resignOnlineMatch(matchId: string, myUid: string): Promise<void> {
  const ref = doc(db, 'online_matches', matchId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const d = snap.data();
    if (d.status !== 'active') return;
    const myColor = d.whiteUid === myUid ? 'w' : d.blackUid === myUid ? 'b' : null;
    if (!myColor) return;
    tx.update(ref, {
      status: 'finished',
      winner: myColor === 'w' ? 'b' : 'w',
      endReason: 'resign',
      drawOfferBy: '',
      updatedAt: serverTimestamp(),
    });
  });
}

export async function offerOrRespondDraw(
  matchId: string,
  myUid: string,
  action: 'offer' | 'accept' | 'decline'
): Promise<void> {
  const ref = doc(db, 'online_matches', matchId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const d = snap.data();
    if (d.status !== 'active') return;
    const myColor = d.whiteUid === myUid ? 'w' : d.blackUid === myUid ? 'b' : null;
    if (!myColor) return;

    if (action === 'offer') {
      tx.update(ref, { drawOfferBy: myColor, updatedAt: serverTimestamp() });
    } else if (action === 'decline') {
      tx.update(ref, { drawOfferBy: '', updatedAt: serverTimestamp() });
    } else if (action === 'accept' && d.drawOfferBy && d.drawOfferBy !== myColor) {
      tx.update(ref, {
        status: 'finished',
        winner: 'draw',
        endReason: 'draw_agreement',
        drawOfferBy: '',
        updatedAt: serverTimestamp(),
      });
    }
  });
}

export async function claimOnlineTimeout(matchId: string): Promise<void> {
  const ref = doc(db, 'online_matches', matchId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const d = snap.data();
    if (d.status !== 'active') return;
    const movesCount = Array.isArray(d.pgnMoves) ? d.pgnMoves.length : 0;
    if (movesCount < 2) return;
    const turn = d.turn === 'b' ? 'b' : 'w';
    const elapsed = Math.max(0, Date.now() - Number(d.lastMoveAtMs || Date.now()));
    const remaining = turn === 'w' ? Number(d.whiteTimeMs) - elapsed : Number(d.blackTimeMs) - elapsed;
    if (remaining > 0) return;

    tx.update(ref, {
      status: 'finished',
      winner: turn === 'w' ? 'b' : 'w',
      endReason: 'timeout',
      whiteTimeMs: turn === 'w' ? 0 : Number(d.whiteTimeMs),
      blackTimeMs: turn === 'b' ? 0 : Number(d.blackTimeMs),
      drawOfferBy: '',
      updatedAt: serverTimestamp(),
    });
  });
}

export async function reportOnlineAntiCheatStrike(
  matchId: string,
  violatorUid: string,
  notice: string,
  meta?: {
    violatorName?: string;
    violatorEmail?: string;
    reasonAr?: string;
    reasonEn?: string;
    source?: AntiCheatSource;
  }
): Promise<{ flags: number; forfeited: boolean }> {
  const ref = doc(db, 'online_matches', matchId);
  const outcome = await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return null;
    const d = snap.data();
    if (d.status !== 'active') return null;
    const isWhite = d.whiteUid === violatorUid;
    const isBlack = d.blackUid === violatorUid;
    if (!isWhite && !isBlack) return null;

    const currentFlags = isWhite ? Number(d.whiteCheatFlags ?? 0) : Number(d.blackCheatFlags ?? 0);
    const nextFlags = Math.min(10, currentFlags + 1);
    const forfeited = nextFlags >= 3;

    tx.update(ref, {
      ...(isWhite ? { whiteCheatFlags: nextFlags } : { blackCheatFlags: nextFlags }),
      cheatNotice: notice.slice(0, 200),
      ...(forfeited
        ? {
            status: 'finished',
            winner: isWhite ? 'b' : 'w',
            endReason: 'anticheat_forfeit',
            drawOfferBy: '',
          }
        : {}),
      updatedAt: serverTimestamp(),
    });

    return {
      flags: nextFlags,
      forfeited,
      violatorName: String((isWhite ? d.whiteName : d.blackName) || meta?.violatorName || 'Player'),
      opponentUid: String((isWhite ? d.blackUid : d.whiteUid) || ''),
      opponentName: String((isWhite ? d.blackName : d.whiteName) || 'Opponent'),
      fen: String(d.fen || INITIAL_FEN),
    };
  });

  if (!outcome) {
    return { flags: 0, forfeited: false };
  }

  // Send real-time Fair-Play violation alert message directly to Platform Admin
  try {
    const alertId = `ac_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    await setDoc(doc(db, 'anticheat_alerts', alertId), {
      alertId,
      matchId: matchId.slice(0, 128),
      violatorUid: violatorUid.slice(0, 128),
      violatorName: (meta?.violatorName || outcome.violatorName || 'Player').slice(0, 40),
      violatorEmail: (meta?.violatorEmail || '').slice(0, 160),
      opponentUid: outcome.opponentUid.slice(0, 128),
      opponentName: outcome.opponentName.slice(0, 40),
      reasonAr: (meta?.reasonAr || notice || 'مخالفة قواعد اللعب النظيف').slice(0, 240),
      reasonEn: (meta?.reasonEn || notice || 'Fair-play policy violation').slice(0, 240),
      source: meta?.source || 'tab_switch',
      strikeCount: outcome.flags,
      forfeited: outcome.forfeited,
      fen: outcome.fen.slice(0, 150),
      status: 'unread',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Could not persist admin anti-cheat alert:', err);
  }

  return { flags: outcome.flags, forfeited: outcome.forfeited };
}

// ---------- Admin Fair-Play Alerts ----------

export function subscribeAntiCheatAlerts(
  onData: (alerts: AntiCheatAlertRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'anticheat_alerts'),
    orderBy('createdAt', 'desc'),
    limit(80)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: AntiCheatAlertRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          alertId: String(data.alertId || d.id),
          matchId: String(data.matchId || ''),
          violatorUid: String(data.violatorUid || ''),
          violatorName: String(data.violatorName || 'Player'),
          violatorEmail: String(data.violatorEmail || ''),
          opponentUid: String(data.opponentUid || ''),
          opponentName: String(data.opponentName || ''),
          reasonAr: String(data.reasonAr || ''),
          reasonEn: String(data.reasonEn || ''),
          source: (data.source as AntiCheatSource) || 'tab_switch',
          strikeCount: Number(data.strikeCount ?? 1),
          forfeited: Boolean(data.forfeited),
          fen: String(data.fen || ''),
          status: data.status === 'reviewed' ? 'reviewed' : 'unread',
          createdAtMs: tsToMillis(data.createdAt),
        };
      });
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export async function markAntiCheatAlertReviewed(alertId: string): Promise<void> {
  await updateDoc(doc(db, 'anticheat_alerts', alertId), { status: 'reviewed' });
}

export async function deleteAntiCheatAlert(alertId: string): Promise<void> {
  await deleteDoc(doc(db, 'anticheat_alerts', alertId));
}

// ---------- Private In-Match Player Chat ----------

export function subscribeMatchChat(
  matchId: string,
  onData: (messages: OnlineMatchChatMessage[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'online_matches', matchId, 'chat'),
    orderBy('createdAt', 'asc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: OnlineMatchChatMessage[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          senderUid: String(data.senderUid || ''),
          senderName: String(data.senderName || 'Player'),
          text: String(data.text || ''),
          timestamp: tsToMillis(data.createdAt),
        };
      });
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export async function sendMatchChatMessage(
  matchId: string,
  profile: MemberProfile,
  text: string
): Promise<void> {
  const cleaned = text.trim().slice(0, 500);
  if (!cleaned) return;
  const msgId = `mc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  await setDoc(doc(db, 'online_matches', matchId, 'chat', msgId), {
    senderUid: profile.uid,
    senderName: profile.displayName.slice(0, 40) || 'Player',
    text: cleaned,
    createdAt: serverTimestamp(),
  });
}

// ---------- Global Community Chat ----------

export function subscribeGlobalChat(
  onData: (messages: GlobalChatMessage[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'global_chat'), orderBy('createdAt', 'desc'), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            authorUid: String(data.authorUid || ''),
            authorName: String(data.authorName || 'Player'),
            authorAvatar: String(data.authorAvatar || ''),
            authorRating: Number(data.authorRating ?? 1400),
            authorLevel: Number(data.authorLevel ?? 2),
            text: String(data.text || ''),
            timestamp: tsToMillis(data.createdAt),
          };
        })
        .reverse();
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export async function sendGlobalChatMessage(profile: MemberProfile, text: string): Promise<void> {
  const cleaned = text.trim().slice(0, 500);
  if (!cleaned) return;
  const msgId = `gc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  await setDoc(doc(db, 'global_chat', msgId), {
    authorUid: profile.uid,
    authorName: profile.displayName.slice(0, 40),
    authorAvatar: cleanAvatarRef(profile.avatarUrl),
    authorRating: Math.round(profile.rating),
    authorLevel: Math.max(1, getPlayerRank(profile.rating).level),
    text: cleaned,
    createdAt: serverTimestamp(),
  });
}

export async function deleteGlobalChatMessage(msgId: string): Promise<void> {
  await deleteDoc(doc(db, 'global_chat', msgId));
}

// ---------- Private 1-on-1 Direct Messages ----------

export function getDmThreadId(uidA: string, uidB: string): string {
  const [first, second] = [uidA, uidB].sort();
  return `${first}_${second}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
}

export function subscribeDmThreads(
  uid: string,
  onData: (threads: DmThread[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'dm_threads'),
    where('participants', 'array-contains', uid),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: DmThread[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            participants: Array.isArray(data.participants) ? data.participants.map(String) : [],
            participantNames:
              data.participantNames && typeof data.participantNames === 'object'
                ? (data.participantNames as Record<string, string>)
                : {},
            participantAvatars:
              data.participantAvatars && typeof data.participantAvatars === 'object'
                ? (data.participantAvatars as Record<string, string>)
                : {},
            lastMessage: String(data.lastMessage || ''),
            lastSenderUid: String(data.lastSenderUid || ''),
            updatedAtMs: tsToMillis(data.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export async function ensureDmThread(
  me: MemberProfile,
  other: { uid: string; displayName: string; avatarUrl?: string }
): Promise<string> {
  const threadId = getDmThreadId(me.uid, other.uid);
  const ref = doc(db, 'dm_threads', threadId);
  const existing = await getDoc(ref);
  if (!existing.exists()) {
    const participants = [me.uid, other.uid].sort();
    const now = serverTimestamp();
    await setDoc(ref, {
      participants,
      participantNames: {
        [me.uid]: me.displayName.slice(0, 40),
        [other.uid]: other.displayName.slice(0, 40),
      },
      participantAvatars: {
        [me.uid]: cleanAvatarRef(me.avatarUrl),
        [other.uid]: cleanAvatarRef(other.avatarUrl),
      },
      lastMessage: '',
      lastSenderUid: '',
      createdAt: now,
      updatedAt: now,
    });
  }
  return threadId;
}

export function subscribeDmMessages(
  threadId: string,
  onData: (messages: DmMessage[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'dm_threads', threadId, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            senderUid: String(data.senderUid || ''),
            senderName: String(data.senderName || 'Player'),
            text: String(data.text || ''),
            timestamp: tsToMillis(data.createdAt),
          };
        })
        .reverse();
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export async function sendDmMessage(
  threadId: string,
  me: MemberProfile,
  other: { uid: string; displayName: string; avatarUrl?: string },
  text: string
): Promise<void> {
  const cleaned = text.trim().slice(0, 600);
  if (!cleaned) return;
  await ensureDmThread(me, other);

  const msgId = `dm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const now = serverTimestamp();
  const batch = writeBatch(db);

  batch.set(doc(db, 'dm_threads', threadId, 'messages', msgId), {
    senderUid: me.uid,
    senderName: me.displayName.slice(0, 40),
    text: cleaned,
    createdAt: now,
  });

  batch.update(doc(db, 'dm_threads', threadId), {
    participantNames: {
      [me.uid]: me.displayName.slice(0, 40),
      [other.uid]: other.displayName.slice(0, 40),
    },
    participantAvatars: {
      [me.uid]: cleanAvatarRef(me.avatarUrl),
      [other.uid]: cleanAvatarRef(other.avatarUrl),
    },
    lastMessage: cleaned.slice(0, 240),
    lastSenderUid: me.uid,
    updatedAt: now,
  });

  await batch.commit();
}

// ---------- Chess Social Feed (Posts, Compressed Photos, Likes, Comments) ----------

export async function compressPostImage(file: File): Promise<string> {
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('IMAGE_LOAD_FAILED'));
      el.src = bitmapUrl;
    });

    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('CANVAS_UNAVAILABLE');
    ctx.drawImage(img, 0, 0, width, height);

    const formats = ['image/webp', 'image/jpeg'];
    for (const mime of formats) {
      for (const quality of [0.82, 0.68, 0.55, 0.42, 0.3]) {
        const dataUrl = canvas.toDataURL(mime, quality);
        if (
          dataUrl.startsWith(`data:${mime};base64,`) &&
          dataUrl.length <= 125000
        ) {
          return dataUrl;
        }
      }
    }

    // Final downscaled fallback if very dense photo
    canvas.width = Math.max(1, Math.round(width * 0.6));
    canvas.height = Math.max(1, Math.round(height * 0.6));
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const fallback = canvas.toDataURL('image/jpeg', 0.45);
    if (fallback.length > 135000) {
      throw new Error('IMAGE_TOO_LARGE');
    }
    return fallback;
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export function subscribeSocialPosts(
  onData: (posts: SocialPost[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'social_posts'), orderBy('createdAt', 'desc'), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      const list: SocialPost[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          authorUid: String(data.authorUid || ''),
          authorName: String(data.authorName || 'Player'),
          authorAvatar: String(data.authorAvatar || ''),
          authorRating: Number(data.authorRating ?? 1400),
          authorLevel: Number(data.authorLevel ?? 2),
          authorTitle: String(data.authorTitle || 'Member'),
          caption: String(data.caption || ''),
          imageDataUrl: String(data.imageDataUrl || ''),
          attachedFen: String(data.attachedFen || ''),
          category: (data.category as SocialPostCategory) || 'discussion',
          likesCount: Number(data.likesCount ?? 0),
          commentsCount: Number(data.commentsCount ?? 0),
          timestamp: tsToMillis(data.createdAt),
        };
      });
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export async function createSocialPost(
  profile: MemberProfile,
  payload: {
    caption: string;
    imageDataUrl?: string;
    attachedFen?: string;
    category: SocialPostCategory;
  }
): Promise<string> {
  const caption = payload.caption.trim().slice(0, 800);
  const imageDataUrl = payload.imageDataUrl || '';
  const attachedFen = (payload.attachedFen || '').trim().slice(0, 140);
  if (!caption && !imageDataUrl && !attachedFen) {
    throw new Error('EMPTY_POST');
  }

  const postId = `post_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const now = serverTimestamp();

  await setDoc(doc(db, 'social_posts', postId), {
    authorUid: profile.uid,
    authorName: profile.displayName.slice(0, 40),
    authorAvatar: cleanAvatarRef(profile.avatarUrl),
    authorRating: Math.round(profile.rating),
    authorLevel: Math.max(1, getPlayerRank(profile.rating).level),
    authorTitle: (profile.chessTitle || 'Member').slice(0, 32),
    caption,
    imageDataUrl,
    attachedFen,
    category: payload.category,
    likesCount: 0,
    commentsCount: 0,
    createdAt: now,
    updatedAt: now,
  });

  return postId;
}

export async function deleteSocialPost(postId: string): Promise<void> {
  await deleteDoc(doc(db, 'social_posts', postId));
}

export async function fetchMyLikedPostIds(postIds: string[], uid: string): Promise<Set<string>> {
  const liked = new Set<string>();
  await Promise.all(
    postIds.slice(0, 30).map(async (postId) => {
      try {
        const snap = await getDoc(doc(db, 'social_posts', postId, 'likes', uid));
        if (snap.exists()) liked.add(postId);
      } catch {
        // ignore
      }
    })
  );
  return liked;
}

export async function togglePostLike(postId: string, uid: string): Promise<boolean> {
  const postRef = doc(db, 'social_posts', postId);
  const likeRef = doc(db, 'social_posts', postId, 'likes', uid);
  return runTransaction(db, async (tx) => {
    const [postSnap, likeSnap] = await Promise.all([tx.get(postRef), tx.get(likeRef)]);
    if (!postSnap.exists()) return false;
    const currentLikes = Number(postSnap.data().likesCount ?? 0);
    if (likeSnap.exists()) {
      tx.delete(likeRef);
      tx.update(postRef, {
        likesCount: Math.max(0, currentLikes - 1),
        updatedAt: serverTimestamp(),
      });
      return false;
    } else {
      tx.set(likeRef, {
        uid,
        createdAt: serverTimestamp(),
      });
      tx.update(postRef, {
        likesCount: currentLikes + 1,
        updatedAt: serverTimestamp(),
      });
      return true;
    }
  });
}

export function subscribePostComments(
  postId: string,
  onData: (comments: SocialComment[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'social_posts', postId, 'comments'),
    orderBy('createdAt', 'asc'),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          authorUid: String(data.authorUid || ''),
          authorName: String(data.authorName || 'Player'),
          authorAvatar: String(data.authorAvatar || ''),
          authorRating: Number(data.authorRating ?? 1400),
          text: String(data.text || ''),
          timestamp: tsToMillis(data.createdAt),
        };
      });
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export async function addPostComment(
  postId: string,
  profile: MemberProfile,
  text: string
): Promise<void> {
  const cleaned = text.trim().slice(0, 400);
  if (!cleaned) return;
  const postRef = doc(db, 'social_posts', postId);
  const commentId = `c_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const commentRef = doc(db, 'social_posts', postId, 'comments', commentId);

  await runTransaction(db, async (tx) => {
    const postSnap = await tx.get(postRef);
    if (!postSnap.exists()) return;
    const count = Number(postSnap.data().commentsCount ?? 0);
    tx.set(commentRef, {
      authorUid: profile.uid,
      authorName: profile.displayName.slice(0, 40),
      authorAvatar: cleanAvatarRef(profile.avatarUrl),
      authorRating: Math.round(profile.rating),
      text: cleaned,
      createdAt: serverTimestamp(),
    });
    tx.update(postRef, {
      commentsCount: count + 1,
      updatedAt: serverTimestamp(),
    });
  });
}

export async function deletePostComment(postId: string, commentId: string): Promise<void> {
  const postRef = doc(db, 'social_posts', postId);
  const commentRef = doc(db, 'social_posts', postId, 'comments', commentId);
  await runTransaction(db, async (tx) => {
    const [postSnap, commentSnap] = await Promise.all([tx.get(postRef), tx.get(commentRef)]);
    if (!commentSnap.exists()) return;
    tx.delete(commentRef);
    if (postSnap.exists()) {
      const count = Number(postSnap.data().commentsCount ?? 0);
      tx.update(postRef, {
        commentsCount: Math.max(0, count - 1),
        updatedAt: serverTimestamp(),
      });
    }
  });
}

// ---------- Friendships & Friend Requests ----------

export function getFriendPairId(uidA: string, uidB: string): string {
  return [uidA, uidB]
    .sort()
    .join('_')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
}

function mapFriendship(id: string, data: Record<string, unknown>): FriendshipRecord {
  const users = Array.isArray(data.users) ? data.users.map(String) : [];
  const rawNames = (data.userNames as Record<string, string>) || {};
  const rawAvatars = (data.userAvatars as Record<string, string>) || {};
  const rawRatings = (data.userRatings as Record<string, number>) || {};

  return {
    pairId: String(data.pairId || id),
    users,
    requesterUid: String(data.requesterUid || ''),
    recipientUid: String(data.recipientUid || ''),
    userNames: rawNames,
    userAvatars: rawAvatars,
    userRatings: rawRatings,
    status: (data.status === 'accepted' ? 'accepted' : 'pending') as FriendshipStatus,
    updatedAtMs: tsToMillis(data.updatedAt),
  };
}

export function subscribeFriendships(
  uid: string,
  onData: (list: FriendshipRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'friendships'),
    where('users', 'array-contains', uid),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapFriendship(d.id, d.data()))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export async function sendFriendRequest(
  me: MemberProfile,
  target: { uid: string; displayName: string; avatarUrl?: string; rating?: number }
): Promise<FriendshipStatus> {
  if (!target.uid || target.uid === me.uid) {
    throw new Error('Invalid friend target.');
  }

  const pairId = getFriendPairId(me.uid, target.uid);
  const ref = doc(db, 'friendships', pairId);
  const existing = await getDoc(ref);

  if (existing.exists()) {
    const data = existing.data();
    if (data.status === 'accepted') {
      return 'accepted';
    }
    // If target already sent us a pending request, sending back accepts it cleanly
    if (data.status === 'pending' && data.recipientUid === me.uid) {
      await acceptFriendRequest(pairId, me, target.uid, data);
      return 'accepted';
    }
    return 'pending';
  }

  const sortedUsers = [me.uid, target.uid].sort();
  await setDoc(ref, {
    pairId,
    users: sortedUsers,
    requesterUid: me.uid,
    recipientUid: target.uid,
    userNames: {
      [me.uid]: me.displayName.slice(0, 40),
      [target.uid]: target.displayName.slice(0, 40),
    },
    userAvatars: {
      [me.uid]: cleanAvatarRef(me.avatarUrl),
      [target.uid]: cleanAvatarRef(target.avatarUrl),
    },
    userRatings: {
      [me.uid]: Math.round(me.rating || 1400),
      [target.uid]: Math.round(target.rating || 1400),
    },
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return 'pending';
}

export async function acceptFriendRequest(
  pairId: string,
  me: MemberProfile,
  otherUid: string,
  existingData?: Record<string, unknown>
): Promise<void> {
  const ref = doc(db, 'friendships', pairId);
  const sourceData = existingData ?? (await getDoc(ref)).data();
  if (!sourceData) return;

  const prevNames = (sourceData.userNames as Record<string, string>) || {};
  const prevAvatars = (sourceData.userAvatars as Record<string, string>) || {};
  const prevRatings = (sourceData.userRatings as Record<string, number>) || {};

  await updateDoc(ref, {
    status: 'accepted',
    userNames: {
      ...prevNames,
      [otherUid]: prevNames[otherUid] || 'Player',
      [me.uid]: me.displayName.slice(0, 40),
    },
    userAvatars: {
      ...prevAvatars,
      [otherUid]: prevAvatars[otherUid] || '',
      [me.uid]: cleanAvatarRef(me.avatarUrl),
    },
    userRatings: {
      ...prevRatings,
      [otherUid]: Number(prevRatings[otherUid] ?? 1400),
      [me.uid]: Math.round(me.rating || 1400),
    },
    updatedAt: serverTimestamp(),
  });
}

export async function removeFriendship(pairId: string): Promise<void> {
  if (!pairId) return;
  await deleteDoc(doc(db, 'friendships', pairId));
}


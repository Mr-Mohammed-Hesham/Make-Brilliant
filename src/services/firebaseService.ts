import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, retryFirestoreOp } from '../firebase';
import {
  AppConfig,
  CustomPuzzleRecord,
  isAdminEmail,
  MemberProfile,
  PublicLeaderboardEntry,
  Puzzle,
  PuzzleAttemptRecord,
  SkillTier,
} from '../types/chess';
import {
  calculateEloDelta,
  calculatePvpEloDelta,
  getPlayerRank,
  getSkillTierFromElo,
  getTodayDateStr,
  SKILL_TIER_META,
} from '../utils/storage';

export function normalizeDisplayName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

export async function encodeUsernameKey(displayName: string): Promise<string> {
  const normalized = normalizeDisplayName(displayName).toLowerCase();
  const bytes = new TextEncoder().encode(normalized);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hashBuf = await crypto.subtle.digest('SHA-256', bytes);
    const hex = Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `u_${hex}`;
  }
  let h = 2166136261;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 16777619);
  }
  return `u_${(h >>> 0).toString(16)}_${bytes.length}`;
}

export function sanitizeAvatarUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed || trimmed === 'custom') return trimmed;
  if (/^\/src\/assets\/images\/[a-zA-Z0-9_\-.]+$/.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString().slice(0, 512);
    }
  } catch {
    // invalid URL
  }
  return '';
}

function parseSkillTier(val: unknown, fallbackRating: number): SkillTier {
  if (val === 'beginner' || val === 'intermediate' || val === 'professional') {
    return val;
  }
  return getSkillTierFromElo(fallbackRating);
}

function mapUserDoc(data: Record<string, unknown>, customAvatarDataUrl?: string): MemberProfile {
  const rating = Number(data.rating ?? 1400);
  const skillTier = parseSkillTier(data.skillTier, rating);
  const initialSkillTier = parseSkillTier(data.initialSkillTier, rating);
  const onboardingCompleted =
    typeof data.onboardingCompleted === 'boolean' ? data.onboardingCompleted : true;

  return {
    uid: String(data.uid || ''),
    email: String(data.email || ''),
    displayName: String(data.displayName || 'Member'),
    usernameKey: String(data.usernameKey || ''),
    avatarUrl: String(data.avatarUrl || ''),
    customAvatarDataUrl,
    country: String(data.country || ''),
    bio: String(data.bio || ''),
    favoriteOpening: String(data.favoriteOpening || ''),
    chessTitle: String(data.chessTitle || 'Member'),
    status: data.status === 'suspended' ? 'suspended' : 'active',
    rating,
    peakRating: Number(data.peakRating ?? rating),
    level: Number(data.level ?? getPlayerRank(rating).level),
    skillTier,
    initialSkillTier,
    onboardingCompleted,
    puzzlesAttempted: Number(data.puzzlesAttempted ?? 0),
    puzzlesSolved: Number(data.puzzlesSolved ?? 0),
    brilliantMovesFound: Number(data.brilliantMovesFound ?? 0),
    currentStreak: Number(data.currentStreak ?? 0),
    bestStreak: Number(data.bestStreak ?? 0),
    matchesPlayed: Number(data.matchesPlayed ?? 0),
    matchWins: Number(data.matchWins ?? 0),
    currentWinStreak: Number(data.currentWinStreak ?? 0),
    bestWinStreak: Number(data.bestWinStreak ?? 0),
    dailyPuzzlesCount: Number(data.dailyPuzzlesCount ?? 0),
    dailyPuzzlesDate: String(data.dailyPuzzlesDate || ''),
    bestDailyPuzzles: Number(data.bestDailyPuzzles ?? 0),
    totalTimeSeconds: Number(data.totalTimeSeconds ?? 0),
  };
}

export async function fetchCustomAvatar(uid: string): Promise<string | undefined> {
  const path = `userAvatars/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'userAvatars', uid));
    if (snap.exists()) {
      const dataUrl = snap.data()?.dataUrl;
      if (typeof dataUrl === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(dataUrl)) {
        return dataUrl;
      }
    }
    return undefined;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchAppConfig(): Promise<AppConfig> {
  const fallback: AppConfig = {
    announcementAr: '',
    announcementEn: '',
    featuredPuzzleId: '',
    allowNewSignups: true,
    updatedBy: '',
  };
  try {
    const snap = await getDoc(doc(db, 'appConfig', 'global'));
    if (!snap.exists()) return fallback;
    const d = snap.data();
    return {
      announcementAr: String(d.announcementAr || ''),
      announcementEn: String(d.announcementEn || ''),
      featuredPuzzleId: String(d.featuredPuzzleId || ''),
      allowNewSignups: d.allowNewSignups !== false,
      updatedBy: String(d.updatedBy || ''),
    };
  } catch {
    return fallback;
  }
}

export async function ensureMemberProfile(user: User): Promise<MemberProfile> {
  const userPath = `users/${user.uid}`;
  let existingSnap;
  try {
    existingSnap = await retryFirestoreOp(() => getDoc(doc(db, 'users', user.uid)));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (existingSnap.exists()) {
    const raw = existingSnap.data();
    const customAvatar =
      raw.avatarUrl === 'custom' ? await fetchCustomAvatar(user.uid) : undefined;
    return mapUserDoc(raw, customAvatar);
  }

  const config = await fetchAppConfig();
  if (!config.allowNewSignups && !isAdminEmail(user.email)) {
    throw new Error('SIGNUPS_DISABLED');
  }

  const baseRaw = normalizeDisplayName(
    user.displayName || (user.email ? user.email.split('@')[0] : 'Player')
  );
  let candidateName = baseRaw.slice(0, 32);
  if (candidateName.length < 2) candidateName = `Player_${user.uid.slice(0, 4)}`;

  let candidateKey = await encodeUsernameKey(candidateName);
  try {
    const existingNameSnap = await getDoc(doc(db, 'usernames', candidateKey));
    if (existingNameSnap.exists() && existingNameSnap.data()?.ownerUid !== user.uid) {
      candidateName = `${candidateName.slice(0, 26)}_${user.uid.slice(0, 4)}`;
      candidateKey = await encodeUsernameKey(candidateName);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `usernames/${candidateKey}`);
  }

  const cleanPhoto = sanitizeAvatarUrl(user.photoURL || '');
  const email = user.email || '';
  const today = getTodayDateStr();
  const defaultRating = SKILL_TIER_META.intermediate.initialElo;
  const defaultLevel = getPlayerRank(defaultRating).level;

  try {
    await runTransaction(db, async (tx) => {
      const userRef = doc(db, 'users', user.uid);
      const nameRef = doc(db, 'usernames', candidateKey);
      const uSnap = await tx.get(userRef);
      if (uSnap.exists()) return;

      const nSnap = await tx.get(nameRef);
      let finalName = candidateName;
      let finalKey = candidateKey;
      if (nSnap.exists() && nSnap.data()?.ownerUid !== user.uid) {
        finalName = `${candidateName.slice(0, 22)}_${user.uid.slice(0, 6)}`;
        finalKey = await encodeUsernameKey(finalName);
      }

      const now = serverTimestamp();
      tx.set(doc(db, 'usernames', finalKey), {
        ownerUid: user.uid,
        displayName: finalName,
        avatarUrl: cleanPhoto,
        rating: defaultRating,
        level: defaultLevel,
        skillTier: 'intermediate',
        puzzlesSolved: 0,
        brilliantMovesFound: 0,
        matchesPlayed: 0,
        matchWins: 0,
        currentWinStreak: 0,
        bestWinStreak: 0,
        dailyPuzzlesCount: 0,
        dailyPuzzlesDate: today,
        bestDailyPuzzles: 0,
        updatedAt: now,
      });

      tx.set(userRef, {
        uid: user.uid,
        email,
        displayName: finalName,
        usernameKey: finalKey,
        avatarUrl: cleanPhoto,
        country: '',
        bio: '',
        favoriteOpening: '',
        chessTitle: 'Member',
        status: 'active',
        rating: defaultRating,
        peakRating: defaultRating,
        level: defaultLevel,
        skillTier: 'intermediate',
        initialSkillTier: 'intermediate',
        onboardingCompleted: false,
        puzzlesAttempted: 0,
        puzzlesSolved: 0,
        brilliantMovesFound: 0,
        currentStreak: 0,
        bestStreak: 0,
        matchesPlayed: 0,
        matchWins: 0,
        currentWinStreak: 0,
        bestWinStreak: 0,
        dailyPuzzlesCount: 0,
        dailyPuzzlesDate: today,
        bestDailyPuzzles: 0,
        totalTimeSeconds: 0,
        createdAt: now,
        updatedAt: now,
      });
    });

    const createdSnap = await getDoc(doc(db, 'users', user.uid));
    return mapUserDoc(createdSnap.data() || {});
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function selectInitialSkillTier(
  profile: MemberProfile,
  tier: SkillTier
): Promise<MemberProfile> {
  const meta = SKILL_TIER_META[tier];
  const startElo = meta.initialElo;
  const newLevel = getPlayerRank(startElo).level;

  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.update(doc(db, 'users', profile.uid), {
    rating: startElo,
    peakRating: startElo,
    level: newLevel,
    skillTier: tier,
    initialSkillTier: tier,
    onboardingCompleted: true,
    updatedAt: now,
  });

  if (profile.usernameKey) {
    batch.set(doc(db, 'usernames', profile.usernameKey), {
      ownerUid: profile.uid,
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
      rating: startElo,
      level: newLevel,
      skillTier: tier,
      puzzlesSolved: profile.puzzlesSolved,
      brilliantMovesFound: profile.brilliantMovesFound,
      matchesPlayed: profile.matchesPlayed,
      matchWins: profile.matchWins,
      currentWinStreak: profile.currentWinStreak,
      bestWinStreak: profile.bestWinStreak,
      dailyPuzzlesCount: profile.dailyPuzzlesCount,
      dailyPuzzlesDate: profile.dailyPuzzlesDate || getTodayDateStr(),
      bestDailyPuzzles: profile.bestDailyPuzzles,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${profile.uid}`);
  }

  return {
    ...profile,
    rating: startElo,
    peakRating: startElo,
    level: newLevel,
    skillTier: tier,
    initialSkillTier: tier,
    onboardingCompleted: true,
  };
}

export async function fetchMemberAttempts(uid: string): Promise<PuzzleAttemptRecord[]> {
  const path = `users/${uid}/attempts`;
  try {
    const q = query(
      collection(db, 'users', uid, 'attempts'),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snap = await retryFirestoreOp(() => getDocs(q));
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
      return {
        id: d.id,
        puzzleId: String(data.puzzleId || ''),
        puzzleTitleAr: String(data.puzzleTitleAr || ''),
        puzzleTitleEn: String(data.puzzleTitleEn || ''),
        theme: data.theme,
        puzzleRating: Number(data.puzzleRating ?? 1400),
        solved: Boolean(data.solved),
        firstTryBrilliant: Boolean(data.firstTryBrilliant),
        mistakesCount: Number(data.mistakesCount ?? 0),
        hintsUsed: Number(data.hintsUsed ?? 0),
        timeSeconds: Number(data.timeSeconds ?? 0),
        ratingDelta: Number(data.ratingDelta ?? 0),
        ratingAfter: Number(data.ratingAfter ?? 1400),
        sacrificedPiece: data.sacrificedPiece || 'Q',
        timestamp: ts,
      } as PuzzleAttemptRecord;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function checkUsernameAvailable(
  displayName: string,
  currentUid: string
): Promise<{ available: boolean; key: string }> {
  const cleaned = normalizeDisplayName(displayName);
  if (cleaned.length < 2 || cleaned.length > 40) {
    return { available: false, key: '' };
  }
  const key = await encodeUsernameKey(cleaned);
  try {
    const snap = await getDoc(doc(db, 'usernames', key));
    if (!snap.exists()) return { available: true, key };
    return { available: snap.data()?.ownerUid === currentUid, key };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `usernames/${key}`);
  }
}

export async function updateMemberProfile(
  current: MemberProfile,
  updates: {
    displayName: string;
    avatarUrl: string;
    customAvatarDataUrl?: string;
    country: string;
    bio: string;
    favoriteOpening: string;
  }
): Promise<MemberProfile> {
  const cleanName = normalizeDisplayName(updates.displayName).slice(0, 40);
  if (cleanName.length < 2) {
    throw new Error('NAME_TOO_SHORT');
  }
  const newKey = await encodeUsernameKey(cleanName);
  const cleanCountry = updates.country.trim().slice(0, 60);
  const cleanBio = updates.bio.trim().slice(0, 240);
  const cleanOpening = updates.favoriteOpening.trim().slice(0, 100);

  let finalAvatarUrl = sanitizeAvatarUrl(updates.avatarUrl);
  let nextCustomAvatar = current.customAvatarDataUrl;

  if (
    updates.avatarUrl === 'custom' &&
    updates.customAvatarDataUrl &&
    /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(updates.customAvatarDataUrl) &&
    updates.customAvatarDataUrl.length <= 32000
  ) {
    finalAvatarUrl = 'custom';
    nextCustomAvatar = updates.customAvatarDataUrl;
    try {
      await setDoc(doc(db, 'userAvatars', current.uid), {
        ownerUid: current.uid,
        dataUrl: updates.customAvatarDataUrl,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `userAvatars/${current.uid}`);
    }
  } else if (finalAvatarUrl !== 'custom') {
    nextCustomAvatar = undefined;
  }

  const userPath = `users/${current.uid}`;
  try {
    await runTransaction(db, async (tx) => {
      const userRef = doc(db, 'users', current.uid);
      const newNameRef = doc(db, 'usernames', newKey);

      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('USER_NOT_FOUND');

      const nameSnap = await tx.get(newNameRef);
      if (nameSnap.exists() && nameSnap.data()?.ownerUid !== current.uid) {
        throw new Error('USERNAME_TAKEN');
      }

      const oldKey = String(userSnap.data()?.usernameKey || current.usernameKey);
      if (oldKey && oldKey !== newKey) {
        tx.delete(doc(db, 'usernames', oldKey));
      }

      const uData = userSnap.data();
      const ratingVal = Number(uData?.rating ?? current.rating);
      const now = serverTimestamp();

      tx.set(newNameRef, {
        ownerUid: current.uid,
        displayName: cleanName,
        avatarUrl: finalAvatarUrl,
        rating: ratingVal,
        level: Number(uData?.level ?? current.level),
        skillTier: parseSkillTier(uData?.skillTier, ratingVal),
        puzzlesSolved: Number(uData?.puzzlesSolved ?? current.puzzlesSolved),
        brilliantMovesFound: Number(
          uData?.brilliantMovesFound ?? current.brilliantMovesFound
        ),
        matchesPlayed: Number(uData?.matchesPlayed ?? current.matchesPlayed),
        matchWins: Number(uData?.matchWins ?? current.matchWins),
        currentWinStreak: Number(uData?.currentWinStreak ?? current.currentWinStreak),
        bestWinStreak: Number(uData?.bestWinStreak ?? current.bestWinStreak),
        dailyPuzzlesCount: Number(uData?.dailyPuzzlesCount ?? current.dailyPuzzlesCount),
        dailyPuzzlesDate: String(uData?.dailyPuzzlesDate || current.dailyPuzzlesDate || getTodayDateStr()),
        bestDailyPuzzles: Number(uData?.bestDailyPuzzles ?? current.bestDailyPuzzles),
        updatedAt: now,
      });

      tx.update(userRef, {
        displayName: cleanName,
        usernameKey: newKey,
        avatarUrl: finalAvatarUrl,
        country: cleanCountry,
        bio: cleanBio,
        favoriteOpening: cleanOpening,
        updatedAt: now,
      });
    });
  } catch (error) {
    if (error instanceof Error && (error.message === 'USERNAME_TAKEN' || error.message === 'NAME_TOO_SHORT')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }

  return {
    ...current,
    displayName: cleanName,
    usernameKey: newKey,
    avatarUrl: finalAvatarUrl,
    customAvatarDataUrl: nextCustomAvatar,
    country: cleanCountry,
    bio: cleanBio,
    favoriteOpening: cleanOpening,
  };
}

export async function recordMemberPuzzleAttempt(
  profile: MemberProfile,
  puzzle: Puzzle,
  outcome: {
    solved: boolean;
    firstTryBrilliant: boolean;
    mistakesCount: number;
    hintsUsed: number;
    timeSeconds: number;
  }
): Promise<{ updatedProfile: MemberProfile; attempt: PuzzleAttemptRecord; ratingDelta: number }> {
  const ratingDelta = calculateEloDelta(
    profile.rating,
    puzzle.rating,
    outcome.solved,
    outcome.mistakesCount,
    outcome.hintsUsed
  );
  const newRating = Math.round(Math.max(800, Math.min(3500, profile.rating + ratingDelta)));
  const newPeak = Math.round(Math.max(profile.peakRating, newRating));
  const newLevel = getPlayerRank(newRating).level;
  const newSkillTier = getSkillTierFromElo(newRating);
  const newStreak =
    outcome.solved && outcome.mistakesCount === 0
      ? profile.currentStreak + 1
      : outcome.solved
      ? profile.currentStreak
      : 0;
  const newBestStreak = Math.max(profile.bestStreak, newStreak);
  const timeSec = Math.max(1, Math.min(86400, Math.round(outcome.timeSeconds)));
  const newAttempted = profile.puzzlesAttempted + 1;
  const newSolved = profile.puzzlesSolved + (outcome.solved ? 1 : 0);
  const newBrilliants = profile.brilliantMovesFound + (outcome.firstTryBrilliant ? 1 : 0);
  const newTotalTime = profile.totalTimeSeconds + timeSec;

  const today = getTodayDateStr();
  const prevTodayCount = profile.dailyPuzzlesDate === today ? profile.dailyPuzzlesCount : 0;
  const nextDailyCount = outcome.solved ? prevTodayCount + 1 : prevTodayCount;
  const nextBestDaily = Math.max(profile.bestDailyPuzzles, nextDailyCount);

  const attemptId = `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.update(doc(db, 'users', profile.uid), {
    rating: newRating,
    peakRating: newPeak,
    level: newLevel,
    skillTier: newSkillTier,
    puzzlesAttempted: newAttempted,
    puzzlesSolved: newSolved,
    brilliantMovesFound: newBrilliants,
    currentStreak: newStreak,
    bestStreak: newBestStreak,
    dailyPuzzlesCount: nextDailyCount,
    dailyPuzzlesDate: today,
    bestDailyPuzzles: nextBestDaily,
    totalTimeSeconds: newTotalTime,
    updatedAt: now,
  });

  if (profile.usernameKey) {
    batch.set(doc(db, 'usernames', profile.usernameKey), {
      ownerUid: profile.uid,
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
      rating: newRating,
      level: newLevel,
      skillTier: newSkillTier,
      puzzlesSolved: newSolved,
      brilliantMovesFound: newBrilliants,
      matchesPlayed: profile.matchesPlayed,
      matchWins: profile.matchWins,
      currentWinStreak: profile.currentWinStreak,
      bestWinStreak: profile.bestWinStreak,
      dailyPuzzlesCount: nextDailyCount,
      dailyPuzzlesDate: today,
      bestDailyPuzzles: nextBestDaily,
      updatedAt: now,
    });
  }

  batch.set(doc(db, 'users', profile.uid, 'attempts', attemptId), {
    ownerUid: profile.uid,
    puzzleId: puzzle.id,
    puzzleTitleAr: puzzle.titleAr.slice(0, 180),
    puzzleTitleEn: puzzle.titleEn.slice(0, 180),
    theme: puzzle.theme,
    puzzleRating: puzzle.rating,
    solved: outcome.solved,
    firstTryBrilliant: outcome.firstTryBrilliant,
    mistakesCount: Math.min(500, outcome.mistakesCount),
    hintsUsed: Math.min(500, outcome.hintsUsed),
    timeSeconds: timeSec,
    ratingDelta: Math.max(-200, Math.min(200, ratingDelta)),
    ratingAfter: newRating,
    sacrificedPiece: puzzle.sacrificedPiece,
    createdAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${profile.uid}`);
  }

  return {
    updatedProfile: {
      ...profile,
      rating: newRating,
      peakRating: newPeak,
      level: newLevel,
      skillTier: newSkillTier,
      puzzlesAttempted: newAttempted,
      puzzlesSolved: newSolved,
      brilliantMovesFound: newBrilliants,
      currentStreak: newStreak,
      bestStreak: newBestStreak,
      dailyPuzzlesCount: nextDailyCount,
      dailyPuzzlesDate: today,
      bestDailyPuzzles: nextBestDaily,
      totalTimeSeconds: newTotalTime,
    },
    attempt: {
      id: attemptId,
      puzzleId: puzzle.id,
      puzzleTitleAr: puzzle.titleAr,
      puzzleTitleEn: puzzle.titleEn,
      theme: puzzle.theme,
      puzzleRating: puzzle.rating,
      solved: outcome.solved,
      firstTryBrilliant: outcome.firstTryBrilliant,
      mistakesCount: outcome.mistakesCount,
      hintsUsed: outcome.hintsUsed,
      timeSeconds: timeSec,
      ratingDelta,
      ratingAfter: newRating,
      sacrificedPiece: puzzle.sacrificedPiece,
      timestamp: Date.now(),
    },
    ratingDelta,
  };
}

export interface MatchOutcomeResult {
  updatedProfile: MemberProfile;
  ratingDelta: number;
  calibratedFromTier: SkillTier | null;
  calibratedToTier: SkillTier | null;
}

export async function recordMatchOutcome(
  profile: MemberProfile,
  outcome: {
    won: boolean;
    draw: boolean;
    opponentRating: number;
    isOnlinePvp: boolean;
    ranked?: boolean;
  }
): Promise<MatchOutcomeResult> {
  const userRef = doc(db, 'users', profile.uid);
  let resultMeta: MatchOutcomeResult | null = null;

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      const u = snap.exists() ? snap.data() : {};
      const currRating = Number(u.rating ?? profile.rating);
      const currPeak = Number(u.peakRating ?? currRating);
      const currMatches = Number(u.matchesPlayed ?? profile.matchesPlayed ?? 0);
      const currWins = Number(u.matchWins ?? profile.matchWins ?? 0);
      const currWinStreak = Number(u.currentWinStreak ?? profile.currentWinStreak ?? 0);
      const currBestWinStreak = Number(u.bestWinStreak ?? profile.bestWinStreak ?? 0);
      const currTier = parseSkillTier(u.skillTier, currRating);
      const initTier = parseSkillTier(u.initialSkillTier, currRating);
      const usernameKey = String(u.usernameKey || profile.usernameKey);

      const score: 1 | 0.5 | 0 = outcome.won ? 1 : outcome.draw ? 0.5 : 0;
      const kFactor = outcome.isOnlinePvp ? 32 : 24;
      const rawDelta =
        outcome.ranked === false
          ? 0
          : calculatePvpEloDelta(currRating, outcome.opponentRating, score, kFactor);

      let nextRating = Math.round(Math.max(800, Math.min(3500, currRating + rawDelta)));
      let nextSkillTier = getSkillTierFromElo(nextRating);
      let calibratedFromTier: SkillTier | null = null;
      let calibratedToTier: SkillTier | null = null;

      // First-match skill tier calibration: losing the first match demotes Professional -> Intermediate (or Intermediate -> Beginner)
      if (currMatches === 0 && !outcome.won && !outcome.draw) {
        if (currTier === 'professional' || initTier === 'professional') {
          calibratedFromTier = 'professional';
          calibratedToTier = 'intermediate';
          nextRating = Math.round(Math.min(1380, Math.max(1150, currRating - 280)));
          nextSkillTier = 'intermediate';
        } else if (currTier === 'intermediate') {
          calibratedFromTier = 'intermediate';
          calibratedToTier = 'beginner';
          nextRating = Math.round(Math.min(1020, Math.max(850, currRating - 230)));
          nextSkillTier = 'beginner';
        }
      }

      const nextPeak = Math.round(Math.max(currPeak, nextRating));
      const nextLevel = getPlayerRank(nextRating).level;
      const nextMatches = currMatches + 1;
      const nextWins = currWins + (outcome.won ? 1 : 0);
      const nextWinStreak = outcome.won
        ? currWinStreak + 1
        : outcome.draw
        ? currWinStreak
        : 0;
      const nextBestWinStreak = Math.max(currBestWinStreak, nextWinStreak);
      const actualDelta = nextRating - currRating;
      const now = serverTimestamp();

      tx.update(userRef, {
        rating: nextRating,
        peakRating: nextPeak,
        level: nextLevel,
        skillTier: nextSkillTier,
        matchesPlayed: nextMatches,
        matchWins: nextWins,
        currentWinStreak: nextWinStreak,
        bestWinStreak: nextBestWinStreak,
        updatedAt: now,
      });

      if (usernameKey) {
        tx.set(doc(db, 'usernames', usernameKey), {
          ownerUid: profile.uid,
          displayName: String(u.displayName || profile.displayName),
          avatarUrl: String(u.avatarUrl ?? profile.avatarUrl),
          rating: nextRating,
          level: nextLevel,
          skillTier: nextSkillTier,
          puzzlesSolved: Number(u.puzzlesSolved ?? profile.puzzlesSolved),
          brilliantMovesFound: Number(u.brilliantMovesFound ?? profile.brilliantMovesFound),
          matchesPlayed: nextMatches,
          matchWins: nextWins,
          currentWinStreak: nextWinStreak,
          bestWinStreak: nextBestWinStreak,
          dailyPuzzlesCount: Number(u.dailyPuzzlesCount ?? profile.dailyPuzzlesCount),
          dailyPuzzlesDate: String(u.dailyPuzzlesDate || profile.dailyPuzzlesDate || getTodayDateStr()),
          bestDailyPuzzles: Number(u.bestDailyPuzzles ?? profile.bestDailyPuzzles),
          updatedAt: now,
        });
      }

      const mapped = mapUserDoc(
        {
          ...u,
          rating: nextRating,
          peakRating: nextPeak,
          level: nextLevel,
          skillTier: nextSkillTier,
          matchesPlayed: nextMatches,
          matchWins: nextWins,
          currentWinStreak: nextWinStreak,
          bestWinStreak: nextBestWinStreak,
        },
        profile.customAvatarDataUrl
      );

      resultMeta = {
        updatedProfile: mapped,
        ratingDelta: actualDelta,
        calibratedFromTier,
        calibratedToTier,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${profile.uid}`);
  }

  return (
    resultMeta || {
      updatedProfile: profile,
      ratingDelta: 0,
      calibratedFromTier: null,
      calibratedToTier: null,
    }
  );
}

export async function fetchLeaderboard(maxLimit = 100): Promise<PublicLeaderboardEntry[]> {
  try {
    const safeLimit = Math.max(10, Math.min(200, maxLimit));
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
        skillTier: parseSkillTier(data.skillTier, rating),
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
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'usernames');
  }
}

export async function fetchCustomPuzzles(includeHidden: boolean): Promise<CustomPuzzleRecord[]> {
  try {
    const q = includeHidden
      ? query(collection(db, 'customPuzzles'), limit(100))
      : query(collection(db, 'customPuzzles'), where('isActive', '==', true), limit(100));
    const snap = await retryFirestoreOp(() => getDocs(q));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        titleAr: String(data.titleAr || ''),
        titleEn: String(data.titleEn || ''),
        playerWhite: String(data.playerWhite || ''),
        playerBlack: String(data.playerBlack || ''),
        event: String(data.event || ''),
        year: Number(data.year ?? 2026),
        rating: Number(data.rating ?? 1600),
        difficulty: data.difficulty || 'advanced',
        theme: data.theme || 'queen_sac',
        sacrificedPiece: data.sacrificedPiece || 'Q',
        fen: String(data.fen || ''),
        setupMove: data.setupMove ? String(data.setupMove) : undefined,
        solution: Array.isArray(data.solution) ? data.solution.map(String) : [],
        brilliantMoveIndex: Number(data.brilliantMoveIndex ?? 0),
        evalLabel: String(data.evalLabel || '+3.0'),
        explanationAr: String(data.explanationAr || ''),
        explanationEn: String(data.explanationEn || ''),
        hint1Ar: String(data.hint1Ar || ''),
        hint1En: String(data.hint1En || ''),
        hint2Ar: String(data.hint2Ar || ''),
        hint2En: String(data.hint2En || ''),
        isActive: Boolean(data.isActive),
        createdBy: String(data.createdBy || ''),
        isCustom: true,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'customPuzzles');
  }
}

// ---------- Admin Only Operations ----------

export async function adminListMembers(): Promise<MemberProfile[]> {
  try {
    const q = query(collection(db, 'users'), orderBy('rating', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapUserDoc(d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function adminUpdateMember(
  member: MemberProfile,
  patch: {
    rating?: number;
    chessTitle?: string;
    status?: 'active' | 'suspended';
    resetProgress?: boolean;
  }
): Promise<MemberProfile> {
  const nextRating = patch.resetProgress
    ? 1250
    : Math.max(800, Math.min(3500, Math.round(patch.rating ?? member.rating)));
  const nextLevel = getPlayerRank(nextRating).level;
  const nextSkillTier = getSkillTierFromElo(nextRating);
  const nextStatus = patch.status ?? member.status;
  const nextTitle = (patch.chessTitle ?? member.chessTitle).trim().slice(0, 32) || 'Member';
  const nextAttempted = patch.resetProgress ? 0 : member.puzzlesAttempted;
  const nextSolved = patch.resetProgress ? 0 : member.puzzlesSolved;
  const nextBrilliants = patch.resetProgress ? 0 : member.brilliantMovesFound;
  const nextStreak = patch.resetProgress ? 0 : member.currentStreak;
  const nextBestStreak = patch.resetProgress ? 0 : member.bestStreak;
  const nextMatches = patch.resetProgress ? 0 : member.matchesPlayed;
  const nextMatchWins = patch.resetProgress ? 0 : member.matchWins;
  const nextWinStreak = patch.resetProgress ? 0 : member.currentWinStreak;
  const nextBestWinStreak = patch.resetProgress ? 0 : member.bestWinStreak;
  const nextDaily = patch.resetProgress ? 0 : member.dailyPuzzlesCount;
  const nextBestDaily = patch.resetProgress ? 0 : member.bestDailyPuzzles;
  const nextPeak = patch.resetProgress ? 1250 : Math.max(member.peakRating, nextRating);
  const nextTotalTime = patch.resetProgress ? 0 : member.totalTimeSeconds;

  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.update(doc(db, 'users', member.uid), {
    rating: nextRating,
    peakRating: nextPeak,
    level: nextLevel,
    skillTier: nextSkillTier,
    chessTitle: nextTitle,
    status: nextStatus,
    puzzlesAttempted: nextAttempted,
    puzzlesSolved: nextSolved,
    brilliantMovesFound: nextBrilliants,
    currentStreak: nextStreak,
    bestStreak: nextBestStreak,
    matchesPlayed: nextMatches,
    matchWins: nextMatchWins,
    currentWinStreak: nextWinStreak,
    bestWinStreak: nextBestWinStreak,
    dailyPuzzlesCount: nextDaily,
    bestDailyPuzzles: nextBestDaily,
    totalTimeSeconds: nextTotalTime,
    updatedAt: now,
  });

  if (member.usernameKey) {
    batch.set(doc(db, 'usernames', member.usernameKey), {
      ownerUid: member.uid,
      displayName: member.displayName,
      avatarUrl: member.avatarUrl,
      rating: nextRating,
      level: nextLevel,
      skillTier: nextSkillTier,
      puzzlesSolved: nextSolved,
      brilliantMovesFound: nextBrilliants,
      matchesPlayed: nextMatches,
      matchWins: nextMatchWins,
      currentWinStreak: nextWinStreak,
      bestWinStreak: nextBestWinStreak,
      dailyPuzzlesCount: nextDaily,
      dailyPuzzlesDate: member.dailyPuzzlesDate || getTodayDateStr(),
      bestDailyPuzzles: nextBestDaily,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${member.uid}`);
  }

  return {
    ...member,
    rating: nextRating,
    peakRating: nextPeak,
    level: nextLevel,
    skillTier: nextSkillTier,
    chessTitle: nextTitle,
    status: nextStatus,
    puzzlesAttempted: nextAttempted,
    puzzlesSolved: nextSolved,
    brilliantMovesFound: nextBrilliants,
    currentStreak: nextStreak,
    bestStreak: nextBestStreak,
    matchesPlayed: nextMatches,
    matchWins: nextMatchWins,
    currentWinStreak: nextWinStreak,
    bestWinStreak: nextBestWinStreak,
    dailyPuzzlesCount: nextDaily,
    bestDailyPuzzles: nextBestDaily,
    totalTimeSeconds: nextTotalTime,
  };
}

export async function adminDeleteMember(member: MemberProfile): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'users', member.uid));
  if (member.usernameKey) {
    batch.delete(doc(db, 'usernames', member.usernameKey));
  }
  batch.delete(doc(db, 'userAvatars', member.uid));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${member.uid}`);
  }
}

export async function adminSaveCustomPuzzle(
  puzzle: Omit<CustomPuzzleRecord, 'createdBy'>,
  adminEmail: string
): Promise<CustomPuzzleRecord> {
  const id = puzzle.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const now = serverTimestamp();
  const docRef = doc(db, 'customPuzzles', id);
  try {
    const existing = await getDoc(docRef);
    const createdAt = existing.exists() ? existing.data()?.createdAt || now : now;
    const createdBy = existing.exists() ? String(existing.data()?.createdBy || adminEmail) : adminEmail;
    await setDoc(docRef, {
      id,
      titleAr: puzzle.titleAr.trim().slice(0, 180),
      titleEn: puzzle.titleEn.trim().slice(0, 180),
      playerWhite: puzzle.playerWhite.trim().slice(0, 80),
      playerBlack: puzzle.playerBlack.trim().slice(0, 80),
      event: puzzle.event.trim().slice(0, 120),
      year: Math.max(1800, Math.min(2100, Math.round(puzzle.year))),
      rating: Math.max(600, Math.min(3200, Math.round(puzzle.rating))),
      difficulty: puzzle.difficulty,
      theme: puzzle.theme,
      sacrificedPiece: puzzle.sacrificedPiece,
      fen: puzzle.fen.trim().slice(0, 120),
      setupMove: (puzzle.setupMove || '').trim().slice(0, 16),
      solution: puzzle.solution.slice(0, 20),
      brilliantMoveIndex: Math.max(
        0,
        Math.min(puzzle.solution.length - 1, puzzle.brilliantMoveIndex)
      ),
      evalLabel: puzzle.evalLabel.trim().slice(0, 24),
      explanationAr: puzzle.explanationAr.trim().slice(0, 600),
      explanationEn: puzzle.explanationEn.trim().slice(0, 600),
      hint1Ar: puzzle.hint1Ar.trim().slice(0, 240),
      hint1En: puzzle.hint1En.trim().slice(0, 240),
      hint2Ar: puzzle.hint2Ar.trim().slice(0, 240),
      hint2En: puzzle.hint2En.trim().slice(0, 240),
      isActive: Boolean(puzzle.isActive),
      createdBy,
      createdAt,
      updatedAt: now,
    });
    return { ...puzzle, id, createdBy, isCustom: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `customPuzzles/${id}`);
  }
}

export async function adminDeleteCustomPuzzle(puzzleId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'customPuzzles', puzzleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `customPuzzles/${puzzleId}`);
  }
}

export async function adminSaveAppConfig(
  config: Omit<AppConfig, 'updatedBy'>,
  adminEmail: string
): Promise<AppConfig> {
  const payload = {
    announcementAr: config.announcementAr.trim().slice(0, 300),
    announcementEn: config.announcementEn.trim().slice(0, 300),
    featuredPuzzleId: config.featuredPuzzleId.trim().slice(0, 128),
    allowNewSignups: Boolean(config.allowNewSignups),
    updatedBy: adminEmail.trim().toLowerCase(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'appConfig', 'global'), payload);
    return { ...config, updatedBy: payload.updatedBy };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'appConfig/global');
  }
}

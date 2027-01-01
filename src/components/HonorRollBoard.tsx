import React, { useEffect, useMemo, useState } from 'react';
import {
  Crown,
  Flame,
  Loader2,
  Puzzle as PuzzleIcon,
  RefreshCw,
  Swords,
  TrendingUp,
  Trophy,
  UserCheck,
} from 'lucide-react';
import { Language, MemberProfile, PublicLeaderboardEntry } from '../types/chess';
import { fetchLeaderboard } from '../services/firebaseService';
import { getTodayDateStr, SKILL_TIER_META } from '../utils/storage';
import { MemberAvatar } from './MemberAvatar';

interface HonorRollBoardProps {
  profile: MemberProfile;
  lang: Language;
  compact?: boolean;
  onChallengeMember?: (member: {
    uid: string;
    displayName: string;
    avatarUrl?: string;
    rating?: number;
  }) => void;
}

interface PillarConfig {
  id: 'puzzles' | 'elo' | 'daily' | 'winstreak';
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  icon: React.ReactNode;
  accentText: string;
  championBg: string;
  rows: PublicLeaderboardEntry[];
  metricLabel: (row: PublicLeaderboardEntry) => string;
  metricValue: (row: PublicLeaderboardEntry) => number;
  subDetail: (row: PublicLeaderboardEntry, lang: Language) => string;
}

export const HonorRollBoard: React.FC<HonorRollBoardProps> = ({
  profile,
  lang,
  compact = false,
  onChallengeMember,
}) => {
  const [entries, setEntries] = useState<PublicLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadBoard = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    try {
      const list = await fetchLeaderboard(150);
      setEntries(list);
    } catch {
      // ignore load failure silently
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void loadBoard(false);
  }, [
    profile.rating,
    profile.puzzlesSolved,
    profile.bestDailyPuzzles,
    profile.dailyPuzzlesCount,
    profile.bestWinStreak,
    profile.currentWinStreak,
    profile.displayName,
  ]);

  const todayStr = getTodayDateStr();

  const mergedEntries = useMemo(() => {
    const map = new Map<string, PublicLeaderboardEntry>();
    for (const item of entries) {
      map.set(item.ownerUid, item);
    }
    // Always keep signed-in member freshly updated in-memory
    map.set(profile.uid, {
      usernameKey: profile.usernameKey,
      ownerUid: profile.uid,
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
      customAvatarDataUrl: profile.customAvatarDataUrl,
      rating: profile.rating,
      level: profile.level,
      skillTier: profile.skillTier,
      puzzlesSolved: profile.puzzlesSolved,
      brilliantMovesFound: profile.brilliantMovesFound,
      matchesPlayed: profile.matchesPlayed,
      matchWins: profile.matchWins,
      currentWinStreak: profile.currentWinStreak,
      bestWinStreak: profile.bestWinStreak,
      dailyPuzzlesCount: profile.dailyPuzzlesCount,
      dailyPuzzlesDate: profile.dailyPuzzlesDate,
      bestDailyPuzzles: profile.bestDailyPuzzles,
    });
    return Array.from(map.values());
  }, [entries, profile]);

  const getDailyScore = (row: PublicLeaderboardEntry) => {
    const todayCount = row.dailyPuzzlesDate === todayStr ? row.dailyPuzzlesCount : 0;
    return Math.max(row.bestDailyPuzzles, todayCount);
  };

  const pillars: PillarConfig[] = useMemo(() => {
    const byPuzzles = [...mergedEntries].sort(
      (a, b) =>
        b.puzzlesSolved - a.puzzlesSolved ||
        b.brilliantMovesFound - a.brilliantMovesFound ||
        b.rating - a.rating
    );

    const byElo = [...mergedEntries].sort(
      (a, b) => b.rating - a.rating || b.puzzlesSolved - a.puzzlesSolved
    );

    const byDaily = [...mergedEntries].sort((a, b) => {
      const aToday = a.dailyPuzzlesDate === todayStr ? a.dailyPuzzlesCount : 0;
      const bToday = b.dailyPuzzlesDate === todayStr ? b.dailyPuzzlesCount : 0;
      const aScore = Math.max(a.bestDailyPuzzles, aToday);
      const bScore = Math.max(b.bestDailyPuzzles, bToday);
      return bScore - aScore || bToday - aToday || b.puzzlesSolved - a.puzzlesSolved;
    });

    const byWinStreak = [...mergedEntries].sort(
      (a, b) =>
        b.bestWinStreak - a.bestWinStreak ||
        b.currentWinStreak - a.currentWinStreak ||
        b.matchWins - a.matchWins ||
        b.rating - a.rating
    );

    return [
      {
        id: 'puzzles',
        titleAr: 'الأكثر حلاً للألغاز',
        titleEn: 'Most Puzzles Solved',
        subtitleAr: 'سادة التكتيك وأعلى رصيد ألغاز محلولة',
        subtitleEn: 'Top tactical solvers across all puzzles',
        icon: <PuzzleIcon className="w-4 h-4 text-[#0E7490] dark:text-[#22D3EE]" />,
        accentText: 'text-[#0E7490] dark:text-[#22D3EE]',
        championBg: 'bg-[#1BA6B8]/10 border-[#1BA6B8]/35',
        rows: byPuzzles,
        metricValue: (r) => r.puzzlesSolved,
        metricLabel: (r) =>
          lang === 'ar' ? `${r.puzzlesSolved} لغز` : `${r.puzzlesSolved} solved`,
        subDetail: (r, l) =>
          `${SKILL_TIER_META[r.skillTier][l === 'ar' ? 'labelAr' : 'labelEn']} · ${r.brilliantMovesFound} !! · ${r.rating} Elo`,
      },
      {
        id: 'elo',
        titleAr: 'أعلى مستوى إيلو (Elo)',
        titleEn: 'Highest Elo Rating',
        subtitleAr: 'نخبة التصنيف التكتيكي والمستويات العليا',
        subtitleEn: 'Highest rated competitors on the ladder',
        icon: <TrendingUp className="w-4 h-4 text-amber-500" />,
        accentText: 'text-amber-600 dark:text-amber-400',
        championBg: 'bg-amber-500/10 border-amber-500/35',
        rows: byElo,
        metricValue: (r) => r.rating,
        metricLabel: (r) => `${r.rating} Elo`,
        subDetail: (r, l) =>
          `${SKILL_TIER_META[r.skillTier][l === 'ar' ? 'labelAr' : 'labelEn']} · L${r.level} · ${r.puzzlesSolved} ${l === 'ar' ? 'لغز' : 'puzzles'}`,
      },
      {
        id: 'daily',
        titleAr: 'أعلى سلسلة ألغاز يومياً',
        titleEn: 'Top Daily Puzzle Streak',
        subtitleAr: 'أكبر عدد ألغاز محلولة في يوم واحد',
        subtitleEn: 'Highest daily puzzle run in a single day',
        icon: <Flame className="w-4 h-4 text-orange-500" />,
        accentText: 'text-orange-600 dark:text-orange-400',
        championBg: 'bg-orange-500/10 border-orange-500/35',
        rows: byDaily,
        metricValue: (r) => getDailyScore(r),
        metricLabel: (r) => {
          const val = getDailyScore(r);
          return lang === 'ar' ? `${val} / يوم` : `${val} / day`;
        },
        subDetail: (r, l) => {
          const todayCount = r.dailyPuzzlesDate === todayStr ? r.dailyPuzzlesCount : 0;
          return l === 'ar'
            ? `اليوم: ${todayCount} · ${SKILL_TIER_META[r.skillTier].labelAr} · ${r.rating} Elo`
            : `Today: ${todayCount} · ${SKILL_TIER_META[r.skillTier].labelEn} · ${r.rating} Elo`;
        },
      },
      {
        id: 'winstreak',
        titleAr: 'أطول سلسلة فوز مستمرة',
        titleEn: 'Longest Continuous Win Streak',
        subtitleAr: 'متصدر الانتصارات المتتالية دون خسارة',
        subtitleEn: 'Most consecutive match victories',
        icon: <Trophy className="w-4 h-4 text-emerald-500" />,
        accentText: 'text-emerald-600 dark:text-emerald-400',
        championBg: 'bg-emerald-500/10 border-emerald-500/35',
        rows: byWinStreak,
        metricValue: (r) => r.bestWinStreak,
        metricLabel: (r) =>
          lang === 'ar' ? `${r.bestWinStreak} فوز` : `${r.bestWinStreak} wins`,
        subDetail: (r, l) =>
          l === 'ar'
            ? `الحالية: ${r.currentWinStreak} · إجمالي الفوز: ${r.matchWins} · ${r.rating} Elo`
            : `Active: ${r.currentWinStreak} · Total Wins: ${r.matchWins} · ${r.rating} Elo`,
      },
    ];
  }, [mergedEntries, lang, todayStr]);

  const maxVisibleRows = compact ? 4 : 6;

  return (
    <section className="space-y-4">
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-500 flex items-center justify-center shrink-0">
            <Crown className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'لوحة الشرف المستمرة للأبطال' : 'Persistent Champions Honor Roll'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'ar'
                ? 'تصنيف مباشر ومحدّث باستمرار لأفضل اللاعبين في الألغاز، الإيلو، السلسلة اليومية، وسلسلة الفوز.'
                : 'Live continuously updated rankings across solved puzzles, Elo rating, daily puzzle streaks, and match win streaks.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadBoard(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{lang === 'ar' ? 'تحديث فوري' : 'Refresh Live'}</span>
        </button>
      </div>

      {loading && entries.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-10 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-[#1BA6B8] mx-auto" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {pillars.map((pillar) => {
            const champion = pillar.rows[0];
            const runnersUp = pillar.rows.slice(1, maxVisibleRows);
            const myRankIndex = pillar.rows.findIndex((r) => r.ownerUid === profile.uid);
            const myEntry = myRankIndex >= 0 ? pillar.rows[myRankIndex] : null;

            return (
              <div
                key={pillar.id}
                className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5"
              >
                {/* Pillar Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 flex items-center justify-center shrink-0">
                      {pillar.icon}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                        {lang === 'ar' ? pillar.titleAr : pillar.titleEn}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {lang === 'ar' ? pillar.subtitleAr : pillar.subtitleEn}
                      </p>
                    </div>
                  </div>
                  {myRankIndex >= 0 && (
                    <span className="text-[11px] font-mono-tabular font-bold text-slate-500 dark:text-slate-400 shrink-0">
                      {lang === 'ar' ? `ترتيبك: #${myRankIndex + 1}` : `Your rank: #${myRankIndex + 1}`}
                    </span>
                  )}
                </div>

                {/* #1 Champion Spotlight */}
                {champion && (
                  <div
                    className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 ${pillar.championBg}`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative shrink-0">
                        <MemberAvatar
                          name={champion.displayName}
                          avatarUrl={champion.avatarUrl}
                          customAvatarDataUrl={
                            champion.ownerUid === profile.uid
                              ? profile.customAvatarDataUrl
                              : champion.customAvatarDataUrl
                          }
                          size="md"
                        />
                        <span className="absolute -top-1.5 -end-1.5 w-5 h-5 rounded-full bg-amber-500 text-white flex items-center justify-center shadow-xs">
                          <Crown className="w-3 h-3" />
                        </span>
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-extrabold font-mono-tabular text-amber-600 dark:text-amber-400">
                            #1
                          </span>
                          <p className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                            {champion.displayName}
                          </p>
                          {champion.ownerUid === profile.uid && (
                            <UserCheck className="w-3.5 h-3.5 text-[#1BA6B8] shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 font-mono-tabular truncate mt-0.5">
                          {pillar.subDetail(champion, lang)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`text-sm sm:text-base font-extrabold font-mono-tabular ${pillar.accentText}`}>
                        {pillar.metricLabel(champion)}
                      </span>
                      {onChallengeMember && champion.ownerUid !== profile.uid && (
                        <button
                          type="button"
                          onClick={() =>
                            onChallengeMember({
                              uid: champion.ownerUid,
                              displayName: champion.displayName,
                              avatarUrl: champion.avatarUrl,
                              rating: champion.rating,
                            })
                          }
                          title={lang === 'ar' ? 'تحدي' : 'Challenge'}
                          className="p-2 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#1BA6B8] hover:text-[#1BA6B8] cursor-pointer transition-colors"
                        >
                          <Swords className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Runners-up List */}
                <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {runnersUp.map((entry, idx) => {
                    const rankNum = idx + 2;
                    const isMe = entry.ownerUid === profile.uid;
                    return (
                      <div
                        key={`${pillar.id}-${entry.ownerUid}`}
                        className={`py-2 px-2 rounded-lg flex items-center justify-between gap-2.5 ${
                          isMe ? 'bg-[#1BA6B8]/10' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-6 text-xs font-mono-tabular font-bold text-slate-400 text-center shrink-0">
                            #{rankNum}
                          </span>
                          <MemberAvatar
                            name={entry.displayName}
                            avatarUrl={entry.avatarUrl}
                            customAvatarDataUrl={
                              isMe ? profile.customAvatarDataUrl : entry.customAvatarDataUrl
                            }
                            size="xs"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate flex items-center gap-1">
                              <span>{entry.displayName}</span>
                              {isMe && <UserCheck className="w-3 h-3 text-[#1BA6B8] shrink-0" />}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular truncate">
                              {pillar.subDetail(entry, lang)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-extrabold font-mono-tabular text-slate-800 dark:text-slate-200">
                            {pillar.metricLabel(entry)}
                          </span>
                          {onChallengeMember && !isMe && (
                            <button
                              type="button"
                              onClick={() =>
                                onChallengeMember({
                                  uid: entry.ownerUid,
                                  displayName: entry.displayName,
                                  avatarUrl: entry.avatarUrl,
                                  rating: entry.rating,
                                })
                              }
                              title={lang === 'ar' ? 'تحدي' : 'Challenge'}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-[#1BA6B8] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                            >
                              <Swords className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {myEntry && myRankIndex >= maxVisibleRows && (
                    <div className="py-2 px-2 mt-1 rounded-lg bg-[#1BA6B8]/10 flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-6 text-xs font-mono-tabular font-bold text-[#0E7490] dark:text-[#22D3EE] text-center shrink-0">
                          #{myRankIndex + 1}
                        </span>
                        <MemberAvatar
                          name={myEntry.displayName}
                          avatarUrl={myEntry.avatarUrl}
                          customAvatarDataUrl={profile.customAvatarDataUrl}
                          size="xs"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {myEntry.displayName} ({lang === 'ar' ? 'أنت' : 'You'})
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular truncate">
                            {pillar.subDetail(myEntry, lang)}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-extrabold font-mono-tabular text-[#0E7490] dark:text-[#22D3EE] shrink-0">
                        {pillar.metricLabel(myEntry)}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

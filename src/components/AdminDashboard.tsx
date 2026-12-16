import React, { useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import {
  Ban,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Megaphone,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import {
  ADMIN_EMAILS,
  AppConfig,
  CustomPuzzleRecord,
  DifficultyLevel,
  isAdminEmail,
  Language,
  MemberProfile,
  SacrificeTheme,
} from '../types/chess';
import { DIFFICULTY_LABELS, THEME_LABELS } from '../i18n/translations';
import {
  adminDeleteCustomPuzzle,
  adminDeleteMember,
  adminListMembers,
  adminSaveAppConfig,
  adminSaveCustomPuzzle,
  adminUpdateMember,
  fetchCustomPuzzles,
} from '../services/firebaseService';
import { MemberAvatar } from './MemberAvatar';

interface AdminDashboardProps {
  currentAdminEmail: string;
  lang: Language;
  appConfig: AppConfig;
  builtInPuzzleCount: number;
  onConfigUpdated: (next: AppConfig) => void;
  onCustomPuzzlesUpdated: (puzzles: CustomPuzzleRecord[]) => void;
  onSelectPuzzleById: (puzzleId: string) => void;
}

type AdminSection = 'members' | 'puzzles' | 'settings';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  currentAdminEmail,
  lang,
  appConfig,
  builtInPuzzleCount,
  onConfigUpdated,
  onCustomPuzzlesUpdated,
  onSelectPuzzleById,
}) => {
  const authorized = isAdminEmail(currentAdminEmail);

  const [section, setSection] = useState<AdminSection>('members');
  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [editRating, setEditRating] = useState<number>(1400);
  const [editTitle, setEditTitle] = useState<string>('Member');
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const [customPuzzles, setCustomPuzzles] = useState<CustomPuzzleRecord[]>([]);
  const [loadingPuzzles, setLoadingPuzzles] = useState(false);

  // Custom puzzle composer state
  const [pTitleAr, setPTitleAr] = useState('');
  const [pTitleEn, setPTitleEn] = useState('');
  const [pWhite, setPWhite] = useState('');
  const [pBlack, setPBlack] = useState('');
  const [pEvent, setPEvent] = useState('Make a Brilliant Special');
  const [pYear, setPYear] = useState(2026);
  const [pRating, setPRating] = useState(1750);
  const [pDiff, setPDiff] = useState<DifficultyLevel>('advanced');
  const [pTheme, setPTheme] = useState<SacrificeTheme>('queen_sac');
  const [pPiece, setPPiece] = useState<'Q' | 'R' | 'B' | 'N' | 'P'>('Q');
  const [pFen, setPFen] = useState('');
  const [pSetupMove, setPSetupMove] = useState('');
  const [pSolutionText, setPSolutionText] = useState('');
  const [pBrilliantIdx, setPBrilliantIdx] = useState(0);
  const [pEvalLabel, setPEvalLabel] = useState('+4.5');
  const [pExplAr, setPExplAr] = useState('');
  const [pExplEn, setPExplEn] = useState('');
  const [pHint1Ar, setPHint1Ar] = useState('');
  const [pHint1En, setPHint1En] = useState('');
  const [pHint2Ar, setPHint2Ar] = useState('');
  const [pHint2En, setPHint2En] = useState('');
  const [puzzleError, setPuzzleError] = useState<string | null>(null);
  const [savingPuzzle, setSavingPuzzle] = useState(false);

  // Global app config form
  const [cfgAnnAr, setCfgAnnAr] = useState(appConfig.announcementAr);
  const [cfgAnnEn, setCfgAnnEn] = useState(appConfig.announcementEn);
  const [cfgFeatured, setCfgFeatured] = useState(appConfig.featuredPuzzleId);
  const [cfgSignups, setCfgSignups] = useState(appConfig.allowNewSignups);
  const [savingConfig, setSavingConfig] = useState(false);
  const [configSaved, setConfigSaved] = useState(false);

  useEffect(() => {
    setCfgAnnAr(appConfig.announcementAr);
    setCfgAnnEn(appConfig.announcementEn);
    setCfgFeatured(appConfig.featuredPuzzleId);
    setCfgSignups(appConfig.allowNewSignups);
  }, [appConfig]);

  const loadMembers = async () => {
    setLoadingMembers(true);
    try {
      const list = await adminListMembers();
      setMembers(list);
    } finally {
      setLoadingMembers(false);
    }
  };

  const loadCustomPuzzles = async () => {
    setLoadingPuzzles(true);
    try {
      const list = await fetchCustomPuzzles(true);
      setCustomPuzzles(list);
      onCustomPuzzlesUpdated(list.filter((p) => p.isActive));
    } finally {
      setLoadingPuzzles(false);
    }
  };

  useEffect(() => {
    if (!authorized) return;
    void loadMembers();
    void loadCustomPuzzles();
  }, [authorized]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.displayName.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.country.toLowerCase().includes(q)
    );
  }, [members, memberSearch]);

  const totalPlatformSolved = useMemo(
    () => members.reduce((sum, m) => sum + m.puzzlesSolved, 0),
    [members]
  );
  const totalPlatformBrilliants = useMemo(
    () => members.reduce((sum, m) => sum + m.brilliantMovesFound, 0),
    [members]
  );

  if (!authorized) {
    return (
      <div className="max-w-lg mx-auto rounded-2xl bg-white dark:bg-[#111827] border border-rose-500/30 p-8 text-center space-y-2">
        <Shield className="w-8 h-8 text-rose-500 mx-auto" />
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          {lang === 'ar' ? 'وصول مقيد للإدارة فقط' : 'Admin Access Restricted'}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {lang === 'ar'
            ? 'هذه اللوحة متاحة فقط لبريدي الإدارة المعتمدين.'
            : 'This control panel is restricted exclusively to the two authorized admin emails.'}
        </p>
      </div>
    );
  }

  const handleSaveMemberEdit = async (member: MemberProfile) => {
    setBusyUid(member.uid);
    try {
      const updated = await adminUpdateMember(member, {
        rating: editRating,
        chessTitle: editTitle,
      });
      setMembers((prev) => prev.map((m) => (m.uid === member.uid ? updated : m)));
      setEditingUid(null);
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleSuspend = async (member: MemberProfile) => {
    if (isAdminEmail(member.email)) return;
    setBusyUid(member.uid);
    try {
      const nextStatus = member.status === 'suspended' ? 'active' : 'suspended';
      const updated = await adminUpdateMember(member, { status: nextStatus });
      setMembers((prev) => prev.map((m) => (m.uid === member.uid ? updated : m)));
    } finally {
      setBusyUid(null);
    }
  };

  const handleResetMemberProgress = async (member: MemberProfile) => {
    setBusyUid(member.uid);
    try {
      const updated = await adminUpdateMember(member, { resetProgress: true });
      setMembers((prev) => prev.map((m) => (m.uid === member.uid ? updated : m)));
    } finally {
      setBusyUid(null);
    }
  };

  const handleDeleteMember = async (member: MemberProfile) => {
    if (isAdminEmail(member.email)) return;
    setBusyUid(member.uid);
    try {
      await adminDeleteMember(member);
      setMembers((prev) => prev.filter((m) => m.uid !== member.uid));
      setConfirmDeleteUid(null);
    } finally {
      setBusyUid(null);
    }
  };

  const handleCreateCustomPuzzle = async (e: React.FormEvent) => {
    e.preventDefault();
    setPuzzleError(null);

    const moves = pSolutionText
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (moves.length === 0) {
      setPuzzleError(
        lang === 'ar' ? 'أدخل نقلات الحل بصيغة SAN (مثال: Bxh7+ Kxh7)' : 'Enter solution SAN moves.'
      );
      return;
    }

    try {
      const game = new Chess(pFen.trim());
      if (pSetupMove.trim()) {
        const sm = game.move(pSetupMove.trim());
        if (!sm) throw new Error('Invalid setup move');
      }
      for (const mv of moves) {
        const res = game.move(mv);
        if (!res) throw new Error(`Illegal move in FEN: ${mv}`);
      }
    } catch (err) {
      setPuzzleError(
        lang === 'ar'
          ? `تحقق الشطرنج (chess.js) فشل: ${err instanceof Error ? err.message : 'FEN أو نقلات غير صالحة'}`
          : `Chess validation failed: ${err instanceof Error ? err.message : 'Invalid FEN or moves'}`
      );
      return;
    }

    setSavingPuzzle(true);
    try {
      const id = `custom_${Date.now()}`;
      const saved = await adminSaveCustomPuzzle(
        {
          id,
          titleAr: pTitleAr.trim(),
          titleEn: (pTitleEn || pTitleAr).trim(),
          playerWhite: pWhite.trim(),
          playerBlack: pBlack.trim(),
          event: pEvent.trim(),
          year: Number(pYear),
          rating: Number(pRating),
          difficulty: pDiff,
          theme: pTheme,
          sacrificedPiece: pPiece,
          fen: pFen.trim(),
          setupMove: pSetupMove.trim() || undefined,
          solution: moves,
          brilliantMoveIndex: Math.min(moves.length - 1, Math.max(0, Number(pBrilliantIdx))),
          evalLabel: pEvalLabel.trim() || '+3.5',
          explanationAr: pExplAr.trim(),
          explanationEn: (pExplEn || pExplAr).trim(),
          hint1Ar: (pHint1Ar || pTitleAr).trim(),
          hint1En: (pHint1En || pTitleEn || pTitleAr).trim(),
          hint2Ar: (pHint2Ar || moves[0]).trim(),
          hint2En: (pHint2En || moves[0]).trim(),
          isActive: true,
        },
        currentAdminEmail
      );

      const nextList = [saved, ...customPuzzles];
      setCustomPuzzles(nextList);
      onCustomPuzzlesUpdated(nextList.filter((p) => p.isActive));
      setPTitleAr('');
      setPTitleEn('');
      setPFen('');
      setPSetupMove('');
      setPSolutionText('');
      setPExplAr('');
      setPExplEn('');
    } catch (err) {
      setPuzzleError(err instanceof Error ? err.message : 'Error saving puzzle');
    } finally {
      setSavingPuzzle(false);
    }
  };

  const handleTogglePuzzleActive = async (puzzle: CustomPuzzleRecord) => {
    const saved = await adminSaveCustomPuzzle(
      { ...puzzle, isActive: !puzzle.isActive },
      currentAdminEmail
    );
    const nextList = customPuzzles.map((p) => (p.id === puzzle.id ? saved : p));
    setCustomPuzzles(nextList);
    onCustomPuzzlesUpdated(nextList.filter((p) => p.isActive));
  };

  const handleDeleteCustomPuzzle = async (puzzleId: string) => {
    await adminDeleteCustomPuzzle(puzzleId);
    const nextList = customPuzzles.filter((p) => p.id !== puzzleId);
    setCustomPuzzles(nextList);
    onCustomPuzzlesUpdated(nextList.filter((p) => p.isActive));
  };

  const handleSaveGlobalConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setConfigSaved(false);
    try {
      const saved = await adminSaveAppConfig(
        {
          announcementAr: cfgAnnAr,
          announcementEn: cfgAnnEn,
          featuredPuzzleId: cfgFeatured,
          allowNewSignups: cfgSignups,
        },
        currentAdminEmail
      );
      onConfigUpdated(saved);
      setConfigSaved(true);
      window.setTimeout(() => setConfigSaved(false), 3000);
    } finally {
      setSavingConfig(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Admin Header */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#1BA6B8]/15 border border-[#1BA6B8]/35 text-[#0E7490] dark:text-[#22D3EE] flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'لوحة تحكم الإدارة الكاملة' : 'Full Admin Control Panel'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'ar'
                ? 'صلاحية حصرية لبريدي الإدارة المعتمدين فقط:'
                : 'Restricted exclusively to the 2 authorized admin accounts:'}{' '}
              <span dir="ltr" className="font-mono-tabular font-semibold">
                {ADMIN_EMAILS.join(' · ')}
              </span>
            </p>
          </div>
        </div>

        {/* Sub-Navigation */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0F17]">
          {(
            [
              { id: 'members', icon: Users, label: lang === 'ar' ? 'المشتركون' : 'Members' },
              { id: 'puzzles', icon: Sparkles, label: lang === 'ar' ? 'إضافة ألغاز' : 'Puzzles CMS' },
              { id: 'settings', icon: Settings, label: lang === 'ar' ? 'إعدادات الموقع' : 'App Controls' },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSection(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  section === tab.id
                    ? 'bg-white dark:bg-slate-800 text-[#0E7490] dark:text-[#22D3EE] shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Platform Overview KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'ar' ? 'إجمالي المشتركين (Gmail)' : 'Registered Members'}
          </p>
          <p className="text-2xl font-bold font-mono-tabular mt-1">{members.length}</p>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'ar' ? 'مجموع الألغاز المحلولة' : 'Platform Solves'}
          </p>
          <p className="text-2xl font-bold font-mono-tabular text-emerald-500 mt-1">
            {totalPlatformSolved}
          </p>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'ar' ? 'إجمالي النقلات العبقرية' : 'Platform Brilliants !!'}
          </p>
          <p className="text-2xl font-bold font-mono-tabular text-[#0E7490] dark:text-[#22D3EE] mt-1">
            {totalPlatformBrilliants}
          </p>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'ar' ? 'مكتبة الألغاز الكلية' : 'Total Library Puzzles'}
          </p>
          <p className="text-2xl font-bold font-mono-tabular mt-1">
            {builtInPuzzleCount + customPuzzles.length}
          </p>
        </div>
      </div>

      {/* SECTION 1: MEMBERS CONTROL */}
      {section === 'members' && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
              <input
                type="text"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder={
                  lang === 'ar' ? 'ابحث بالاسم أو إيميل Gmail...' : 'Search member name or Gmail...'
                }
                className="w-full ps-9 pe-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700 focus:outline-none focus:border-[#1BA6B8]"
              />
            </div>

            <button
              type="button"
              onClick={loadMembers}
              disabled={loadingMembers}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingMembers ? 'animate-spin' : ''}`} />
              <span>{lang === 'ar' ? 'تحديث القائمة' : 'Refresh'}</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 text-start font-semibold">{lang === 'ar' ? 'العضو' : 'Member'}</th>
                  <th className="py-3 px-4 text-start font-semibold">Gmail</th>
                  <th className="py-3 px-4 text-end font-semibold">{lang === 'ar' ? 'التصنيف والمستوى' : 'Elo & Level'}</th>
                  <th className="py-3 px-4 text-end font-semibold">{lang === 'ar' ? 'الألغاز / !!' : 'Solved / !!'}</th>
                  <th className="py-3 px-4 text-start font-semibold">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                  <th className="py-3 px-4 text-end font-semibold">{lang === 'ar' ? 'تحكم كامل' : 'Controls'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {filteredMembers.map((m) => {
                  const isAdm = isAdminEmail(m.email);
                  const isEditingThis = editingUid === m.uid;
                  const isBusy = busyUid === m.uid;

                  return (
                    <tr key={m.uid} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <MemberAvatar name={m.displayName} avatarUrl={m.avatarUrl} size="sm" />
                          <div>
                            <p className="font-bold text-slate-900 dark:text-slate-100">
                              {m.displayName}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {isAdm ? 'Admin' : m.chessTitle}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td dir="ltr" className="py-3 px-4 font-mono-tabular text-slate-600 dark:text-slate-300">
                        {m.email}
                      </td>

                      <td className="py-3 px-4 text-end font-mono-tabular">
                        {isEditingThis ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <input
                              type="number"
                              min={800}
                              max={3500}
                              value={editRating}
                              onChange={(e) => setEditRating(Number(e.target.value))}
                              className="w-20 px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-end"
                            />
                            <input
                              type="text"
                              value={editTitle}
                              maxLength={32}
                              onChange={(e) => setEditTitle(e.target.value)}
                              className="w-24 px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                            />
                          </div>
                        ) : (
                          <span>
                            {m.rating} Elo · L{m.level}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-end font-mono-tabular">
                        {m.puzzlesSolved} / {m.brilliantMovesFound} !!
                      </td>

                      <td className="py-3 px-4">
                        {m.status === 'suspended' ? (
                          <span className="text-rose-500 font-semibold">
                            {lang === 'ar' ? 'موقوف' : 'Suspended'}
                          </span>
                        ) : (
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                            {lang === 'ar' ? 'نشط' : 'Active'}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          {isEditingThis ? (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleSaveMemberEdit(m)}
                                className="px-2.5 py-1 rounded bg-[#1BA6B8] text-white font-semibold cursor-pointer"
                              >
                                {lang === 'ar' ? 'حفظ' : 'Save'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingUid(null)}
                                className="px-2 py-1 rounded bg-slate-200 dark:bg-slate-800 cursor-pointer"
                              >
                                {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingUid(m.uid);
                                  setEditRating(m.rating);
                                  setEditTitle(m.chessTitle);
                                }}
                                title={lang === 'ar' ? 'تعديل التصنيف واللقب' : 'Edit Rating & Title'}
                                className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                              >
                                {lang === 'ar' ? 'تعديل' : 'Edit'}
                              </button>

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleResetMemberProgress(m)}
                                title={lang === 'ar' ? 'تصفير الإحصائيات' : 'Reset Stats'}
                                className="p-1.5 rounded bg-slate-100 dark:bg-slate-800 hover:text-amber-500 cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>

                              {!isAdm && (
                                <>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleToggleSuspend(m)}
                                    title={m.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                                    className={`p-1.5 rounded cursor-pointer ${
                                      m.status === 'suspended'
                                        ? 'bg-emerald-500/15 text-emerald-500'
                                        : 'bg-slate-100 dark:bg-slate-800 hover:text-rose-500'
                                    }`}
                                  >
                                    {m.status === 'suspended' ? (
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                    ) : (
                                      <Ban className="w-3.5 h-3.5" />
                                    )}
                                  </button>

                                  {confirmDeleteUid === m.uid ? (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleDeleteMember(m)}
                                      className="px-2 py-1 rounded bg-rose-600 text-white font-semibold cursor-pointer"
                                    >
                                      {lang === 'ar' ? 'تأكيد الحذف' : 'Confirm'}
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteUid(m.uid)}
                                      title={lang === 'ar' ? 'حذف العضو' : 'Delete Member'}
                                      className="p-1.5 rounded bg-slate-100 dark:bg-slate-800 hover:text-rose-500 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 2: CUSTOM PUZZLES CMS */}
      {section === 'puzzles' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleCreateCustomPuzzle}
            className="lg:col-span-7 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4"
          >
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#1BA6B8]" />
              <span>
                {lang === 'ar'
                  ? 'إضافة لغز تضحية جديد (مع التحقق التلقائي via chess.js)'
                  : 'Add New Sacrifice Puzzle (Verified via chess.js)'}
              </span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={pTitleAr}
                onChange={(e) => setPTitleAr(e.target.value)}
                placeholder={lang === 'ar' ? 'عنوان اللغز بالعربية' : 'Arabic Title'}
                className="px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
              />
              <input
                type="text"
                value={pTitleEn}
                onChange={(e) => setPTitleEn(e.target.value)}
                placeholder={lang === 'ar' ? 'عنوان اللغز بالإنجليزية' : 'English Title'}
                className="px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
              />
              <input
                type="text"
                required
                value={pWhite}
                onChange={(e) => setPWhite(e.target.value)}
                placeholder={lang === 'ar' ? 'اسم اللاعب الأبيض' : 'White Player'}
                className="px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
              />
              <input
                type="text"
                required
                value={pBlack}
                onChange={(e) => setPBlack(e.target.value)}
                placeholder={lang === 'ar' ? 'اسم اللاعب الأسود' : 'Black Player'}
                className="px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
              />
              <input
                type="text"
                required
                value={pEvent}
                onChange={(e) => setPEvent(e.target.value)}
                placeholder={lang === 'ar' ? 'البطولة / الحدث' : 'Event'}
                className="px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={1800}
                  max={2100}
                  value={pYear}
                  onChange={(e) => setPYear(Number(e.target.value))}
                  placeholder="Year"
                  className="px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
                />
                <input
                  type="number"
                  min={600}
                  max={3200}
                  value={pRating}
                  onChange={(e) => setPRating(Number(e.target.value))}
                  placeholder="Elo"
                  className="px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
                />
              </div>

              <select
                value={pTheme}
                onChange={(e) => setPTheme(e.target.value as SacrificeTheme)}
                className="px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
              >
                {Object.entries(THEME_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v[lang]}
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={pDiff}
                  onChange={(e) => setPDiff(e.target.value as DifficultyLevel)}
                  className="px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
                >
                  {Object.entries(DIFFICULTY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v[lang]}
                    </option>
                  ))}
                </select>
                <select
                  value={pPiece}
                  onChange={(e) => setPPiece(e.target.value as 'Q' | 'R' | 'B' | 'N' | 'P')}
                  className="px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
                >
                  <option value="Q">Q (Queen)</option>
                  <option value="R">R (Rook)</option>
                  <option value="B">B (Bishop)</option>
                  <option value="N">N (Knight)</option>
                  <option value="P">P (Pawn)</option>
                </select>
              </div>
            </div>

            <input
              type="text"
              required
              dir="ltr"
              value={pFen}
              onChange={(e) => setPFen(e.target.value)}
              placeholder="FEN (e.g. r1bq1rk1/pp2bppp/2n1p3/3nN3/3P4/3B4/PP2QPPP/R1B2RK1 w - - 0 12)"
              className="w-full px-3 py-2 rounded-lg text-xs font-mono-tabular bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                dir="ltr"
                value={pSetupMove}
                onChange={(e) => setPSetupMove(e.target.value)}
                placeholder="Setup Move (optional)"
                className="px-3 py-2 rounded-lg text-xs font-mono-tabular bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
              />
              <input
                type="text"
                required
                dir="ltr"
                value={pSolutionText}
                onChange={(e) => setPSolutionText(e.target.value)}
                placeholder="Solution SAN (e.g. Bxh7+ Kxh7 Qh5+)"
                className="sm:col-span-2 px-3 py-2 rounded-lg text-xs font-mono-tabular bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={0}
                value={pBrilliantIdx}
                onChange={(e) => setPBrilliantIdx(Number(e.target.value))}
                placeholder="Brilliant Move Index (0-based)"
                className="px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
              />
              <input
                type="text"
                dir="ltr"
                value={pEvalLabel}
                onChange={(e) => setPEvalLabel(e.target.value)}
                placeholder="Eval Label (+4.5 or #3)"
                className="px-3 py-2 rounded-lg text-xs font-mono-tabular bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
              />
            </div>

            <textarea
              required
              rows={2}
              value={pExplAr}
              onChange={(e) => setPExplAr(e.target.value)}
              placeholder={lang === 'ar' ? 'شرح التضحية بالعربية...' : 'Arabic Explanation...'}
              className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={pHint1Ar}
                onChange={(e) => setPHint1Ar(e.target.value)}
                placeholder={lang === 'ar' ? 'التلميح 1 بالعربية' : 'Hint 1 (Arabic)'}
                className="px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
              />
              <input
                type="text"
                value={pHint2Ar}
                onChange={(e) => setPHint2Ar(e.target.value)}
                placeholder={lang === 'ar' ? 'التلميح 2 بالعربية' : 'Hint 2 (Arabic)'}
                className="px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
              />
            </div>

            {puzzleError && (
              <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-500">
                {puzzleError}
              </div>
            )}

            <button
              type="submit"
              disabled={savingPuzzle}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-bold bg-[#1BA6B8] hover:bg-[#1793A4] text-white cursor-pointer"
            >
              {savingPuzzle ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              <span>{lang === 'ar' ? 'نشر اللغز لجميع المشتركين' : 'Publish Puzzle Live'}</span>
            </button>
          </form>

          {/* Existing Custom Puzzles List */}
          <div className="lg:col-span-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">
                {lang === 'ar' ? 'الألغاز المضافة من الإدارة' : 'Admin Custom Puzzles'}
              </h2>
              <span className="text-xs font-mono-tabular text-slate-500">
                {customPuzzles.length}
              </span>
            </div>

            {loadingPuzzles ? (
              <Loader2 className="w-5 h-5 animate-spin text-[#1BA6B8] mx-auto my-6" />
            ) : customPuzzles.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                {lang === 'ar'
                  ? 'لم تُضف ألغاز مخصصة بعد. استخدم النموذج لإضافة لغز فوري.'
                  : 'No custom puzzles added yet.'}
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[520px] overflow-y-auto">
                {customPuzzles.map((pz) => (
                  <div
                    key={pz.id}
                    className="rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          {lang === 'ar' ? pz.titleAr : pz.titleEn}
                        </p>
                        <p className="text-[11px] text-slate-500 font-mono-tabular">
                          {pz.playerWhite} vs {pz.playerBlack} · {pz.rating} Elo
                        </p>
                      </div>
                      <span
                        className={`text-[11px] font-semibold ${
                          pz.isActive ? 'text-emerald-500' : 'text-slate-400'
                        }`}
                      >
                        {pz.isActive ? (lang === 'ar' ? 'مفعل' : 'Active') : lang === 'ar' ? 'مخفي' : 'Hidden'}
                      </span>
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectPuzzleById(pz.id)}
                        className="px-2.5 py-1 rounded bg-[#1BA6B8]/15 text-[#0E7490] dark:text-[#22D3EE] text-[11px] font-semibold cursor-pointer"
                      >
                        {lang === 'ar' ? 'تجربة' : 'Test'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTogglePuzzleActive(pz)}
                        className="p-1.5 rounded bg-slate-200 dark:bg-slate-800 cursor-pointer"
                        title="Toggle visibility"
                      >
                        {pz.isActive ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomPuzzle(pz.id)}
                        className="p-1.5 rounded bg-slate-200 dark:bg-slate-800 hover:text-rose-500 cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 3: GLOBAL SETTINGS & ANNOUNCEMENTS */}
      {section === 'settings' && (
        <form
          onSubmit={handleSaveGlobalConfig}
          className="max-w-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
        >
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[#1BA6B8]" />
            <span>
              {lang === 'ar' ? 'الإعلان العام والتحكم في التسجيل' : 'Global Announcement & Registration Control'}
            </span>
          </h2>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {lang === 'ar' ? 'إعلان الإدارة للأعضاء (بالعربية)' : 'Admin Announcement (Arabic)'}
            </label>
            <input
              type="text"
              maxLength={300}
              value={cfgAnnAr}
              onChange={(e) => setCfgAnnAr(e.target.value)}
              placeholder={
                lang === 'ar'
                  ? 'اتركه فارغاً لإخفاء الشريط الإعلاني...'
                  : 'Leave blank to hide banner...'
              }
              className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {lang === 'ar' ? 'إعلان الإدارة للأعضاء (بالإنجليزية)' : 'Admin Announcement (English)'}
            </label>
            <input
              type="text"
              maxLength={300}
              value={cfgAnnEn}
              onChange={(e) => setCfgAnnEn(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {lang === 'ar' ? 'معرّف لغز اليوم المميز (اختياري)' : 'Featured Puzzle ID (Optional)'}
            </label>
            <input
              type="text"
              dir="ltr"
              maxLength={128}
              value={cfgFeatured}
              onChange={(e) => setCfgFeatured(e.target.value)}
              placeholder="e.g. morphy-opera-1858"
              className="w-full px-3 py-2 rounded-lg text-xs font-mono-tabular bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
            />
          </div>

          <label className="flex items-center gap-2.5 text-xs font-medium cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={cfgSignups}
              onChange={(e) => setCfgSignups(e.target.checked)}
              className="rounded border-slate-300 text-[#1BA6B8]"
            />
            <span>
              {lang === 'ar'
                ? 'السماح بتسجيل اشتراكات جديدة عبر Gmail'
                : 'Allow new Gmail member signups'}
            </span>
          </label>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={savingConfig}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-[#1BA6B8] hover:bg-[#1793A4] text-white cursor-pointer"
            >
              {savingConfig ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{lang === 'ar' ? 'حفظ الإعدادات' : 'Save Settings'}</span>
            </button>
            {configSaved && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-500">
                <Check className="w-4 h-4" />
                <span>{lang === 'ar' ? 'تم التحديث' : 'Updated'}</span>
              </span>
            )}
          </div>
        </form>
      )}
    </div>
  );
};

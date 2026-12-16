import { DifficultyLevel, Language, MoveClassification, SacrificeTheme } from '../types/chess';

export const THEME_LABELS: Record<SacrificeTheme, { ar: string; en: string }> = {
  queen_sac: { ar: 'تضحية بالوزير', en: 'Queen Sacrifice' },
  greek_gift: { ar: 'هدية الإغريق', en: 'Greek Gift' },
  rook_sac: { ar: 'تضحية بالرخ', en: 'Rook Sacrifice' },
  minor_sac: { ar: 'تضحية قطعة خفيفة', en: 'Minor Piece Sac' },
  deflection: { ar: 'تضحية التشتيت', en: 'Deflection' },
  clearance: { ar: 'إخلاء المسار', en: 'Clearance Sac' },
};

export const DIFFICULTY_LABELS: Record<DifficultyLevel, { ar: string; en: string }> = {
  intermediate: { ar: 'متوسط', en: 'Intermediate' },
  advanced: { ar: 'متقدم', en: 'Advanced' },
  master: { ar: 'أستاذ', en: 'Master' },
  grandmaster: { ar: 'أستاذ كبير', en: 'Grandmaster' },
};

export const CLASSIFICATION_LABELS: Record<
  MoveClassification,
  { ar: string; en: string; symbol: string; colorClass: string }
> = {
  brilliant: {
    ar: 'نقلة عبقرية',
    en: 'Brilliant',
    symbol: '!!',
    colorClass: 'text-[#22D3EE]',
  },
  great: {
    ar: 'نقلة قوية',
    en: 'Great',
    symbol: '!',
    colorClass: 'text-sky-400',
  },
  best: {
    ar: 'أفضل نقلة',
    en: 'Best',
    symbol: '✓',
    colorClass: 'text-emerald-400',
  },
  inaccuracy: {
    ar: 'عدم دقة',
    en: 'Inaccuracy',
    symbol: '?!',
    colorClass: 'text-amber-400',
  },
  mistake: {
    ar: 'خطأ',
    en: 'Mistake',
    symbol: '?',
    colorClass: 'text-orange-400',
  },
  blunder: {
    ar: 'خطأ فادح',
    en: 'Blunder',
    symbol: '??',
    colorClass: 'text-rose-400',
  },
};

export const UI_COPY: Record<
  Language,
  {
    navPuzzles: string;
    navEngine: string;
    navDashboard: string;
    navArchive: string;
    nextBrilliant: string;
    whiteToMove: string;
    blackToMove: string;
    findBrilliant: string;
    brilliantFoundTitle: string;
    puzzleSolvedTitle: string;
    wrongMoveTitle: string;
    wrongMoveDesc: string;
    opponentThinking: string;
    hintBtn: string;
    backBtn: string;
    retryBtn: string;
    solutionBtn: string;
    shortSolutionBtn: string;
    flipBoard: string;
    analyzeInLab: string;
    watchFullMatch: string;
    playAsGm: string;
    nextPuzzleBtn: string;
    engineTitle: string;
    engineSearching: string;
    engineReady: string;
    depthLabel: string;
    nodesLabel: string;
    npsLabel: string;
    bestLines: string;
    moveListTitle: string;
    sacrificedLabel: string;
    ratingLabel: string;
    streakLabel: string;
    accuracyLabel: string;
    solvedLabel: string;
    brilliantsLabel: string;
    avgTimeLabel: string;
    dashboardTitle: string;
    dashboardSubtitle: string;
    ratingProgression: string;
    themeMastery: string;
    moveQualityTitle: string;
    recentHistory: string;
    emptyDashboardTitle: string;
    emptyDashboardDesc: string;
    startFirstPuzzle: string;
    resetStats: string;
    archiveTitle: string;
    archiveSubtitle: string;
    searchPlaceholder: string;
    allThemes: string;
    allDifficulties: string;
    allPieces: string;
    solveNow: string;
    solvedBadge: string;
    engineLabTitle: string;
    engineLabSubtitle: string;
    loadFen: string;
    resetPosition: string;
    undoMove: string;
    fenPlaceholder: string;
    boardThemeLabel: string;
    soundOn: string;
    soundOff: string;
    promoteTitle: string;
    tablePuzzle: string;
    tableTheme: string;
    tableRating: string;
    tableTime: string;
    tableOutcome: string;
    tableAction: string;
    outcomeBrilliant: string;
    outcomeSolved: string;
    outcomeFailed: string;
    reviewBtn: string;
    evalBarHint: string;
    matchReplayTitle: string;
    jumpToBrilliant: string;
    backToPuzzles: string;
    openingLabel: string;
    dateVenueLabel: string;
  }
> = {
  ar: {
    navPuzzles: 'الألغاز',
    navEngine: 'مختبر المحرك',
    navDashboard: 'لوحة الأداء',
    navArchive: 'مكتبة التضحيات',
    nextBrilliant: 'التحدي التالي',
    whiteToMove: 'دور الأبيض للعب',
    blackToMove: 'دور الأسود للعب',
    findBrilliant: 'اعثر على التضحية العبقرية (!!)',
    brilliantFoundTitle: 'نقلة عبقرية !! (Brilliant Move)',
    puzzleSolvedTitle: 'أحسنت! تم حل اللغز بنجاح',
    wrongMoveTitle: 'نقلة غير دقيقة — المحرك يوضح السبب',
    wrongMoveDesc: 'هذه النقلة لا تحافظ على أفضلية التضحية الحاسمة. حاول البحث عن نقلة إجبارية أو تضحية.',
    opponentThinking: 'الخصم ينفذ الرد الإجباري...',
    hintBtn: 'تلميح',
    backBtn: 'رجوع',
    retryBtn: 'إعادة المحاولة',
    solutionBtn: 'عرض الحل',
    shortSolutionBtn: 'الحل',
    flipBoard: 'عكس الرقعة',
    analyzeInLab: 'تحليل بالمحرك',
    watchFullMatch: 'شاهد المباراة التاريخية',
    playAsGm: 'تقمص دور الأستاذ الكبير',
    nextPuzzleBtn: 'اللغز التالي',
    engineTitle: 'تحليل محركات الشطرنج العالمية',
    engineSearching: 'جاري الحساب العميق...',
    engineReady: 'التحليل جاهز',
    depthLabel: 'العمق',
    nodesLabel: 'العقد',
    npsLabel: 'عقدة/ث',
    bestLines: 'أفضل التفريعات (Multi-PV)',
    moveListTitle: 'سجل النقلات',
    sacrificedLabel: 'القطعة المضحى بها',
    ratingLabel: 'التصنيف التكتيكي',
    streakLabel: 'سلسلة النجاح',
    accuracyLabel: 'الدقة',
    solvedLabel: 'الألغاز المحلولة',
    brilliantsLabel: 'نقلات عبقرية !!',
    avgTimeLabel: 'متوسط الزمن',
    dashboardTitle: 'لوحة الأداء والإحصائيات التكتيكية',
    dashboardSubtitle: 'متابعة دقيقة لتطور تصنيفك التكتيكي، إتقان التضحيات، ودقة حساباتك أمام المحرك.',
    ratingProgression: 'منحنى تطور التصنيف التكتيكي',
    themeMastery: 'إتقان أنماط التضحيات',
    moveQualityTitle: 'توزيع جودة النقلات',
    recentHistory: 'سجل الألغاز الأخيرة',
    emptyDashboardTitle: 'ابدأ رحلتك نحو النقلات العبقرية',
    emptyDashboardDesc: 'حل أول لغز تضحية لتظهر هنا تحليلات أدائك، منحنى التصنيف التكتيكي، وإحصائيات الدقة لكل نمط.',
    startFirstPuzzle: 'ابدأ أول لغز الآن',
    resetStats: 'إعادة ضبط الإحصائيات',
    archiveTitle: 'مكتبة التضحيات والنقلات العبقرية',
    archiveSubtitle: 'مكتبة ضخمة تضم أكثر من 1,000 لغز تضحية ومباراة تاريخية كاملة مصنفة حسب النمط والقطعة والتصنيف.',
    searchPlaceholder: 'ابحث باسم اللاعب، البطولة، الافتتاح، أو اللغز...',
    allThemes: 'جميع الأنماط',
    allDifficulties: 'جميع المستويات',
    allPieces: 'جميع القطع',
    solveNow: 'حل اللغز',
    solvedBadge: 'تم الحل',
    engineLabTitle: 'مختبر تحليل المحركات العالمية',
    engineLabSubtitle: 'اختبر أي موقف شطرنجي بحرية مع التبديل بين محركات التحليل الأعمق وتفريعات Multi-PV.',
    loadFen: 'تحميل FEN',
    resetPosition: 'الوضع الابتدائي',
    undoMove: 'تراجع',
    fenPlaceholder: 'ألصق كود FEN هنا...',
    boardThemeLabel: 'تصميم الرقعة',
    soundOn: 'الصوت مفعل',
    soundOff: 'الصوت مكتوم',
    promoteTitle: 'اختر قطعة الترقية',
    tablePuzzle: 'اللغز',
    tableTheme: 'نمط التضحية',
    tableRating: 'التصنيف',
    tableTime: 'الزمن',
    tableOutcome: 'النتيجة',
    tableAction: 'إجراء',
    outcomeBrilliant: 'عبقري !!',
    outcomeSolved: 'محلول',
    outcomeFailed: 'محاولة غير مكتملة',
    reviewBtn: 'تحليل',
    evalBarHint: 'مؤشر التقييم المباشر',
    matchReplayTitle: 'مسرح المباريات التاريخية',
    jumpToBrilliant: 'القفز إلى لحظة التضحية !!',
    backToPuzzles: 'العودة للألغاز',
    openingLabel: 'الافتتاح',
    dateVenueLabel: 'التاريخ والمكان',
  },
  en: {
    navPuzzles: 'Puzzles',
    navEngine: 'Engine Lab',
    navDashboard: 'Dashboard',
    navArchive: 'Sacrifice Library',
    nextBrilliant: 'Next Brilliant',
    whiteToMove: 'White to move',
    blackToMove: 'Black to move',
    findBrilliant: 'Find the Brilliant Sacrifice (!!)',
    brilliantFoundTitle: 'Brilliant Move !!',
    puzzleSolvedTitle: 'Puzzle Solved!',
    wrongMoveTitle: 'Not the sharpest continuation',
    wrongMoveDesc: 'That move misses the decisive tactical sacrifice. Look for a forcing check or decoy.',
    opponentThinking: 'Opponent playing forced response...',
    hintBtn: 'Hint',
    backBtn: 'Back',
    retryBtn: 'Retry',
    solutionBtn: 'Show Solution',
    shortSolutionBtn: 'Solution',
    flipBoard: 'Flip Board',
    analyzeInLab: 'Open in Engine Lab',
    watchFullMatch: 'Watch GM Match',
    playAsGm: 'Play as the GM',
    nextPuzzleBtn: 'Next Puzzle',
    engineTitle: 'Global Chess Engine Analysis',
    engineSearching: 'Calculating lines...',
    engineReady: 'Analysis Ready',
    depthLabel: 'Depth',
    nodesLabel: 'Nodes',
    npsLabel: 'NPS',
    bestLines: 'Top Engine Lines (Multi-PV)',
    moveListTitle: 'Move Notation',
    sacrificedLabel: 'Sacrificed Piece',
    ratingLabel: 'Tactical Rating',
    streakLabel: 'Current Streak',
    accuracyLabel: 'Accuracy',
    solvedLabel: 'Puzzles Solved',
    brilliantsLabel: 'Brilliants Found',
    avgTimeLabel: 'Avg Solve Time',
    dashboardTitle: 'Tactical Performance & Analytics',
    dashboardSubtitle: 'Track your tactical Elo progression, sacrifice theme mastery, and precision against global engines.',
    ratingProgression: 'Tactical Rating Progression',
    themeMastery: 'Sacrifice Theme Mastery',
    moveQualityTitle: 'Move Quality Distribution',
    recentHistory: 'Recent Puzzle Attempts',
    emptyDashboardTitle: 'Begin Your Brilliant Move Journey',
    emptyDashboardDesc: 'Solve your first sacrifice puzzle to populate your rating progression, theme mastery, and engine accuracy metrics.',
    startFirstPuzzle: 'Solve First Puzzle',
    resetStats: 'Reset Stats',
    archiveTitle: 'Complete Sacrifice & Brilliancy Library',
    archiveSubtitle: 'Over 1,000 curated Grandmaster matches and tactical sacrifice puzzles organized by motif, piece, and Elo.',
    searchPlaceholder: 'Search player, tournament, opening, or puzzle...',
    allThemes: 'All Themes',
    allDifficulties: 'All Levels',
    allPieces: 'All Pieces',
    solveNow: 'Solve',
    solvedBadge: 'Solved',
    engineLabTitle: 'Global Engine Analysis Lab',
    engineLabSubtitle: 'Explore any position freely and switch between deeper search engines and Stockfish Cloud NNUE.',
    loadFen: 'Load FEN',
    resetPosition: 'Start Position',
    undoMove: 'Undo',
    fenPlaceholder: 'Paste FEN string here...',
    boardThemeLabel: 'Board Style',
    soundOn: 'Sound On',
    soundOff: 'Sound Off',
    promoteTitle: 'Choose Promotion Piece',
    tablePuzzle: 'Puzzle',
    tableTheme: 'Theme',
    tableRating: 'Rating',
    tableTime: 'Time',
    tableOutcome: 'Outcome',
    tableAction: 'Action',
    outcomeBrilliant: 'Brilliant !!',
    outcomeSolved: 'Solved',
    outcomeFailed: 'Incomplete',
    reviewBtn: 'Analyze',
    evalBarHint: 'Live Engine Evaluation',
    matchReplayTitle: 'Grandmaster Match Theater',
    jumpToBrilliant: 'Jump to Brilliant Moment !!',
    backToPuzzles: 'Back to Puzzles',
    openingLabel: 'Opening',
    dateVenueLabel: 'Date & Venue',
  },
};

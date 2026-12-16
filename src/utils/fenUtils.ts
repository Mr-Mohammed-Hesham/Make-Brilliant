import { Chess } from 'chess.js';

const BIDI_AND_ZERO_WIDTH_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;

/**
 * Normalizes any pasted FEN (including 4-field or 5-field FENs, "FEN:" prefixes,
 * quotes, or stray RTL/bidi characters) into a clean 6-field ASCII FEN candidate.
 */
export function normalizeFenInput(raw: string): string {
  const cleaned = raw
    .replace(BIDI_AND_ZERO_WIDTH_RE, '')
    .trim()
    .replace(/^fen\s*[:=]\s*/i, '')
    .replace(/^["']|["']$/g, '')
    .replace(/\s+/g, ' ');
  if (!cleaned) return '';
  const parts = cleaned.split(' ');
  if (parts.length === 4) {
    return `${cleaned} 0 1`;
  }
  if (parts.length === 5) {
    return `${cleaned} 1`;
  }
  return cleaned;
}

/**
 * Validates and sanitizes castling & en-passant fields so any external chess
 * engine or GUI accepts the exported FEN without strict-parser errors.
 * Returns null if the input is not a valid chess position.
 */
export function validateStrictFen(raw: string): string | null {
  const normalized = normalizeFenInput(raw);
  if (!normalized) return null;
  try {
    const g = new Chess(normalized);
    const parts = g.fen().replace(BIDI_AND_ZERO_WIDTH_RE, '').trim().split(' ');
    if (parts.length !== 6) return g.fen();

    // Sanitize castling availability against actual King & Rook squares
    const rawCastle = parts[2];
    let cleanCastle = '';
    const wKing = g.get('e1');
    const bKing = g.get('e8');
    if (wKing?.type === 'k' && wKing.color === 'w') {
      const h1 = g.get('h1');
      const a1 = g.get('a1');
      if (rawCastle.includes('K') && h1?.type === 'r' && h1.color === 'w') cleanCastle += 'K';
      if (rawCastle.includes('Q') && a1?.type === 'r' && a1.color === 'w') cleanCastle += 'Q';
    }
    if (bKing?.type === 'k' && bKing.color === 'b') {
      const h8 = g.get('h8');
      const a8 = g.get('a8');
      if (rawCastle.includes('k') && h8?.type === 'r' && h8.color === 'b') cleanCastle += 'k';
      if (rawCastle.includes('q') && a8?.type === 'r' && a8.color === 'b') cleanCastle += 'q';
    }
    parts[2] = cleanCastle || '-';

    // Sanitize en-passant square: keep only if a legal en-passant capture actually exists
    if (parts[3] !== '-') {
      const hasLegalEp = g.moves({ verbose: true }).some((m) => m.flags.includes('e'));
      if (!hasLegalEp) {
        parts[3] = '-';
      }
    }

    const sanitized = parts.join(' ');
    return new Chess(sanitized).fen();
  } catch {
    return null;
  }
}

/**
 * Produces a canonical 6-field ASCII FEN verified by chess.js so any external
 * chess GUI or engine accepts it without parsing errors.
 */
export function exportCleanFen(fen: string): string {
  return validateStrictFen(fen) ?? normalizeFenInput(fen);
}

/**
 * Iframe-safe & mobile-safe clipboard copy for FEN strings.
 * Tries navigator.clipboard.writeText and falls back to document.execCommand('copy').
 */
export async function copyFenSafely(fen: string): Promise<boolean> {
  const cleanFen = exportCleanFen(fen);
  if (!cleanFen) return false;

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(cleanFen);
      return true;
    } catch {
      // Blocked by iframe permissions policy — fall back to textarea selection copy
    }
  }

  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = cleanFen;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '0';
      textarea.style.left = '0';
      textarea.style.width = '1px';
      textarea.style.height = '1px';
      textarea.style.padding = '0';
      textarea.style.border = 'none';
      textarea.style.outline = 'none';
      textarea.style.boxShadow = 'none';
      textarea.style.background = 'transparent';
      textarea.style.opacity = '0.01';
      textarea.style.fontSize = '16px';
      document.body.appendChild(textarea);
      textarea.focus({ preventScroll: true });
      textarea.select();
      textarea.setSelectionRange(0, cleanFen.length);
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      if (copied) return true;
    } catch {
      // ignore
    }
  }

  return false;
}

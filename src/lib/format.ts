import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Formats inline backtick snippets inside plain Indonesian prompt strings into React-friendly segments.
 */
export function splitInlineCode(text: string): { type: 'text' | 'code' | 'bold'; value: string }[] {
  const tokens: { type: 'text' | 'code' | 'bold'; value: string }[] = [];
  const regex = /(`[^`]+`|\*\*[^*]+\*\*)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      tokens.push({ type: 'text', value: text.slice(lastIdx, match.index) });
    }
    const raw = match[0];
    if (raw.startsWith('`')) {
      tokens.push({ type: 'code', value: raw.slice(1, -1) });
    } else {
      tokens.push({ type: 'bold', value: raw.slice(2, -2) });
    }
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIdx) });
  }
  return tokens;
}

export function formatCellDisplay(
  val: string | number | Uint8Array | null,
  colName: string
): { text: string; isNull: boolean; isNumeric: boolean } {
  if (val === null || val === undefined) {
    return { text: 'NULL', isNull: true, isNumeric: false };
  }
  if (val instanceof Uint8Array) {
    return { text: `[BLOB ${val.byteLength}B]`, isNull: false, isNumeric: false };
  }
  if (typeof val === 'number') {
    const lowerCol = colName.toLowerCase();
    const isIdOrYearOrCount =
      lowerCol.startsWith('id_') ||
      lowerCol === 'tahun' ||
      lowerCol.includes('jumlah_hari') ||
      lowerCol.includes('lama_sewa') ||
      lowerCol.includes('kapasitas') ||
      lowerCol === 'cid' ||
      lowerCol === 'notnull' ||
      lowerCol === 'pk';

    if (isIdOrYearOrCount) {
      return { text: String(val), isNull: false, isNumeric: true };
    }

    const formatted = Number.isInteger(val)
      ? val.toLocaleString('id-ID')
      : val.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return { text: formatted, isNull: false, isNumeric: true };
  }

  const str = String(val);
  if (/^-?\d+\.\d+$/.test(str)) {
    const n = Number(str);
    if (Number.isFinite(n)) {
      return {
        text: n.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        isNull: false,
        isNumeric: true,
      };
    }
  }
  return { text: str, isNull: false, isNumeric: false };
}


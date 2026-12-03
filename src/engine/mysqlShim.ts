import type { Database } from 'sql.js';

export interface SafetyWarning {
  kind: 'UPDATE' | 'DELETE';
  statement: string;
  message: string;
}

export interface PreprocessResult {
  rewrittenSql: string;
  wasRewritten: boolean;
  rewriteNotes: string[];
  warnings: SafetyWarning[];
  createsOrDropsView: boolean;
}

function variadic<T extends (...args: unknown[]) => unknown>(fn: T): T {
  Object.defineProperty(fn, 'length', { value: -1 });
  return fn;
}

function parseSqlDate(val: unknown): Date | null {
  if (val === null || val === undefined) return null;
  const str = String(val).trim();
  const match = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const [, y, m, d] = match;
    return new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  }
  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatLocalNow(): { date: string; datetime: string } {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  return { date, datetime: `${date} ${time}` };
}

/**
 * Registers MySQL-compatible scalar functions onto a sql.js Database instance.
 * Must be called on every fresh or restored Database before running queries/views.
 */
export function registerMySqlFunctions(db: Database): void {
  db.run('PRAGMA foreign_keys = ON;');

  // CONCAT(a, b, ...) — MySQL returns NULL if any argument is NULL
  db.create_function(
    'CONCAT',
    variadic((...args: unknown[]) => {
      if (args.length === 0) return '';
      if (args.some((a) => a === null || a === undefined)) return null;
      return args.map((a) => String(a)).join('');
    })
  );

  // CONCAT_WS(sep, a, b, ...) — skips NULL values after separator
  db.create_function(
    'CONCAT_WS',
    variadic((...args: unknown[]) => {
      if (args.length === 0) return null;
      const [sep, ...rest] = args;
      if (sep === null || sep === undefined) return null;
      return rest
        .filter((a) => a !== null && a !== undefined)
        .map((a) => String(a))
        .join(String(sep));
    })
  );

  // GREATEST(a, b, ...)
  db.create_function(
    'GREATEST',
    variadic((...args: unknown[]) => {
      if (args.length === 0) return null;
      if (args.some((a) => a === null || a === undefined)) return null;
      const allNumeric = args.every(
        (a) => typeof a === 'number' || (typeof a === 'string' && /^-?\d+(\.\d+)?$/.test(a.trim()))
      );
      if (allNumeric) {
        return Math.max(...args.map((a) => Number(a)));
      }
      return args.map((a) => String(a)).reduce((max, cur) => (cur > max ? cur : max));
    })
  );

  // LEAST(a, b, ...)
  db.create_function(
    'LEAST',
    variadic((...args: unknown[]) => {
      if (args.length === 0) return null;
      if (args.some((a) => a === null || a === undefined)) return null;
      const allNumeric = args.every(
        (a) => typeof a === 'number' || (typeof a === 'string' && /^-?\d+(\.\d+)?$/.test(a.trim()))
      );
      if (allNumeric) {
        return Math.min(...args.map((a) => Number(a)));
      }
      return args.map((a) => String(a)).reduce((min, cur) => (cur < min ? cur : min));
    })
  );

  // IF(cond, true_val, false_val)
  db.create_function('IF', ((cond: unknown, trueVal: unknown, falseVal: unknown) => {
    const isTruthy =
      cond !== null &&
      cond !== undefined &&
      cond !== 0 &&
      cond !== false &&
      cond !== '0' &&
      cond !== '';
    return isTruthy ? trueVal : falseVal;
  }) as (...args: unknown[]) => unknown);

  // ISNULL(expr)
  db.create_function('ISNULL', ((val: unknown) => (val === null || val === undefined ? 1 : 0)) as (
    ...args: unknown[]
  ) => unknown);

  // NOW() & CURDATE()
  db.create_function('NOW', () => formatLocalNow().datetime);
  db.create_function('CURDATE', () => formatLocalNow().date);
  db.create_function('CURRENT_DATE_FN', () => formatLocalNow().date);

  // DATEDIFF(d1, d2) -> d1 - d2 in days
  db.create_function('DATEDIFF', ((d1: unknown, d2: unknown) => {
    const date1 = parseSqlDate(d1);
    const date2 = parseSqlDate(d2);
    if (!date1 || !date2) return null;
    return Math.round((date1.getTime() - date2.getTime()) / 86_400_000);
  }) as (...args: unknown[]) => unknown);

  // YEAR(date), MONTH(date), DAY(date), DAYOFMONTH(date)
  db.create_function('YEAR', ((d: unknown) => {
    const parsed = parseSqlDate(d);
    return parsed ? parsed.getUTCFullYear() : null;
  }) as (...args: unknown[]) => unknown);

  db.create_function('MONTH', ((d: unknown) => {
    const parsed = parseSqlDate(d);
    return parsed ? parsed.getUTCMonth() + 1 : null;
  }) as (...args: unknown[]) => unknown);

  const dayExtractor = ((d: unknown) => {
    const parsed = parseSqlDate(d);
    return parsed ? parsed.getUTCDate() : null;
  }) as (...args: unknown[]) => unknown;

  db.create_function('DAY', dayExtractor);
  db.create_function('DAYOFMONTH', dayExtractor);

  // LEFT(str, len) & RIGHT(str, len)
  db.create_function('LEFT', ((str: unknown, len: unknown) => {
    if (str === null || str === undefined || len === null || len === undefined) return null;
    return String(str).slice(0, Math.max(0, Number(len)));
  }) as (...args: unknown[]) => unknown);

  db.create_function('RIGHT', ((str: unknown, len: unknown) => {
    if (str === null || str === undefined || len === null || len === undefined) return null;
    const n = Math.max(0, Number(len));
    if (n === 0) return '';
    return String(str).slice(-n);
  }) as (...args: unknown[]) => unknown);
}

/**
 * Splits a SQL script into individual statements while respecting single/double/backtick quotes and comments.
 */
export function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let quoteChar: string | null = null;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (inLineComment) {
      current += ch;
      if (ch === '\n') inLineComment = false;
      continue;
    }

    if (inBlockComment) {
      current += ch;
      if (ch === '*' && next === '/') {
        current += next;
        i++;
        inBlockComment = false;
      }
      continue;
    }

    if (quoteChar) {
      current += ch;
      if (ch === quoteChar) {
        if (next === quoteChar) {
          current += next;
          i++;
        } else {
          quoteChar = null;
        }
      } else if (ch === '\\' && next) {
        current += next;
        i++;
      }
      continue;
    }

    if (ch === '-' && next === '-') {
      inLineComment = true;
      current += ch;
      continue;
    }

    if (ch === '#') {
      inLineComment = true;
      current += '--';
      continue;
    }

    if (ch === '/' && next === '*') {
      inBlockComment = true;
      current += ch;
      continue;
    }

    if (ch === "'" || ch === '"' || ch === '`') {
      quoteChar = ch;
      current += ch;
      continue;
    }

    if (ch === ';') {
      const trimmed = current.trim();
      if (trimmed && stripSqlComments(trimmed).trim().length > 0) {
        statements.push(trimmed);
      }
      current = '';
      continue;
    }

    current += ch;
  }

  const tail = current.trim();
  if (tail && stripSqlComments(tail).trim().length > 0) {
    statements.push(tail);
  }

  return statements;
}

export function stripSqlComments(sql: string): string {
  let out = '';
  let quoteChar: string | null = null;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    const next = sql[i + 1];
    if (quoteChar) {
      out += ch;
      if (ch === quoteChar) {
        if (next === quoteChar) {
          out += next;
          i++;
        } else {
          quoteChar = null;
        }
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quoteChar = ch;
      out += ch;
      continue;
    }
    if (ch === '-' && next === '-') {
      while (i < sql.length && sql[i] !== '\n') i++;
      out += '\n';
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < sql.length && !(sql[i] === '*' && sql[i + 1] === '/')) i++;
      i++;
      out += ' ';
      continue;
    }
    out += ch;
  }
  return out;
}

function stripStringLiterals(sql: string): string {
  return stripSqlComments(sql).replace(/'(?:''|\\'|[^'])*'|"(?:""|\\"|[^"])*"/g, "''");
}

function unquoteIdentifier(ident: string): string {
  return ident.replace(/^[`"]+|[`"]+$/g, '');
}

/**
 * Pre-processes MySQL syntax into SQLite/sql.js compatible statements
 * and detects unsafe UPDATE / DELETE statements without WHERE.
 */
export function preprocessMySql(rawSql: string): PreprocessResult {
  const statements = splitSqlStatements(rawSql);
  const rewrittenParts: string[] = [];
  const rewriteNotes: string[] = [];
  const warnings: SafetyWarning[] = [];
  let wasRewritten = false;
  let createsOrDropsView = false;

  for (const stmt of statements) {
    const clean = stripSqlComments(stmt).trim();
    const masked = stripStringLiterals(clean);

    // Safety check: UPDATE / DELETE without WHERE
    if (/^UPDATE\s+/i.test(masked) && !/\bWHERE\b/i.test(masked)) {
      warnings.push({
        kind: 'UPDATE',
        statement: clean,
        message:
          'Peringatan sintaks: query UPDATE dijalankan tanpa klausa WHERE sehingga mengubah seluruh baris pada tabel. Gunakan Reset database jika tidak disengaja.',
      });
    } else if (/^DELETE\s+FROM\s+/i.test(masked) && !/\bWHERE\b/i.test(masked)) {
      warnings.push({
        kind: 'DELETE',
        statement: clean,
        message:
          'Peringatan sintaks: query DELETE dijalankan tanpa klausa WHERE sehingga menghapus seluruh baris pada tabel. Gunakan Reset database jika tidak disengaja.',
      });
    }

    // Track view mutations for live sidebar refresh
    if (/^(?:CREATE\s+(?:OR\s+REPLACE\s+)?VIEW|DROP\s+VIEW)\b/i.test(masked)) {
      createsOrDropsView = true;
    }

    // 1. CREATE OR REPLACE VIEW <name> AS <select>
    const createOrReplaceMatch = clean.match(
      /^CREATE\s+OR\s+REPLACE\s+VIEW\s+(?:IF\s+NOT\s+EXISTS\s+)?([`"\w]+)\s+AS\s+([\s\S]+)$/i
    );
    if (createOrReplaceMatch) {
      const viewIdent = createOrReplaceMatch[1];
      const viewBody = createOrReplaceMatch[2].trim();
      rewrittenParts.push(`DROP VIEW IF EXISTS ${viewIdent};\nCREATE VIEW ${viewIdent} AS\n${viewBody};`);
      wasRewritten = true;
      rewriteNotes.push(`CREATE OR REPLACE VIEW ${unquoteIdentifier(viewIdent)} → DROP + CREATE VIEW`);
      continue;
    }

    // 2. SHOW TABLES [FROM rental_mobil]
    if (/^SHOW\s+TABLES(?:\s+(?:FROM|IN)\s+[`"\w]+)?$/i.test(clean)) {
      rewrittenParts.push(
        `SELECT name AS Tables_in_rental_mobil FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name;`
      );
      wasRewritten = true;
      rewriteNotes.push('SHOW TABLES → sqlite_master');
      continue;
    }

    // 3. SHOW FULL TABLES [FROM rental_mobil] [WHERE Table_type = '...']
    const showFullMatch = clean.match(
      /^SHOW\s+FULL\s+TABLES(?:\s+(?:FROM|IN)\s+[`"\w]+)?(?:\s+WHERE\s+Table_type\s*=\s*'([^']+)')?$/i
    );
    if (showFullMatch) {
      const filterType = showFullMatch[1]?.toUpperCase();
      const whereType =
        filterType === 'VIEW'
          ? `type = 'view'`
          : filterType === 'BASE TABLE'
          ? `type = 'table'`
          : `type IN ('table', 'view')`;
      rewrittenParts.push(
        `SELECT name AS Tables_in_rental_mobil, CASE WHEN type = 'view' THEN 'VIEW' ELSE 'BASE TABLE' END AS Table_type FROM sqlite_master WHERE ${whereType} AND name NOT LIKE 'sqlite_%' ORDER BY Table_type, name;`
      );
      wasRewritten = true;
      rewriteNotes.push('SHOW FULL TABLES → sqlite_master (BASE TABLE + VIEW)');
      continue;
    }

    // 4. DESCRIBE / DESC / SHOW COLUMNS FROM <tabel>
    const descMatch =
      clean.match(/^(?:DESCRIBE|DESC)\s+([`"\w]+)$/i) ||
      clean.match(/^SHOW\s+(?:FULL\s+)?COLUMNS\s+(?:FROM|IN)\s+([`"\w]+)$/i);
    if (descMatch) {
      const tableName = unquoteIdentifier(descMatch[1]);
      rewrittenParts.push(`PRAGMA table_info(\`${tableName}\`);`);
      wasRewritten = true;
      rewriteNotes.push(`DESCRIBE ${tableName} → PRAGMA table_info(${tableName})`);
      continue;
    }

    // 5. SHOW CREATE VIEW <nama>
    const showCreateViewMatch = clean.match(/^SHOW\s+CREATE\s+VIEW\s+([`"\w]+)$/i);
    if (showCreateViewMatch) {
      const viewName = unquoteIdentifier(showCreateViewMatch[1]).replace(/'/g, "''");
      rewrittenParts.push(
        `SELECT name AS "View", sql AS "Create View" FROM sqlite_master WHERE type = 'view' AND name = '${viewName}';`
      );
      wasRewritten = true;
      rewriteNotes.push(`SHOW CREATE VIEW ${viewName} → sqlite_master.sql`);
      continue;
    }

    // 6. SHOW CREATE TABLE <nama>
    const showCreateTableMatch = clean.match(/^SHOW\s+CREATE\s+TABLE\s+([`"\w]+)$/i);
    if (showCreateTableMatch) {
      const tableName = unquoteIdentifier(showCreateTableMatch[1]).replace(/'/g, "''");
      rewrittenParts.push(
        `SELECT name AS "Table", sql AS "Create Table" FROM sqlite_master WHERE type = 'table' AND name = '${tableName}';`
      );
      wasRewritten = true;
      rewriteNotes.push(`SHOW CREATE TABLE ${tableName} → sqlite_master.sql`);
      continue;
    }

    // 7. USE rental_mobil
    if (/^USE\s+[`"\w]+$/i.test(clean)) {
      rewrittenParts.push(`SELECT 'rental_mobil' AS active_database;`);
      wasRewritten = true;
      rewriteNotes.push('USE rental_mobil → active sandbox');
      continue;
    }

    // 8. Strip optional database qualifier `rental_mobil`.<table> if user writes it
    const strippedDbPrefix = clean.replace(/`?rental_mobil`?\./gi, '');
    if (strippedDbPrefix !== clean) {
      wasRewritten = true;
    }

    rewrittenParts.push(`${strippedDbPrefix};`);
  }

  return {
    rewrittenSql: rewrittenParts.join('\n'),
    wasRewritten,
    rewriteNotes,
    warnings,
    createsOrDropsView,
  };
}


import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import { SEED_SQL } from '@/data/seedSql';
import { preprocessMySql, registerMySqlFunctions } from '@/engine/mysqlShim';
import {
  clearDbSnapshotFromIdb,
  loadDbSnapshotFromIdb,
  saveDbSnapshotToIdb,
} from '@/engine/storage';
import type { ExecutionResult, QueryResultTable } from '@/types/studio';

export interface ActiveViewInfo {
  name: string;
  sql: string;
  columns: string[];
  isBuiltin: boolean;
}

export interface PragmaColumnInfo {
  cid: number;
  name: string;
  type: string;
  notNull: boolean;
  defaultValue: string | null;
  isPk: boolean;
}

export interface DatabaseRelationSummary {
  name: string;
  type: 'table' | 'view';
  sql: string;
  rowCount: number;
  columnCount: number;
  isBuiltinView: boolean;
}

export interface BrowseRelationOptions {
  sortColumn?: string | null;
  sortDirection?: 'ASC' | 'DESC';
  filterColumn?: string | null;
  filterExactValue?: string | number | null;
  search?: string;
  limit?: number;
  offset?: number;
}

export interface BrowseRelationResult {
  relationName: string;
  relationType: 'table' | 'view';
  ddlSql: string;
  totalRows: number;
  filteredRows: number;
  table: QueryResultTable;
  pragmaColumns: PragmaColumnInfo[];
  executedSql: string;
  error?: string;
}

export interface DmlOperationResult {
  ok: boolean;
  affectedRows: number;
  executedSql: string;
  error?: string;
}

const BUILTIN_VIEW_NAMES = new Set([
  'v_rental_lengkap',
  'v_ketersediaan_armada_aktif',
  'v_tagihan_pembayaran_rental',
  'v_riwayat_pengembalian_denda',
  'v_aktivitas_pelanggan',
  'v_kinerja_sopir',
]);

let sqlStaticPromise: Promise<SqlJsStatic> | null = null;

export function getSqlJs(): Promise<SqlJsStatic> {
  if (!sqlStaticPromise) {
    sqlStaticPromise = initSqlJs({
      locateFile: () => '/wasm/sql-wasm.wasm',
    });
  }
  return sqlStaticPromise;
}

export async function initWorkspaceDatabase(): Promise<{
  SQL: SqlJsStatic;
  db: Database;
  restoredFromIdb: boolean;
}> {
  const SQL = await getSqlJs();
  const savedBytes = await loadDbSnapshotFromIdb();

  if (savedBytes && savedBytes.byteLength > 0) {
    try {
      const db = new SQL.Database(savedBytes);
      registerMySqlFunctions(db);
      db.run('PRAGMA foreign_keys = ON;');
      // Sanity check schema exists
      const check = db.exec("SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'rental';");
      if (check.length > 0 && Number(check[0].values[0][0]) === 1) {
        return { SQL, db, restoredFromIdb: true };
      }
      db.close();
    } catch {
      // Fallback to clean seed if snapshot corrupted
    }
  }

  const db = new SQL.Database();
  registerMySqlFunctions(db);
  db.run(SEED_SQL);
  await saveDbSnapshotToIdb(db.export());
  return { SQL, db, restoredFromIdb: false };
}

export async function resetWorkspaceDatabase(SQL: SqlJsStatic, prevDb?: Database | null): Promise<Database> {
  if (prevDb) {
    try {
      prevDb.close();
    } catch {
      // ignore
    }
  }
  await clearDbSnapshotFromIdb();
  const db = new SQL.Database();
  registerMySqlFunctions(db);
  db.run(SEED_SQL);
  await saveDbSnapshotToIdb(db.export());
  return db;
}

export function executeWorkspaceQuery(db: Database, rawSql: string): ExecutionResult {
  const start = performance.now();
  const prep = preprocessMySql(rawSql);

  if (!prep.rewrittenSql.trim()) {
    return {
      ok: false,
      tables: [],
      affectedRows: 0,
      executionTimeMs: 0,
      rewrittenSql: '',
      wasRewritten: false,
      rewriteNotes: [],
      warnings: [],
      createsOrDropsView: false,
      error: 'Query kosong. Ketik perintah SQL terlebih dahulu.',
    };
  }

  try {
    const rawResults = db.exec(prep.rewrittenSql);
    const affectedRows = db.getRowsModified();
    const tables: QueryResultTable[] = rawResults.map((r) => ({
      columns: r.columns,
      values: r.values as (string | number | Uint8Array | null)[][],
    }));

    return {
      ok: true,
      tables,
      affectedRows,
      executionTimeMs: Math.round((performance.now() - start) * 100) / 100,
      rewrittenSql: prep.rewrittenSql,
      wasRewritten: prep.wasRewritten,
      rewriteNotes: prep.rewriteNotes,
      warnings: prep.warnings,
      createsOrDropsView: prep.createsOrDropsView,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      tables: [],
      affectedRows: 0,
      executionTimeMs: Math.round((performance.now() - start) * 100) / 100,
      rewrittenSql: prep.rewrittenSql,
      wasRewritten: prep.wasRewritten,
      rewriteNotes: prep.rewriteNotes,
      warnings: prep.warnings,
      createsOrDropsView: false,
      error: message,
    };
  }
}

export function inspectDatabaseViews(db: Database): ActiveViewInfo[] {
  try {
    const res = db.exec(
      "SELECT name, sql FROM sqlite_master WHERE type = 'view' ORDER BY name ASC;"
    );
    if (res.length === 0) return [];
    return res[0].values.map(([nameVal, sqlVal]) => {
      const name = String(nameVal);
      const sql = String(sqlVal ?? '');
      let columns: string[] = [];
      try {
        const info = db.exec(`PRAGMA table_info(\`${name}\`);`);
        if (info.length > 0) {
          columns = info[0].values.map((row) => String(row[1]));
        }
      } catch {
        columns = [];
      }
      return {
        name,
        sql,
        columns,
        isBuiltin: BUILTIN_VIEW_NAMES.has(name),
      };
    });
  } catch {
    return [];
  }
}

export function getTableRowCounts(db: Database, names: string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const name of names) {
    try {
      const res = db.exec(`SELECT COUNT(*) FROM \`${name}\`;`);
      counts[name] = res.length > 0 ? Number(res[0].values[0][0]) : 0;
    } catch {
      counts[name] = 0;
    }
  }
  return counts;
}

export function peekRelationSample(
  db: Database,
  relationName: string,
  limit = 5
): { totalRows: number; sample: QueryResultTable; error?: string } {
  try {
    const countRes = db.exec(`SELECT COUNT(*) FROM \`${relationName}\`;`);
    const totalRows = countRes.length > 0 ? Number(countRes[0].values[0][0]) : 0;
    const sampleRes = db.exec(`SELECT * FROM \`${relationName}\` LIMIT ${limit};`);
    if (sampleRes.length === 0) {
      const colsRes = db.exec(`PRAGMA table_info(\`${relationName}\`);`);
      const cols = colsRes.length > 0 ? colsRes[0].values.map((r) => String(r[1])) : [];
      return { totalRows, sample: { columns: cols, values: [] } };
    }
    return {
      totalRows,
      sample: {
        columns: sampleRes[0].columns,
        values: sampleRes[0].values as (string | number | Uint8Array | null)[][],
      },
    };
  } catch (err) {
    return {
      totalRows: 0,
      sample: { columns: [], values: [] },
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function escapeSqlLiteral(val: string | number | null): string {
  if (val === null) return 'NULL';
  if (typeof val === 'number') return String(val);
  return `'${val.replace(/'/g, "''")}'`;
}

function quoteIdent(ident: string): string {
  return `\`${ident.replace(/`/g, '``')}\``;
}

function getRelationMasterInfo(
  db: Database,
  relationName: string
): { name: string; type: 'table' | 'view'; sql: string } | null {
  const res = db.exec(
    "SELECT name, type, sql FROM sqlite_master WHERE type IN ('table', 'view') AND name = ? AND name NOT LIKE 'sqlite_%';",
    [relationName]
  );
  if (res.length === 0 || res[0].values.length === 0) return null;
  const [nameVal, typeVal, sqlVal] = res[0].values[0];
  return {
    name: String(nameVal),
    type: String(typeVal) === 'view' ? 'view' : 'table',
    sql: String(sqlVal ?? ''),
  };
}

function getPragmaColumns(db: Database, relationName: string): PragmaColumnInfo[] {
  const res = db.exec(`PRAGMA table_info(${quoteIdent(relationName)});`);
  if (res.length === 0) return [];
  return res[0].values.map((row) => ({
    cid: Number(row[0]),
    name: String(row[1]),
    type: String(row[2] ?? ''),
    notNull: Number(row[3]) === 1,
    defaultValue: row[4] === null || row[4] === undefined ? null : String(row[4]),
    isPk: Number(row[5]) > 0,
  }));
}

export function listDatabaseRelations(db: Database): DatabaseRelationSummary[] {
  try {
    const res = db.exec(
      "SELECT name, type, sql FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%' ORDER BY CASE type WHEN 'table' THEN 0 ELSE 1 END, name ASC;"
    );
    if (res.length === 0) return [];

    return res[0].values.map(([nameVal, typeVal, sqlVal]) => {
      const name = String(nameVal);
      const type: 'table' | 'view' = String(typeVal) === 'view' ? 'view' : 'table';
      const sql = String(sqlVal ?? '');
      let rowCount = 0;
      let columnCount = 0;
      try {
        const countRes = db.exec(`SELECT COUNT(*) FROM ${quoteIdent(name)};`);
        rowCount = countRes.length > 0 ? Number(countRes[0].values[0][0]) : 0;
      } catch {
        rowCount = 0;
      }
      try {
        columnCount = getPragmaColumns(db, name).length;
      } catch {
        columnCount = 0;
      }
      return {
        name,
        type,
        sql,
        rowCount,
        columnCount,
        isBuiltinView: type === 'view' && BUILTIN_VIEW_NAMES.has(name),
      };
    });
  } catch {
    return [];
  }
}

export function browseRelationRows(
  db: Database,
  relationName: string,
  options: BrowseRelationOptions = {}
): BrowseRelationResult {
  const master = getRelationMasterInfo(db, relationName);
  if (!master) {
    return {
      relationName,
      relationType: 'table',
      ddlSql: '',
      totalRows: 0,
      filteredRows: 0,
      table: { columns: [], values: [] },
      pragmaColumns: [],
      executedSql: '',
      error: `Tabel atau view "${relationName}" tidak ditemukan di database aktif.`,
    };
  }

  try {
    const pragmaColumns = getPragmaColumns(db, master.name);
    const validCols = new Set(pragmaColumns.map((c) => c.name));
    const quotedRel = quoteIdent(master.name);

    const totalRes = db.exec(`SELECT COUNT(*) FROM ${quotedRel};`);
    const totalRows = totalRes.length > 0 ? Number(totalRes[0].values[0][0]) : 0;

    const whereParts: string[] = [];
    const displayWhereParts: string[] = [];
    const params: (string | number | null)[] = [];

    if (
      options.filterColumn &&
      validCols.has(options.filterColumn) &&
      options.filterExactValue !== undefined &&
      options.filterExactValue !== null
    ) {
      whereParts.push(`${quoteIdent(options.filterColumn)} = ?`);
      displayWhereParts.push(
        `${options.filterColumn} = ${escapeSqlLiteral(options.filterExactValue)}`
      );
      params.push(options.filterExactValue);
    }

    const cleanSearch = (options.search ?? '').trim();
    if (cleanSearch && pragmaColumns.length > 0) {
      const likeTerm = `%${cleanSearch}%`;
      const orClauses = pragmaColumns.map(
        (c) => `LOWER(COALESCE(CAST(${quoteIdent(c.name)} AS TEXT), '')) LIKE LOWER(?)`
      );
      whereParts.push(`(${orClauses.join(' OR ')})`);
      displayWhereParts.push(
        `/* filter: ${cleanSearch.replace(/\*\//g, '')} */`
      );
      for (let i = 0; i < pragmaColumns.length; i += 1) {
        params.push(likeTerm);
      }
    }

    const whereSql = whereParts.length > 0 ? ` WHERE ${whereParts.join(' AND ')}` : '';
    const displayWhereSql =
      displayWhereParts.length > 0 ? ` WHERE ${displayWhereParts.join(' AND ')}` : '';

    const filteredRes = db.exec(
      `SELECT COUNT(*) FROM ${quotedRel}${whereSql};`,
      params
    );
    const filteredRows =
      filteredRes.length > 0 ? Number(filteredRes[0].values[0][0]) : 0;

    let orderSql = '';
    let displayOrderSql = '';
    if (options.sortColumn && validCols.has(options.sortColumn)) {
      const dir = options.sortDirection === 'DESC' ? 'DESC' : 'ASC';
      orderSql = ` ORDER BY ${quoteIdent(options.sortColumn)} ${dir}`;
      displayOrderSql = ` ORDER BY ${options.sortColumn} ${dir}`;
    }

    const hasLimit = typeof options.limit === 'number' && options.limit > 0;
    const safeLimit = hasLimit ? Math.max(1, Math.min(500, Math.floor(options.limit!))) : 0;
    const safeOffset = hasLimit ? Math.max(0, Math.floor(options.offset ?? 0)) : 0;
    const limitSql = hasLimit ? ` LIMIT ${safeLimit} OFFSET ${safeOffset}` : '';

    const dataSql = `SELECT * FROM ${quotedRel}${whereSql}${orderSql}${limitSql};`;
    const displaySql = `SELECT * FROM ${master.name}${displayWhereSql}${displayOrderSql}${limitSql};`;

    const dataRes = db.exec(dataSql, params);
    const table: QueryResultTable =
      dataRes.length > 0
        ? {
            columns: dataRes[0].columns,
            values: dataRes[0].values as (string | number | Uint8Array | null)[][],
          }
        : {
            columns: pragmaColumns.map((c) => c.name),
            values: [],
          };

    return {
      relationName: master.name,
      relationType: master.type,
      ddlSql: master.sql,
      totalRows,
      filteredRows,
      table,
      pragmaColumns,
      executedSql: displaySql,
    };
  } catch (err) {
    return {
      relationName: master.name,
      relationType: master.type,
      ddlSql: master.sql,
      totalRows: 0,
      filteredRows: 0,
      table: { columns: [], values: [] },
      pragmaColumns: [],
      executedSql: '',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function insertTableRow(
  db: Database,
  tableName: string,
  valuesByCol: Record<string, string | number | null>
): DmlOperationResult {
  const master = getRelationMasterInfo(db, tableName);
  if (!master || master.type !== 'table') {
    return {
      ok: false,
      affectedRows: 0,
      executedSql: '',
      error: `Hanya tabel dasar yang dapat menerima INSERT ("${tableName}" bukan tabel).`,
    };
  }

  const pragmaCols = getPragmaColumns(db, master.name);
  const validColMap = new Map(pragmaCols.map((c) => [c.name, c]));

  const cols: string[] = [];
  const params: (string | number | null)[] = [];
  const displayVals: string[] = [];

  for (const [col, val] of Object.entries(valuesByCol)) {
    if (!validColMap.has(col)) continue;
    cols.push(col);
    params.push(val);
    displayVals.push(escapeSqlLiteral(val));
  }

  if (cols.length === 0) {
    return {
      ok: false,
      affectedRows: 0,
      executedSql: '',
      error: 'Isi minimal satu kolom sebelum menyimpan baris baru.',
    };
  }

  const placeholders = cols.map(() => '?').join(', ');
  const sql = `INSERT INTO ${quoteIdent(master.name)} (${cols
    .map(quoteIdent)
    .join(', ')}) VALUES (${placeholders});`;
  const displaySql = `INSERT INTO ${master.name} (${cols.join(', ')}) VALUES (${displayVals.join(
    ', '
  )});`;

  try {
    db.run('PRAGMA foreign_keys = ON;');
    db.run(sql, params);
    return {
      ok: true,
      affectedRows: db.getRowsModified(),
      executedSql: displaySql,
    };
  } catch (err) {
    return {
      ok: false,
      affectedRows: 0,
      executedSql: displaySql,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function deleteTableRowByPk(
  db: Database,
  tableName: string,
  pkColumn: string,
  pkValue: string | number
): DmlOperationResult {
  const master = getRelationMasterInfo(db, tableName);
  if (!master || master.type !== 'table') {
    return {
      ok: false,
      affectedRows: 0,
      executedSql: '',
      error: `"${tableName}" bukan tabel dasar.`,
    };
  }

  const pragmaCols = getPragmaColumns(db, master.name);
  if (!pragmaCols.some((c) => c.name === pkColumn)) {
    return {
      ok: false,
      affectedRows: 0,
      executedSql: '',
      error: `Kolom primary key "${pkColumn}" tidak valid.`,
    };
  }

  const sql = `DELETE FROM ${quoteIdent(master.name)} WHERE ${quoteIdent(pkColumn)} = ?;`;
  const displaySql = `DELETE FROM ${master.name} WHERE ${pkColumn} = ${escapeSqlLiteral(
    pkValue
  )};`;

  try {
    db.run('PRAGMA foreign_keys = ON;');
    db.run(sql, [pkValue]);
    return {
      ok: true,
      affectedRows: db.getRowsModified(),
      executedSql: displaySql,
    };
  } catch (err) {
    return {
      ok: false,
      affectedRows: 0,
      executedSql: displaySql,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}


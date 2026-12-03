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


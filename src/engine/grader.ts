import type { SqlJsStatic, Database } from 'sql.js';
import { SEED_SQL } from '@/data/seedSql';
import { preprocessMySql, registerMySqlFunctions } from '@/engine/mysqlShim';
import type {
  CellMismatch,
  GradeResult,
  QueryResultTable,
  Scenario,
} from '@/types/studio';

export function createCleanSnapshot(SQL: SqlJsStatic): Database {
  const db = new SQL.Database();
  registerMySqlFunctions(db);
  db.run(SEED_SQL);
  return db;
}

function toResultTable(raw: { columns: string[]; values: unknown[][] } | undefined): QueryResultTable {
  if (!raw) return { columns: [], values: [] };
  return {
    columns: raw.columns,
    values: raw.values as (string | number | Uint8Array | null)[][],
  };
}

function parseNumeric(val: unknown): number | null {
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
      const n = Number(trimmed);
      return Number.isFinite(n) ? n : null;
    }
  }
  return null;
}

function valuesEqual(actual: unknown, expected: unknown): boolean {
  if (actual === null || actual === undefined) {
    return expected === null || expected === undefined;
  }
  if (expected === null || expected === undefined) {
    return false;
  }

  const numA = parseNumeric(actual);
  const numB = parseNumeric(expected);
  if (numA !== null && numB !== null) {
    return Math.abs(numA - numB) <= 0.01;
  }

  return String(actual).trim() === String(expected).trim();
}

function formatCellValue(val: unknown): string {
  if (val === null || val === undefined) return 'NULL';
  const num = parseNumeric(val);
  if (num !== null) {
    return Number.isInteger(num) ? String(num) : num.toFixed(2);
  }
  return String(val).trim();
}

function canonicalRowKey(row: unknown[]): string {
  return row
    .map((cell) => {
      if (cell === null || cell === undefined) return '\u0000NULL';
      const num = parseNumeric(cell);
      if (num !== null) return `\u0001${num.toFixed(2)}`;
      return `\u0002${String(cell).trim()}`;
    })
    .join('\u001F');
}

function sortRowsCanonically(rows: (string | number | Uint8Array | null)[][]): (string | number | Uint8Array | null)[][] {
  return [...rows].sort((a, b) => {
    const keyA = canonicalRowKey(a);
    const keyB = canonicalRowKey(b);
    return keyA < keyB ? -1 : keyA > keyB ? 1 : 0;
  });
}

function compareTables(
  actual: QueryResultTable,
  expected: QueryResultTable,
  options: {
    strictColumnNames?: boolean;
    checkOrder?: boolean;
    scenario: Scenario;
    userSql: string;
  }
): Omit<GradeResult, 'executionTimeMs'> {
  const details: string[] = [];

  // 1. Check column count
  if (actual.columns.length !== expected.columns.length) {
    details.push(
      `Jumlah kolom output kamu ${actual.columns.length} (${actual.columns.join(', ') || 'kosong'}), seharusnya ${expected.columns.length} kolom (${expected.columns.join(', ')}).`
    );
    return {
      passed: false,
      summary: 'Jumlah kolom belum sesuai permintaan soal',
      details,
      trapHint: options.scenario.commonTrap,
      expectedColumns: expected.columns,
      actualColumns: actual.columns,
      expectedRowCount: expected.values.length,
      actualRowCount: actual.values.length,
      expectedPreview: { columns: expected.columns, values: expected.values.slice(0, 8) },
      actualPreview: { columns: actual.columns, values: actual.values.slice(0, 8) },
    };
  }

  // 2. Check column names if strictColumnNames
  if (options.strictColumnNames) {
    const mismatchedCols: string[] = [];
    for (let i = 0; i < expected.columns.length; i++) {
      if (actual.columns[i].trim().toLowerCase() !== expected.columns[i].trim().toLowerCase()) {
        mismatchedCols.push(
          `Kolom ke-${i + 1}: tertulis \`${actual.columns[i]}\`, seharusnya \`${expected.columns[i]}\``
        );
      }
    }
    if (mismatchedCols.length > 0) {
      return {
        passed: false,
        summary: 'Nama kolom atau alias (AS) belum sesuai spesifikasi.',
        details: [
          ...mismatchedCols,
          'Pastikan penulisan alias kolom menggunakan klausa `AS <nama_kolom>` sesuai instruksi soal.',
        ],
        trapHint: options.scenario.commonTrap,
        expectedColumns: expected.columns,
        actualColumns: actual.columns,
        expectedRowCount: expected.values.length,
        actualRowCount: actual.values.length,
        expectedPreview: { columns: expected.columns, values: expected.values.slice(0, 8) },
        actualPreview: { columns: actual.columns, values: actual.values.slice(0, 8) },
      };
    }
  }

  // 3. Check row count with contextual SQL diagnostics
  if (actual.values.length !== expected.values.length) {
    details.push(
      `Jumlah baris hasil eksekusi kamu ${actual.values.length} baris, sedangkan solusi referensi menghasilkan ${expected.values.length} baris.`
    );

    const upperSql = options.userSql.toUpperCase();
    if (
      actual.values.length < expected.values.length &&
      options.scenario.concepts.some((c) => c.toUpperCase().includes('LEFT JOIN')) &&
      !/\bLEFT\s+(?:OUTER\s+)?JOIN\b/.test(upperSql)
    ) {
      details.push(
        'Terdeteksi kamu belum memakai `LEFT JOIN` — baris dengan nilai relasi `NULL` (misal `id_sopir IS NULL` atau entitas tanpa transaksi) ikut terbuang oleh `INNER JOIN`.'
      );
    } else if (
      actual.values.length > expected.values.length &&
      options.scenario.referenceQuery.toUpperCase().includes('DIBATALKAN') &&
      !upperSql.includes('DIBATALKAN')
    ) {
      details.push(
        "Cek apakah kamu sudah mengecualikan transaksi berstatus `'Dibatalkan'` sesuai permintaan soal."
      );
    } else if (
      options.scenario.concepts.some((c) => c.toUpperCase().includes('LIMIT')) &&
      !upperSql.includes('LIMIT')
    ) {
      details.push('Pastikan kamu menambahkan klausa `LIMIT` sesuai jumlah baris yang diminta.');
    }

    return {
      passed: false,
      summary: `Jumlah baris belum tepat (${actual.values.length} vs ${expected.values.length} baris)`,
      details,
      trapHint: options.scenario.commonTrap,
      expectedColumns: expected.columns,
      actualColumns: actual.columns,
      expectedRowCount: expected.values.length,
      actualRowCount: actual.values.length,
      expectedPreview: { columns: expected.columns, values: expected.values.slice(0, 8) },
      actualPreview: { columns: actual.columns, values: actual.values.slice(0, 8) },
    };
  }

  // 4. Compare cell values (ordered vs unordered)
  const rowsA = options.checkOrder ? actual.values : sortRowsCanonically(actual.values);
  const rowsB = options.checkOrder ? expected.values : sortRowsCanonically(expected.values);

  const mismatches: CellMismatch[] = [];
  for (let r = 0; r < rowsB.length; r++) {
    for (let c = 0; c < expected.columns.length; c++) {
      if (!valuesEqual(rowsA[r][c], rowsB[r][c])) {
        if (mismatches.length < 5) {
          mismatches.push({
            rowIndex: r + 1,
            columnName: expected.columns[c],
            actual: formatCellValue(rowsA[r][c]),
            expected: formatCellValue(rowsB[r][c]),
          });
        }
      }
    }
  }

  if (mismatches.length > 0) {
    // Check if unordered rows actually match when checkOrder = true!
    if (options.checkOrder) {
      const sortedA = sortRowsCanonically(actual.values);
      const sortedB = sortRowsCanonically(expected.values);
      let sameUnordered = true;
      outer: for (let r = 0; r < sortedB.length; r++) {
        for (let c = 0; c < expected.columns.length; c++) {
          if (!valuesEqual(sortedA[r][c], sortedB[r][c])) {
            sameUnordered = false;
            break outer;
          }
        }
      }
      if (sameUnordered) {
        return {
          passed: false,
          summary: 'Isi data sudah benar, namun urutan baris belum sesuai',
          details: [
            'Seluruh baris dan nilai sudah cocok, tetapi urutan baris berbeda dari yang diminta.',
            'Periksa kembali klausa `ORDER BY` beserta arah pengurutan (`ASC` / `DESC`).',
          ],
          trapHint: options.scenario.commonTrap,
          expectedColumns: expected.columns,
          actualColumns: actual.columns,
          expectedRowCount: expected.values.length,
          actualRowCount: actual.values.length,
          sampleMismatches: mismatches,
          expectedPreview: { columns: expected.columns, values: expected.values.slice(0, 8) },
          actualPreview: { columns: actual.columns, values: actual.values.slice(0, 8) },
        };
      }
    }

    details.push(
      `Ditemukan perbedaan nilai pada hasil query (contoh baris #${mismatches[0].rowIndex} kolom \`${mismatches[0].columnName}\`: dapat \`${mismatches[0].actual}\`, seharusnya \`${mismatches[0].expected}\`).`
    );

    return {
      passed: false,
      summary: 'Nilai sel pada tabel hasil belum cocok dengan solusi referensi',
      details,
      trapHint: options.scenario.commonTrap,
      expectedColumns: expected.columns,
      actualColumns: actual.columns,
      expectedRowCount: expected.values.length,
      actualRowCount: actual.values.length,
      sampleMismatches: mismatches,
      expectedPreview: { columns: expected.columns, values: expected.values.slice(0, 8) },
      actualPreview: { columns: actual.columns, values: actual.values.slice(0, 8) },
    };
  }

  return {
    passed: true,
    summary: `Sesuai referensi (${actual.values.length} baris × ${actual.columns.length} kolom)`,
    details: [options.scenario.explanation],
    expectedColumns: expected.columns,
    actualColumns: actual.columns,
    expectedRowCount: expected.values.length,
    actualRowCount: actual.values.length,
  };
}

/**
 * Result-Based Auto-Grader for SELECT, DML, and CREATE VIEW scenarios.
 * Always evaluates against clean in-memory SQLite snapshots for deterministic accuracy.
 */
export function gradeScenario(
  SQL: SqlJsStatic,
  scenario: Scenario,
  userRawSql: string
): GradeResult {
  const start = performance.now();
  const trimmed = userRawSql.trim();

  if (!trimmed) {
    return {
      passed: false,
      summary: 'Editor SQL masih kosong',
      details: ['Tuliskan query SQL terlebih dahulu sebelum menekan Periksa hasil.'],
      executionTimeMs: 0,
    };
  }

  const userPrep = preprocessMySql(trimmed);
  const refPrep = preprocessMySql(scenario.referenceQuery);

  if (scenario.requireWhereClause && userPrep.warnings.length > 0) {
    return {
      passed: false,
      summary: 'Query ditolak: klausa WHERE wajib disertakan',
      details: userPrep.warnings.map((w) => w.message),
      trapHint: scenario.commonTrap,
      executionTimeMs: Math.round((performance.now() - start) * 100) / 100,
    };
  }

  const userDb = createCleanSnapshot(SQL);
  const refDb = createCleanSnapshot(SQL);

  try {
    if (scenario.category === 'SELECT') {
      const userExec = userDb.exec(userPrep.rewrittenSql);
      const refExec = refDb.exec(refPrep.rewrittenSql);

      if (userExec.length === 0) {
        return {
          passed: false,
          summary: 'Query tidak mengembalikan tabel hasil (SELECT)',
          details: [
            'Skenario ini meminta query pembacaan data (`SELECT`) yang menghasilkan baris dan kolom.',
          ],
          executionTimeMs: Math.round((performance.now() - start) * 100) / 100,
        };
      }

      const actualTable = toResultTable(userExec[userExec.length - 1]);
      const expectedTable = toResultTable(refExec[refExec.length - 1]);

      const comparison = compareTables(actualTable, expectedTable, {
        strictColumnNames: scenario.strictColumnNames,
        checkOrder: scenario.checkOrder,
        scenario,
        userSql: trimmed,
      });

      return {
        ...comparison,
        executionTimeMs: Math.round((performance.now() - start) * 100) / 100,
      };
    }

    if (scenario.category === 'DML') {
      userDb.run(userPrep.rewrittenSql);
      const userModified = userDb.getRowsModified();

      refDb.run(refPrep.rewrittenSql);
      const refModified = refDb.getRowsModified();

      if (
        scenario.expectedAffectedRows !== undefined &&
        userModified !== scenario.expectedAffectedRows
      ) {
        // Still check assertionQuery first to see if multi-statement affected count differs slightly,
        // or report exact affected rows mismatch if assertion also fails.
      }

      const assertionSql = scenario.assertionQuery || 'SELECT 1;';
      const userAssert = toResultTable(userDb.exec(assertionSql)[0]);
      const refAssert = toResultTable(refDb.exec(assertionSql)[0]);

      const comparison = compareTables(userAssert, refAssert, {
        strictColumnNames: false,
        checkOrder: true,
        scenario,
        userSql: trimmed,
      });

      if (!comparison.passed) {
        return {
          ...comparison,
          summary: 'Perubahan data (DML) belum sesuai kondisi target',
          details: [
            `Baris terdampak terakhir: ${userModified} (referensi: ${scenario.expectedAffectedRows ?? refModified}).`,
            ...comparison.details,
          ],
          executionTimeMs: Math.round((performance.now() - start) * 100) / 100,
        };
      }

      return {
        passed: true,
        summary: `DML terverifikasi (${userModified} baris terdampak)`,
        details: [scenario.explanation],
        expectedColumns: refAssert.columns,
        actualColumns: userAssert.columns,
        expectedRowCount: refAssert.values.length,
        actualRowCount: userAssert.values.length,
        executionTimeMs: Math.round((performance.now() - start) * 100) / 100,
      };
    }

    // VIEW grading
    const targetView = scenario.targetViewName!;
    userDb.run(userPrep.rewrittenSql);
    refDb.run(refPrep.rewrittenSql);

    const checkView = userDb.exec(
      `SELECT name FROM sqlite_master WHERE type = 'view' AND LOWER(name) = LOWER('${targetView.replace(/'/g, "''")}');`
    );

    if (checkView.length === 0 || checkView[0].values.length === 0) {
      const createdViews = userDb.exec(
        `SELECT name FROM sqlite_master WHERE type = 'view' AND name NOT IN ('v_rental_lengkap','v_ketersediaan_armada_aktif','v_tagihan_pembayaran_rental','v_riwayat_pengembalian_denda','v_aktivitas_pelanggan','v_kinerja_sopir');`
      );
      const foundList =
        createdViews.length > 0 ? createdViews[0].values.map((v) => String(v[0])).join(', ') : 'tidak ada';
      return {
        passed: false,
        summary: `View ${targetView} belum ditemukan di database`,
        details: [
          `Soal meminta pembuatan view bernama persis \`${targetView}\` menggunakan \`CREATE VIEW\` atau \`CREATE OR REPLACE VIEW\`.`,
          `View baru yang terdeteksi saat ini: ${foundList}.`,
        ],
        trapHint: scenario.commonTrap,
        executionTimeMs: Math.round((performance.now() - start) * 100) / 100,
      };
    }

    const actualViewName = String(checkView[0].values[0][0]);
    const actualViewData = toResultTable(userDb.exec(`SELECT * FROM \`${actualViewName}\`;`)[0]);
    const expectedViewData = toResultTable(refDb.exec(`SELECT * FROM \`${targetView}\`;`)[0]);

    const comparison = compareTables(actualViewData, expectedViewData, {
      strictColumnNames: scenario.strictColumnNames ?? true,
      checkOrder: scenario.checkOrder ?? false,
      scenario,
      userSql: trimmed,
    });

    if (!comparison.passed) {
      return {
        ...comparison,
        summary: `View ${targetView} berhasil dibuat, namun struktur atau isinya belum tepat`,
        executionTimeMs: Math.round((performance.now() - start) * 100) / 100,
      };
    }

    return {
      passed: true,
      summary: `View ${targetView} sesuai referensi (${actualViewData.values.length} baris × ${actualViewData.columns.length} kolom)`,
      details: [scenario.explanation],
      expectedColumns: expectedViewData.columns,
      actualColumns: actualViewData.columns,
      expectedRowCount: expectedViewData.values.length,
      actualRowCount: actualViewData.values.length,
      executionTimeMs: Math.round((performance.now() - start) * 100) / 100,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const helpfulNotes: string[] = [`SQL Error: ${msg}`];
    if (/CHECK constraint failed/i.test(msg)) {
      helpfulNotes.push(
        'Nilai yang dimasukkan melanggar batasan ENUM (CHECK constraint). Periksa daftar nilai ENUM yang sah di panel Skema.'
      );
    } else if (/UNIQUE constraint failed/i.test(msg)) {
      helpfulNotes.push(
        'Nilai melanggar batasan UNIQUE (duplikat plat_nomor, nik, no_sim, username, atau id_rental pada pengembalian).'
      );
    } else if (/FOREIGN KEY constraint failed/i.test(msg)) {
      helpfulNotes.push(
        'Operasi ditolak oleh aturan Foreign Key (`ON DELETE RESTRICT` atau ID referensi induk tidak ditemukan).'
      );
    }
    return {
      passed: false,
      summary: 'Eksekusi SQL mengalami error sintaks atau constraint',
      details: helpfulNotes,
      trapHint: scenario.commonTrap,
      executionTimeMs: Math.round((performance.now() - start) * 100) / 100,
    };
  } finally {
    userDb.close();
    refDb.close();
  }
}


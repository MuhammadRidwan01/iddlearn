import type { Database } from 'sql.js';
import { stripSqlComments } from '@/engine/mysqlShim';
import type { ExecutionStage } from '@/types/studio';

function findTopLevelKeyword(sql: string, pattern: RegExp, startFrom = 0): { index: number; match: string } | null {
  let depth = 0;
  let quote: string | null = null;

  for (let i = startFrom; i < sql.length; i++) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (quote) {
      if (ch === quote) {
        if (next === quote) {
          i++;
        } else {
          quote = null;
        }
      }
      continue;
    }

    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
      continue;
    }

    if (ch === '(') {
      depth++;
      continue;
    }
    if (ch === ')') {
      depth = Math.max(0, depth - 1);
      continue;
    }

    if (depth === 0) {
      const prevChar = i > 0 ? sql[i - 1] : ' ';
      if (/\w/.test(prevChar)) continue;
      const slice = sql.slice(i);
      const m = slice.match(pattern);
      if (m && m.index === 0) {
        return { index: i, match: m[0] };
      }
    }
  }
  return null;
}

function safeCount(db: Database, countQuery: string): number | null {
  try {
    const res = db.exec(countQuery);
    if (res.length > 0 && res[0].values.length > 0) {
      return Number(res[0].values[0][0]);
    }
  } catch {
    // Ignore estimation failure on complex expressions
  }
  return null;
}

/**
 * Builds a step-by-step logical SQL execution pipeline (FROM -> JOIN -> WHERE -> GROUP BY -> HAVING -> SELECT -> ORDER BY -> LIMIT)
 * with live row-count estimation on the active sql.js database to help team members explain queries during Q&A.
 */
export function buildExecutionBreakdown(
  db: Database,
  rawSql: string,
  finalRowCount: number,
  finalColCount: number
): ExecutionStage[] {
  const cleaned = stripSqlComments(rawSql).trim().replace(/;+\s*$/, '').trim();

  // If CREATE [OR REPLACE] VIEW ... AS SELECT ..., unwrap the SELECT body for inspection
  const viewUnwrap = cleaned.match(/^CREATE\s+(?:OR\s+REPLACE\s+)?VIEW\s+[`"\w]+\s+AS\s+([\s\S]+)$/i);
  const selectSql = viewUnwrap ? viewUnwrap[1].trim() : cleaned;

  if (!/^SELECT\b/i.test(selectSql)) {
    return [];
  }

  const fromHit = findTopLevelKeyword(selectSql, /^FROM\b/i);
  if (!fromHit) {
    return [
      {
        stepOrder: 1,
        clause: 'SELECT',
        snippet: selectSql,
        rowCount: finalRowCount,
        rowLabel: `${finalRowCount} baris`,
        explanation: 'Mengevaluasi ekspresi skalar tanpa membaca tabel dasar.',
      },
    ];
  }

  const whereHit = findTopLevelKeyword(selectSql, /^WHERE\b/i, fromHit.index + 4);
  const groupHit = findTopLevelKeyword(
    selectSql,
    /^GROUP\s+BY\b/i,
    whereHit ? whereHit.index + 5 : fromHit.index + 4
  );
  const havingHit = findTopLevelKeyword(
    selectSql,
    /^HAVING\b/i,
    groupHit ? groupHit.index + 8 : whereHit ? whereHit.index + 5 : fromHit.index + 4
  );
  const orderHit = findTopLevelKeyword(
    selectSql,
    /^ORDER\s+BY\b/i,
    havingHit
      ? havingHit.index + 6
      : groupHit
      ? groupHit.index + 8
      : whereHit
      ? whereHit.index + 5
      : fromHit.index + 4
  );
  const limitHit = findTopLevelKeyword(
    selectSql,
    /^LIMIT\b/i,
    orderHit
      ? orderHit.index + 8
      : havingHit
      ? havingHit.index + 6
      : groupHit
      ? groupHit.index + 8
      : whereHit
      ? whereHit.index + 5
      : fromHit.index + 4
  );

  const selectExpr = selectSql.slice(0, fromHit.index).replace(/\s+/g, ' ').trim();
  const endOfFromJoin =
    whereHit?.index ?? groupHit?.index ?? havingHit?.index ?? orderHit?.index ?? limitHit?.index ?? selectSql.length;
  const fromJoinBlock = selectSql.slice(fromHit.index, endOfFromJoin).trim();

  // Split FROM base table and top-level JOINs inside fromJoinBlock
  const joinRegex = /^(?:(?:INNER|LEFT|RIGHT|CROSS)\s+(?:OUTER\s+)?)?JOIN\b/i;
  const joinPositions: number[] = [];
  let searchPos = 4;
  while (searchPos < fromJoinBlock.length) {
    const jHit = findTopLevelKeyword(fromJoinBlock, joinRegex, searchPos);
    if (!jHit) break;
    joinPositions.push(jHit.index);
    searchPos = jHit.index + jHit.match.length;
  }

  const stages: ExecutionStage[] = [];
  let step = 1;

  const baseFromClause =
    joinPositions.length > 0 ? fromJoinBlock.slice(0, joinPositions[0]).trim() : fromJoinBlock;
  const baseCount = safeCount(db, `SELECT COUNT(*) ${baseFromClause}`);

  stages.push({
    stepOrder: step++,
    clause: 'FROM',
    snippet: baseFromClause.replace(/\s+/g, ' '),
    rowCount: baseCount,
    rowLabel: baseCount !== null ? `${baseCount} baris awal` : 'Sumber utama',
    explanation: 'Mesin SQL memuat tabel dasar pertama sebagai titik awal pembacaan baris.',
  });

  // Progressive JOIN stages
  for (let idx = 0; idx < joinPositions.length; idx++) {
    const jStart = joinPositions[idx];
    const jEnd = idx + 1 < joinPositions.length ? joinPositions[idx + 1] : fromJoinBlock.length;
    const joinSnippet = fromJoinBlock.slice(jStart, jEnd).replace(/\s+/g, ' ').trim();
    const cumulativeFromJoin = fromJoinBlock.slice(0, jEnd);
    const joinCount = safeCount(db, `SELECT COUNT(*) ${cumulativeFromJoin}`);
    const isLeft = /^LEFT\b/i.test(joinSnippet);

    stages.push({
      stepOrder: step++,
      clause: 'JOIN',
      snippet: joinSnippet,
      rowCount: joinCount,
      rowLabel: joinCount !== null ? `${joinCount} baris kombinasi` : 'Relasi digabung',
      explanation: isLeft
        ? 'LEFT JOIN mempertahankan seluruh baris sisi kiri meskipun kunci relasi bernilai NULL (tidak punya pasangan di tabel kanan).'
        : 'INNER JOIN mencocokkan kunci relasi (PK = FK) dan hanya menyimpan baris yang memiliki pasangan valid di kedua sisi.',
    });
  }

  if (whereHit) {
    const endWhere = groupHit?.index ?? havingHit?.index ?? orderHit?.index ?? limitHit?.index ?? selectSql.length;
    const whereSnippet = selectSql.slice(whereHit.index, endWhere).replace(/\s+/g, ' ').trim();
    const afterWhereCount = safeCount(db, `SELECT COUNT(*) ${fromJoinBlock} ${whereSnippet}`);
    stages.push({
      stepOrder: step++,
      clause: 'WHERE',
      snippet: whereSnippet,
      rowCount: afterWhereCount,
      rowLabel: afterWhereCount !== null ? `${afterWhereCount} baris lolos filter` : 'Filter baris',
      explanation: 'Menyaring baris mentah satu per satu SEBELUM pengelompokan (GROUP BY) dijalankan.',
    });
  }

  if (groupHit) {
    const endGroup = havingHit?.index ?? orderHit?.index ?? limitHit?.index ?? selectSql.length;
    const groupSnippet = selectSql.slice(groupHit.index, endGroup).replace(/\s+/g, ' ').trim();
    const wherePart = whereHit
      ? selectSql.slice(whereHit.index, groupHit.index)
      : '';
    const groupCount = safeCount(
      db,
      `SELECT COUNT(*) FROM (SELECT 1 ${fromJoinBlock} ${wherePart} ${groupSnippet}) AS _grp`
    );
    stages.push({
      stepOrder: step++,
      clause: 'GROUP BY',
      snippet: groupSnippet,
      rowCount: groupCount,
      rowLabel: groupCount !== null ? `${groupCount} kelompok unik` : 'Pengelompokan',
      explanation: 'Memadatkan baris yang memiliki nilai kunci sama menjadi satu baris ringkasan untuk dihitung fungsi agregat (COUNT, SUM, AVG).',
    });
  }

  if (havingHit) {
    const endHaving = orderHit?.index ?? limitHit?.index ?? selectSql.length;
    const havingSnippet = selectSql.slice(havingHit.index, endHaving).replace(/\s+/g, ' ').trim();
    const preHaving = selectSql.slice(fromHit.index, endHaving);
    const havingCount = safeCount(
      db,
      `SELECT COUNT(*) FROM (SELECT 1 ${preHaving}) AS _hav`
    );
    stages.push({
      stepOrder: step++,
      clause: 'HAVING',
      snippet: havingSnippet,
      rowCount: havingCount,
      rowLabel: havingCount !== null ? `${havingCount} grup lolos` : 'Filter agregat',
      explanation: 'Menyaring kelompok hasil GROUP BY berdasarkan nilai agregat (berbeda dengan WHERE yang menyaring baris mentah).',
    });
  }

  const preOrderRowCount =
    limitHit !== null
      ? safeCount(
          db,
          `SELECT COUNT(*) FROM (${selectSql.slice(0, orderHit?.index ?? limitHit.index)}) AS _proj`
        ) ?? finalRowCount
      : finalRowCount;

  stages.push({
    stepOrder: step++,
    clause: 'SELECT',
    snippet: selectExpr.length > 140 ? `${selectExpr.slice(0, 137)}...` : selectExpr,
    rowCount: preOrderRowCount,
    rowLabel: `${preOrderRowCount} baris × ${finalColCount} kolom`,
    explanation: 'Memilih kolom akhir, mengevaluasi ekspresi (CASE WHEN, CONCAT, COALESCE), serta memberi nama alias (AS).',
  });

  if (orderHit) {
    const endOrder = limitHit?.index ?? selectSql.length;
    const orderSnippet = selectSql.slice(orderHit.index, endOrder).replace(/\s+/g, ' ').trim();
    stages.push({
      stepOrder: step++,
      clause: 'ORDER BY',
      snippet: orderSnippet,
      rowCount: preOrderRowCount,
      rowLabel: `${preOrderRowCount} baris terurut`,
      explanation: 'Mengurutkan hasil proyeksi (bisa memakai alias kolom dari SELECT karena dieksekusi setelah SELECT).',
    });
  }

  if (limitHit) {
    const limitSnippet = selectSql.slice(limitHit.index).replace(/\s+/g, ' ').trim();
    stages.push({
      stepOrder: step++,
      clause: 'LIMIT',
      snippet: limitSnippet,
      rowCount: finalRowCount,
      rowLabel: `${finalRowCount} baris akhir`,
      explanation: 'Memangkas jumlah baris teratas yang dikembalikan ke layar.',
    });
  }

  return stages;
}


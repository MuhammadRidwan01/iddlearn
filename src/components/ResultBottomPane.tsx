'use client';

import React from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import {
  AlertTriangle,
  Check,
  RotateCcw,
  X,
} from 'lucide-react';
import type {
  ExecutionResult,
  ExecutionStage,
  GradeResult,
  QueryResultTable,
} from '@/types/studio';
import { cn, formatCellDisplay } from '@/lib/format';
import { FormattedText } from '@/components/FormattedText';

export type BottomTabId = 'results' | 'grading' | 'flow';

interface ResultBottomPaneProps {
  activeTab: BottomTabId;
  onTabChange: (tab: BottomTabId) => void;
  execution: ExecutionResult | null;
  grade: GradeResult | null;
  stages: ExecutionStage[];
  onResetDb: () => void;
}

const NUMERIC_NAME_HINT =
  /^(id_|tahun$|lama_|jumlah_|harga_|biaya|total_|sisa_|rata_|denda$|tarif|kapasitas|frekuensi|cid$|notnull$|pk$)/i;

export function inferNumericColumns(table: QueryResultTable): boolean[] {
  return table.columns.map((col, colIdx) => {
    for (const row of table.values) {
      const cell = row[colIdx];
      if (cell !== null && cell !== undefined) {
        return formatCellDisplay(cell, col).isNumeric;
      }
    }
    return NUMERIC_NAME_HINT.test(col);
  });
}

export function ResultBottomPane({
  activeTab,
  onTabChange,
  execution,
  grade,
  stages,
  onResetDb,
}: ResultBottomPaneProps) {
  const lastTable: QueryResultTable | null =
    execution && execution.tables.length > 0
      ? execution.tables[execution.tables.length - 1]
      : null;

  const numericCols = React.useMemo(
    () => (lastTable ? inferNumericColumns(lastTable) : []),
    [lastTable]
  );

  const maxStageRows = React.useMemo(() => {
    const counts = stages
      .map((s) => s.rowCount)
      .filter((c): c is number => typeof c === 'number' && c > 0);
    return counts.length > 0 ? Math.max(...counts) : 1;
  }, [stages]);

  return (
    <Tabs.Root
      value={activeTab}
      onValueChange={(v) => onTabChange(v as BottomTabId)}
      className="flex h-full flex-col bg-surface overflow-hidden"
    >
      {/* Header Bar */}
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-line bg-surface-subtle px-4">
        <Tabs.List aria-label="Panel hasil SQL" className="flex h-full items-center gap-4">
          <Tabs.Trigger
            value="results"
            className={cn(
              'inline-flex h-full items-center gap-2 border-b-2 text-[13px] font-medium transition-colors duration-150 ease-calm',
              activeTab === 'results'
                ? 'border-accent text-ink'
                : 'border-transparent text-ink-muted hover:text-ink'
            )}
          >
            <span>Hasil query</span>
            {lastTable && (
              <span className="font-mono text-xs tabular-nums text-ink-muted">
                {lastTable.values.length}
              </span>
            )}
          </Tabs.Trigger>

          <Tabs.Trigger
            value="grading"
            className={cn(
              'inline-flex h-full items-center gap-2 border-b-2 text-[13px] font-medium transition-colors duration-150 ease-calm',
              activeTab === 'grading'
                ? 'border-accent text-ink'
                : 'border-transparent text-ink-muted hover:text-ink'
            )}
          >
            <span>Evaluasi</span>
            {grade && (
              <span
                className={cn(
                  'font-mono text-xs font-medium',
                  grade.passed ? 'text-positive' : 'text-negative'
                )}
              >
                {grade.passed ? 'Lulus' : 'Selisih'}
              </span>
            )}
          </Tabs.Trigger>

          <Tabs.Trigger
            value="flow"
            className={cn(
              'inline-flex h-full items-center gap-2 border-b-2 text-[13px] font-medium transition-colors duration-150 ease-calm',
              activeTab === 'flow'
                ? 'border-accent text-ink'
                : 'border-transparent text-ink-muted hover:text-ink'
            )}
          >
            <span>Alur eksekusi</span>
            {stages.length > 0 && (
              <span className="font-mono text-xs tabular-nums text-ink-muted">
                {stages.length}
              </span>
            )}
          </Tabs.Trigger>
        </Tabs.List>

        {execution && (
          <div className="flex items-center gap-3 font-mono text-xs tabular-nums text-ink-muted">
            {execution.wasRewritten && execution.rewriteNotes.length > 0 && (
              <span
                title={execution.rewriteNotes.join(' | ')}
                className="hidden md:inline truncate max-w-[260px]"
              >
                shim: {execution.rewriteNotes[0]}
              </span>
            )}
            <span>
              {lastTable ? `${lastTable.values.length} baris · ` : ''}
              {execution.executionTimeMs} ms
            </span>
          </div>
        )}
      </div>

      {/* TAB 1: QUERY RESULTS */}
      <Tabs.Content value="results" className="flex-1 overflow-auto p-4 focus:outline-none">
        {!execution ? (
          <div className="flex h-full flex-col items-center justify-center px-4 text-center">
            <p className="text-[13px] font-medium text-ink-secondary">
              Belum ada query yang dijalankan
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              Tekan{' '}
              <kbd className="rounded border border-line bg-surface-subtle px-1.5 py-0.5 font-mono text-xs text-ink-secondary">
                ⌘↵
              </kbd>{' '}
              untuk menjalankan query, atau{' '}
              <kbd className="rounded border border-line bg-surface-subtle px-1.5 py-0.5 font-mono text-xs text-ink-secondary">
                ⌘⇧↵
              </kbd>{' '}
              untuk menilai jawaban
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Safety Warning Banner */}
            {execution.warnings.map((w, idx) => (
              <div
                key={idx}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line-strong border-l-2 border-l-accent bg-surface-subtle px-4 py-3 text-xs text-ink"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 stroke-[1.5] text-accent" />
                  <div>
                    <p className="font-medium text-ink">{w.message}</p>
                    <p className="mt-1 font-mono text-xs text-ink-muted">{w.statement}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onResetDb}
                  className="btn-press inline-flex h-8 items-center gap-2 rounded-lg border border-line-strong bg-surface px-3 font-medium text-ink hover:bg-surface-elevated"
                >
                  <RotateCcw className="h-4 w-4 stroke-[1.5] text-ink-muted" />
                  <span>Reset database</span>
                </button>
              </div>
            ))}

            {/* SQL Error */}
            {!execution.ok && (
              <div className="rounded-lg border border-line border-l-2 border-l-negative bg-surface-subtle p-4 text-xs">
                <div className="flex items-start gap-2">
                  <X className="mt-0.5 h-4 w-4 shrink-0 stroke-[1.5] text-negative" />
                  <div className="space-y-1">
                    <p className="font-medium text-ink">Eksekusi SQL gagal</p>
                    <p className="font-mono text-xs text-ink-secondary">{execution.error}</p>
                  </div>
                </div>
              </div>
            )}

            {/* DML / DDL Success without SELECT rows */}
            {execution.ok && !lastTable && (
              <div className="rounded-lg border border-line border-l-2 border-l-positive bg-surface-subtle p-4 text-xs">
                <div className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 stroke-[1.5] text-positive" />
                  <span className="font-medium text-ink">
                    Perintah selesai dijalankan · {execution.affectedRows} baris terdampak dan tersimpan di browser
                  </span>
                </div>
              </div>
            )}

            {/* Relational Ledger Result Table */}
            {execution.ok && lastTable && (
              <div className="overflow-x-auto rounded-lg border border-line bg-surface">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-line bg-surface-subtle">
                      <th className="w-10 whitespace-nowrap border-r border-line px-3 py-2 text-right font-mono text-xs font-normal text-ink-muted">
                        #
                      </th>
                      {lastTable.columns.map((col, idx) => (
                        <th
                          key={`${col}-${idx}`}
                          className={cn(
                            'whitespace-nowrap px-4 py-2 font-mono text-xs font-medium text-ink-secondary',
                            numericCols[idx] ? 'text-right' : 'text-left'
                          )}
                        >
                          {col}
                        </th>
                      ))}
                      <th aria-hidden="true" className="w-full p-0" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {lastTable.values.length === 0 ? (
                      <tr>
                        <td
                          colSpan={lastTable.columns.length + 2}
                          className="px-4 py-8 text-center text-xs text-ink-muted"
                        >
                          Query selesai dijalankan dan mengembalikan 0 baris
                        </td>
                      </tr>
                    ) : (
                      lastTable.values.map((row, rIdx) => (
                        <tr
                          key={rIdx}
                          tabIndex={0}
                          className="transition-colors duration-150 ease-calm hover:bg-surface-subtle/70 focus:bg-surface-elevated focus:outline-none"
                        >
                          <td className="whitespace-nowrap border-r border-line px-3 py-2 text-right font-mono text-xs tabular-nums text-ink-muted">
                            {rIdx + 1}
                          </td>
                          {row.map((cell, cIdx) => {
                            const formatted = formatCellDisplay(
                              cell,
                              lastTable.columns[cIdx] ?? ''
                            );
                            const isNum = numericCols[cIdx] || formatted.isNumeric;
                            return (
                              <td
                                key={cIdx}
                                className={cn(
                                  'whitespace-nowrap px-4 py-2',
                                  isNum ? 'font-mono tabular-nums text-right' : 'text-left'
                                )}
                              >
                                {formatted.isNull ? (
                                  <span className="font-mono text-xs text-ink-muted">
                                    NULL
                                  </span>
                                ) : (
                                  <span className="text-ink">{formatted.text}</span>
                                )}
                              </td>
                            );
                          })}
                          <td aria-hidden="true" className="w-full p-0" />
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Tabs.Content>

      {/* TAB 2: GRADING & DIFF */}
      <Tabs.Content value="grading" className="flex-1 overflow-auto p-4 focus:outline-none">
        {!grade ? (
          <div className="flex h-full flex-col items-center justify-center px-4 text-center">
            <p className="text-[13px] font-medium text-ink-secondary">
              Belum ada evaluasi untuk skenario ini
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              Pilih <span className="font-medium text-ink">Submit &amp; Grade</span> untuk membandingkan hasil query dengan solusi referensi pada database bersih
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Verdict Banner */}
            <div
              className={cn(
                'rounded-lg border border-line border-l-2 bg-surface-subtle p-4',
                grade.passed ? 'border-l-positive' : 'border-l-negative'
              )}
            >
              <div className="flex items-start gap-3">
                {grade.passed ? (
                  <Check className="mt-0.5 h-4 w-4 shrink-0 stroke-[1.5] text-positive" />
                ) : (
                  <X className="mt-0.5 h-4 w-4 shrink-0 stroke-[1.5] text-negative" />
                )}
                <div className="space-y-1 text-xs">
                  <p className="text-sm font-medium text-ink">{grade.summary}</p>
                  {grade.details.map((d, i) => (
                    <FormattedText
                      key={i}
                      text={d}
                      className="leading-5 text-ink-secondary"
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Common Trap Note when failed */}
            {!grade.passed && grade.trapHint && (
              <div className="rounded-lg border border-line bg-surface-subtle px-4 py-3 text-xs text-ink-secondary">
                <span className="font-medium text-ink">Catatan jebakan umum: </span>
                <FormattedText text={grade.trapHint} className="inline" />
              </div>
            )}

            {/* Column & Row Summary */}
            {!grade.passed && grade.expectedColumns && grade.actualColumns && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 text-xs">
                <div className="rounded-lg border border-line bg-surface-subtle/50 p-3">
                  <div className="flex items-center justify-between font-medium text-ink-secondary">
                    <span>Output kamu</span>
                    <span className="font-mono tabular-nums text-ink-muted">
                      {grade.actualRowCount ?? 0} baris
                    </span>
                  </div>
                  <p className="mt-2 font-mono text-xs text-ink">
                    {grade.actualColumns.join(', ') || 'kosong'}
                  </p>
                </div>
                <div className="rounded-lg border border-line bg-surface-subtle/50 p-3">
                  <div className="flex items-center justify-between font-medium text-ink-secondary">
                    <span>Target referensi</span>
                    <span className="font-mono tabular-nums text-ink-muted">
                      {grade.expectedRowCount ?? 0} baris
                    </span>
                  </div>
                  <p className="mt-2 font-mono text-xs text-ink">
                    {grade.expectedColumns.join(', ')}
                  </p>
                </div>
              </div>
            )}

            {/* Specific Cell Mismatches */}
            {!grade.passed && grade.sampleMismatches && grade.sampleMismatches.length > 0 && (
              <div className="overflow-hidden rounded-lg border border-line">
                <div className="border-b border-line bg-surface-subtle px-4 py-2 text-xs font-medium text-ink-secondary">
                  Sampel sel yang berbeda (maksimal 5 pertama)
                </div>
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-line bg-surface-subtle/40 text-xs text-ink-muted">
                      <th className="w-20 px-4 py-2 text-right font-normal">Baris</th>
                      <th className="px-4 py-2 font-normal">Kolom</th>
                      <th className="px-4 py-2 font-normal">Nilai kamu</th>
                      <th className="px-4 py-2 font-normal">Referensi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line font-mono text-xs">
                    {grade.sampleMismatches.map((m, idx) => (
                      <tr key={idx}>
                        <td className="px-4 py-2 text-right tabular-nums text-ink-muted">
                          {m.rowIndex}
                        </td>
                        <td className="px-4 py-2 text-ink">{m.columnName}</td>
                        <td className="px-4 py-2 tabular-nums text-negative">{m.actual}</td>
                        <td className="px-4 py-2 tabular-nums text-positive">{m.expected}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Tabs.Content>

      {/* TAB 3: LOGICAL EXECUTION BREAKDOWN */}
      <Tabs.Content value="flow" className="flex-1 overflow-auto p-4 focus:outline-none">
        {stages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-4 text-center">
            <p className="text-[13px] font-medium text-ink-secondary">
              Alur eksekusi tampil saat menjalankan query{' '}
              <code className="font-mono text-ink">SELECT</code> atau{' '}
              <code className="font-mono text-ink">CREATE VIEW</code>
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              Menampilkan urutan evaluasi mesin SQL: FROM → JOIN → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-ink-muted">
              <span className="font-sans text-ink-secondary">Urutan evaluasi:</span>
              {stages.map((s, idx) => (
                <React.Fragment key={s.stepOrder}>
                  {idx > 0 && <span>→</span>}
                  <span
                    className={cn(
                      idx === stages.length - 1 ? 'text-accent-ink font-medium' : 'text-ink'
                    )}
                  >
                    {s.stepOrder}.{s.clause}
                  </span>
                </React.Fragment>
              ))}
            </div>

            <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
              {stages.map((stage, idx) => {
                const isFinal = idx === stages.length - 1;
                const widthPct =
                  typeof stage.rowCount === 'number' && maxStageRows > 0
                    ? Math.max(6, Math.min(100, Math.round((stage.rowCount / maxStageRows) * 100)))
                    : 100;

                return (
                  <div
                    key={stage.stepOrder}
                    className="grid grid-cols-1 gap-3 px-4 py-3 sm:grid-cols-12 sm:items-center"
                  >
                    <div className="min-w-0 space-y-1 sm:col-span-8">
                      <div className="flex items-center gap-2">
                        <span className="w-5 shrink-0 font-mono text-xs tabular-nums text-ink-muted">
                          {stage.stepOrder}.
                        </span>
                        <span className="shrink-0 font-mono text-xs font-medium text-ink">
                          {stage.clause}
                        </span>
                        <code className="truncate rounded bg-surface-sunken px-2 py-0.5 font-mono text-xs text-ink-secondary">
                          {stage.snippet}
                        </code>
                      </div>
                      <p className="pl-7 text-xs leading-5 text-ink-muted">
                        {stage.explanation}
                      </p>
                    </div>

                    <div className="pl-7 sm:col-span-4 sm:pl-0">
                      <div className="flex items-center justify-between gap-2 font-mono text-xs tabular-nums">
                        <span className="text-ink-muted">
                          {isFinal ? 'hasil akhir' : 'volume'}
                        </span>
                        <span
                          className={cn(
                            'font-medium',
                            isFinal ? 'text-accent-ink' : 'text-ink-secondary'
                          )}
                        >
                          {stage.rowLabel}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded bg-surface-sunken">
                        <div
                          style={{ width: `${widthPct}%` }}
                          className={cn(
                            'h-full rounded',
                            isFinal ? 'bg-accent' : 'bg-ink-muted/45'
                          )}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Tabs.Content>
    </Tabs.Root>
  );
}

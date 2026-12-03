'use client';

import React, { useMemo } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { QueryResultTable } from '@/types/studio';
import { cn, formatCellDisplay } from '@/lib/format';
import { inferNumericColumns } from '@/components/ResultBottomPane';

interface DataPeekModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  relationName: string | null;
  totalRows: number;
  sample: QueryResultTable;
  error?: string;
  onQueryInSandbox?: (sql: string) => void;
  onOpenInDatabase?: (relationName: string) => void;
}

export function DataPeekModal({
  open,
  onOpenChange,
  relationName,
  totalRows,
  sample,
  error,
  onQueryInSandbox,
  onOpenInDatabase,
}: DataPeekModalProps) {
  const numericCols = useMemo(() => inferNumericColumns(sample), [sample]);

  if (!relationName) return null;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 flex max-h-[84vh] w-[94vw] max-w-4xl -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl border border-line-strong bg-surface shadow-2xl focus:outline-none">
          <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
            <div className="space-y-0.5">
              <Dialog.Title className="flex items-baseline gap-3 font-mono text-sm font-medium text-ink">
                <span>{relationName}</span>
                <span className="font-mono text-xs font-normal tabular-nums text-ink-muted">
                  {totalRows} baris aktif
                </span>
              </Dialog.Title>
              <Dialog.Description className="text-xs text-ink-muted">
                Sampel 5 baris teratas dari database lokal saat ini
              </Dialog.Description>
            </div>

            <div className="flex items-center gap-2">
              {onOpenInDatabase && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenInDatabase(relationName);
                    onOpenChange(false);
                  }}
                  className="btn-press h-8 rounded-lg border border-accent/50 bg-accent-soft px-3 text-xs font-medium text-accent-ink hover:border-accent"
                >
                  Buka di Database
                </button>
              )}
              {onQueryInSandbox && (
                <button
                  type="button"
                  onClick={() => {
                    onQueryInSandbox(`SELECT * FROM ${relationName} LIMIT 20;`);
                    onOpenChange(false);
                  }}
                  className="btn-press h-8 rounded-lg border border-line-strong bg-surface-subtle px-3 text-xs font-medium text-ink hover:bg-surface-elevated"
                >
                  Buka di Sandbox
                </button>
              )}
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Tutup"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-sunken hover:text-ink"
                >
                  <X className="h-4 w-4 stroke-[1.5]" />
                </button>
              </Dialog.Close>
            </div>
          </div>

          <div className="flex-1 overflow-auto p-4">
            {error ? (
              <div className="rounded-lg border border-line border-l-2 border-l-negative bg-surface-subtle p-4 text-xs text-ink-secondary">
                Gagal memuat sampel: {error}
              </div>
            ) : sample.columns.length === 0 ? (
              <p className="py-8 text-center text-xs text-ink-muted">
                Tidak ada kolom untuk ditampilkan
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-line bg-surface">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-line bg-surface-subtle">
                      {sample.columns.map((col, idx) => (
                        <th
                          key={col}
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
                    {sample.values.length === 0 ? (
                      <tr>
                        <td
                          colSpan={sample.columns.length + 1}
                          className="px-4 py-8 text-center text-xs text-ink-muted"
                        >
                          Relasi ini sedang kosong (0 baris)
                        </td>
                      </tr>
                    ) : (
                      sample.values.map((row, rIdx) => (
                        <tr
                          key={rIdx}
                          className="transition-colors duration-150 ease-calm hover:bg-surface-subtle/70"
                        >
                          {row.map((cell, cIdx) => {
                            const formatted = formatCellDisplay(cell, sample.columns[cIdx]);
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
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

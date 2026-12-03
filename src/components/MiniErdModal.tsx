'use client';

import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { ErdCanvas } from '@/components/ErdCanvas';

interface MiniErdModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rowCounts: Record<string, number>;
  onPeekTable: (name: string) => void;
}

export function MiniErdModal({
  open,
  onOpenChange,
  rowCounts,
  onPeekTable,
}: MiniErdModalProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 flex h-[90vh] w-[96vw] max-w-[1360px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-line-strong bg-surface shadow-2xl focus:outline-none">
          <ErdCanvas
            rowCounts={rowCounts}
            fitKey={open}
            openTableTitle={(tableName) => `Intip 5 baris ${tableName}`}
            openTableButtonLabel="Intip data"
            onOpenTable={(tableName) => {
              onOpenChange(false);
              onPeekTable(tableName);
            }}
            headerLeft={
              <>
                <Dialog.Title className="text-sm font-medium text-ink">
                  Diagram ERD ·{' '}
                  <code className="font-mono text-xs text-ink-secondary">
                    rental_mobil
                  </code>
                </Dialog.Title>
                <Dialog.Description className="hidden md:inline text-xs text-ink-muted">
                  9 tabel · 9 relasi foreign key · klik tabel atau garis relasi untuk menyorot jalur JOIN
                </Dialog.Description>
              </>
            }
            headerRightExtra={
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Tutup"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-sunken hover:text-ink"
                >
                  <X className="h-4 w-4 stroke-[1.5]" />
                </button>
              </Dialog.Close>
            }
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

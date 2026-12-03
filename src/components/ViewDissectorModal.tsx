'use client';

import React, { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { BUILTIN_VIEWS_METADATA } from '@/data/schemaMetadata';
import type { ActiveViewInfo } from '@/engine/sqlClient';
import { cn } from '@/lib/format';

interface ViewDissectorModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialViewName?: string;
  activeViews: ActiveViewInfo[];
  onLoadQueryToSandbox: (sql: string, promptNote: string) => void;
  onPeekView: (viewName: string) => void;
}

export function ViewDissectorModal({
  open,
  onOpenChange,
  initialViewName,
  activeViews,
  onLoadQueryToSandbox,
  onPeekView,
}: ViewDissectorModalProps) {
  const [selectedName, setSelectedName] = useState<string>(
    initialViewName || BUILTIN_VIEWS_METADATA[0].name
  );

  useEffect(() => {
    if (initialViewName) {
      setSelectedName(initialViewName);
    }
  }, [initialViewName]);

  const currentMeta =
    BUILTIN_VIEWS_METADATA.find((v) => v.name === selectedName) ??
    BUILTIN_VIEWS_METADATA[0];

  const liveView = activeViews.find((v) => v.name === currentMeta.name);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 flex max-h-[88vh] w-[96vw] max-w-5xl -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl border border-line-strong bg-surface shadow-2xl focus:outline-none">
          {/* Header */}
          <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
            <div className="space-y-0.5">
              <Dialog.Title className="text-sm font-medium text-ink">
                Bedah 6 view bawaan ·{' '}
                <code className="font-mono text-xs text-ink-secondary">rental_mobil</code>
              </Dialog.Title>
              <Dialog.Description className="text-xs text-ink-muted">
                Pelajari susunan kueri <code className="font-mono text-ink-secondary">CREATE VIEW</code> bawaan dan jalankan contoh penyaringan di Sandbox
              </Dialog.Description>
            </div>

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

          {/* Body */}
          <div className="grid flex-1 grid-cols-1 overflow-hidden md:grid-cols-12">
            {/* Left selector */}
            <div className="space-y-1 overflow-y-auto border-b border-line bg-surface-sunken p-3 md:col-span-4 md:border-b-0 md:border-r">
              {BUILTIN_VIEWS_METADATA.map((vm, idx) => {
                const isSelected = vm.name === currentMeta.name;
                return (
                  <button
                    key={vm.name}
                    type="button"
                    onClick={() => setSelectedName(vm.name)}
                    className={cn(
                      'w-full rounded-lg border-l-2 px-3 py-2.5 text-left transition-colors duration-150 ease-calm',
                      isSelected
                        ? 'border-accent bg-surface-elevated text-ink'
                        : 'border-transparent text-ink-secondary hover:bg-surface/70 hover:text-ink'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-xs font-medium text-ink">
                        {vm.name}
                      </span>
                      <span className="shrink-0 font-mono text-xs tabular-nums text-ink-muted">
                        0{idx + 1}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-ink-muted">
                      {vm.title}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Right detail */}
            <div className="flex flex-col space-y-4 overflow-y-auto p-5 md:col-span-8">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <h3 className="font-mono text-base font-medium text-ink">
                    {currentMeta.name}
                  </h3>
                  <p className="max-w-[65ch] text-xs leading-5 text-ink-secondary">
                    {currentMeta.purpose}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onOpenChange(false);
                    onPeekView(currentMeta.name);
                  }}
                  className="btn-press h-8 rounded-lg border border-line-strong bg-surface-subtle px-3 text-xs font-medium text-ink hover:bg-surface-elevated"
                >
                  Intip hasil view
                </button>
              </div>

              {/* Metadata cards */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-line bg-surface-subtle/50 p-3">
                  <div className="text-xs font-medium text-ink-secondary">
                    Tabel penyusun ({currentMeta.tablesUsed.length})
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {currentMeta.tablesUsed.map((tb) => (
                      <span
                        key={tb}
                        className="rounded border border-line bg-surface px-2 py-0.5 font-mono text-xs text-ink"
                      >
                        {tb}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-line bg-surface-subtle/50 p-3">
                  <div className="text-xs font-medium text-ink-secondary">
                    Teknik SQL yang digunakan
                  </div>
                  <ul className="mt-2 space-y-1 text-xs text-ink-secondary">
                    {currentMeta.keyTechniques.map((tech) => (
                      <li key={tech} className="flex items-start gap-2">
                        <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-ink-muted" />
                        <span>{tech}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Source SQL */}
              <div className="overflow-hidden rounded-lg border border-line">
                <div className="flex items-center justify-between border-b border-line bg-surface-subtle px-3 py-2">
                  <span className="font-mono text-xs text-ink-secondary">
                    SHOW CREATE VIEW {currentMeta.name}
                  </span>
                  {liveView && (
                    <span className="font-mono text-xs tabular-nums text-ink-muted">
                      {liveView.columns.length} kolom
                    </span>
                  )}
                </div>
                <pre className="max-h-60 overflow-auto bg-surface-sunken p-4 font-mono text-xs leading-5 text-ink">
                  {liveView?.sql || '-- View tidak ditemukan (gunakan Reset DB untuk memulihkan)'}
                </pre>
              </div>

              {/* Interactive Filter Drill */}
              <div className="rounded-lg border border-line bg-surface-subtle p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-ink">
                    Latihan penyaringan di atas view ini
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onLoadQueryToSandbox(
                        `-- Latihan bedah view: ${currentMeta.name}\n-- Tugas: ${currentMeta.sampleFilterPrompt}\n${currentMeta.sampleFilterQuery}`,
                        currentMeta.sampleFilterPrompt
                      );
                      onOpenChange(false);
                    }}
                    className="btn-press h-8 rounded-lg bg-ink px-3.5 text-xs font-medium text-surface shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:opacity-90"
                  >
                    Buka &amp; jalankan di Sandbox
                  </button>
                </div>
                <p className="text-xs leading-5 text-ink-secondary">
                  {currentMeta.sampleFilterPrompt}
                </p>
                <pre className="overflow-x-auto rounded border border-line bg-surface p-3 font-mono text-xs leading-5 text-ink">
                  {currentMeta.sampleFilterQuery}
                </pre>
              </div>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

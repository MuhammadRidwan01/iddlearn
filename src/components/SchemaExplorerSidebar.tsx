'use client';

import React, { useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Eye,
  Plus,
} from 'lucide-react';
import {
  CLUSTER_INFO,
  TABLES_METADATA,
  type ClusterId,
  type TableMeta,
} from '@/data/schemaMetadata';
import type { ActiveViewInfo } from '@/engine/sqlClient';
import type { Scenario, StudioMode, TrackId, TrackMeta } from '@/types/studio';
import { cn } from '@/lib/format';

interface SchemaExplorerSidebarProps {
  activeTab: 'scenarios' | 'schema';
  onTabChange: (tab: 'scenarios' | 'schema') => void;
  tracks: TrackMeta[];
  scenarios: Scenario[];
  completedIds: Set<string>;
  selectedScenarioId: string;
  onSelectScenario: (scenario: Scenario) => void;
  mode: StudioMode;
  activeViews: ActiveViewInfo[];
  rowCounts: Record<string, number>;
  onInsertSnippet: (snippet: string) => void;
  onPeekRelation: (name: string) => void;
  onOpenViewDissector: (viewName?: string) => void;
}

const CLUSTERS_ORDER: ClusterId[] = ['master', 'transaksi', 'operasional'];

export function SchemaExplorerSidebar({
  activeTab,
  onTabChange,
  tracks,
  scenarios,
  completedIds,
  selectedScenarioId,
  onSelectScenario,
  mode,
  activeViews,
  rowCounts,
  onInsertSnippet,
  onPeekRelation,
  onOpenViewDissector,
}: SchemaExplorerSidebarProps) {
  const [expandedTracks, setExpandedTracks] = useState<Record<TrackId, boolean>>({
    'track-1': true,
    'track-2': true,
    'track-3': true,
    'track-4': true,
    'track-5': true,
  });

  const [expandedTables, setExpandedTables] = useState<Record<string, boolean>>({
    rental: true,
    mobil: true,
  });

  const [expandedEnums, setExpandedEnums] = useState<Record<string, boolean>>({});

  const toggleTrack = (id: TrackId) => {
    setExpandedTracks((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleTable = (name: string) => {
    setExpandedTables((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  const toggleEnum = (key: string) => {
    setExpandedEnums((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <Tabs.Root
      value={activeTab}
      onValueChange={(v) => onTabChange(v as 'scenarios' | 'schema')}
      className="flex h-full flex-col bg-surface-sunken select-none"
    >
      <Tabs.List
        aria-label="Navigasi panel kiri"
        className="grid h-10 shrink-0 grid-cols-2 border-b border-line px-3"
      >
        <Tabs.Trigger
          value="scenarios"
          className={cn(
            'flex items-center justify-center gap-2 border-b-2 text-[13px] font-medium transition-colors duration-150 ease-calm',
            activeTab === 'scenarios'
              ? 'border-accent text-ink'
              : 'border-transparent text-ink-muted hover:text-ink'
          )}
        >
          <span>Skenario</span>
          <span className="font-mono text-xs tabular-nums text-ink-muted">
            {completedIds.size}/{scenarios.length}
          </span>
        </Tabs.Trigger>
        <Tabs.Trigger
          value="schema"
          className={cn(
            'flex items-center justify-center gap-2 border-b-2 text-[13px] font-medium transition-colors duration-150 ease-calm',
            activeTab === 'schema'
              ? 'border-accent text-ink'
              : 'border-transparent text-ink-muted hover:text-ink'
          )}
        >
          <span>Skema</span>
          <span className="font-mono text-xs tabular-nums text-ink-muted">
            {TABLES_METADATA.length}+{activeViews.length}
          </span>
        </Tabs.Trigger>
      </Tabs.List>

      {/* TAB 1: SCENARIOS */}
      <Tabs.Content
        value="scenarios"
        className="flex-1 overflow-y-auto px-3 py-4 focus:outline-none"
      >
        {mode === 'exam' && (
          <div className="mb-4 rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink-secondary">
            Simulasi ujian sedang berjalan. Pilih nomor soal pada bar ujian utama
          </div>
        )}

        <div>
          {tracks.map((track, trackIdx) => {
            const trackItems = scenarios.filter((s) => s.trackId === track.id);
            const doneCount = trackItems.filter((s) => completedIds.has(s.id)).length;
            const isOpen = expandedTracks[track.id];
            const allDone = doneCount === trackItems.length;

            return (
              <section
                key={track.id}
                className={cn(trackIdx > 0 && 'mt-6')}
              >
                <button
                  type="button"
                  onClick={() => toggleTrack(track.id)}
                  className="mb-2 flex h-8 w-full items-center justify-between gap-2 rounded-lg px-2 text-left transition-colors duration-150 ease-calm hover:bg-surface/60"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {isOpen ? (
                      <ChevronDown className="h-4 w-4 shrink-0 stroke-[1.5] text-ink-muted" />
                    ) : (
                      <ChevronRight className="h-4 w-4 shrink-0 stroke-[1.5] text-ink-muted" />
                    )}
                    <span className="truncate text-[13px] font-medium text-ink">
                      {track.shortLabel}
                    </span>
                  </div>
                  <span
                    className={cn(
                      'shrink-0 font-mono text-xs tabular-nums',
                      allDone ? 'text-positive font-medium' : 'text-ink-muted'
                    )}
                  >
                    {doneCount}/{trackItems.length}
                  </span>
                </button>

                {isOpen && (
                  <div className="space-y-0.5">
                    {trackItems.map((sc) => {
                      const isDone = completedIds.has(sc.id);
                      const isSelected = sc.id === selectedScenarioId && mode === 'drill';
                      return (
                        <button
                          key={sc.id}
                          type="button"
                          disabled={mode === 'exam'}
                          onClick={() => onSelectScenario(sc)}
                          className={cn(
                            'group flex w-full items-start gap-2 rounded-lg border-l-2 px-2 py-2 text-left transition-colors duration-150 ease-calm disabled:opacity-50',
                            isSelected
                              ? 'border-accent bg-surface-elevated text-ink'
                              : 'border-transparent text-ink-secondary hover:bg-surface/60 hover:text-ink'
                          )}
                        >
                          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
                            {isDone ? (
                              <Check className="h-4 w-4 stroke-[1.5] text-positive" />
                            ) : (
                              <span
                                className={cn(
                                  'h-1.5 w-1.5 rounded-full',
                                  isSelected ? 'bg-accent' : 'bg-line-strong'
                                )}
                              />
                            )}
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-xs tabular-nums text-ink-muted">
                                {sc.id}
                              </span>
                              <span className="text-xs text-ink-muted">
                                {sc.difficulty}
                              </span>
                            </div>
                            <p
                              className={cn(
                                'mt-0.5 text-[13px] leading-5',
                                isSelected
                                  ? 'font-medium text-ink'
                                  : 'font-normal text-ink-secondary group-hover:text-ink'
                              )}
                            >
                              {sc.title}
                            </p>
                          </div>
                        </button>
                      );
                    })}

                    {track.id === 'track-5' && (
                      <div className="pt-2">
                        <button
                          type="button"
                          disabled={mode === 'exam'}
                          onClick={() => onOpenViewDissector()}
                          className="btn-press flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-line bg-surface px-3 text-left text-xs font-medium text-ink hover:bg-surface-elevated disabled:opacity-50"
                        >
                          <span className="flex items-center gap-2">
                            <Code2 className="h-4 w-4 shrink-0 stroke-[1.5] text-ink-muted" />
                            <span>Bedah 6 view bawaan</span>
                          </span>
                          <ChevronRight className="h-4 w-4 shrink-0 stroke-[1.5] text-ink-muted" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </Tabs.Content>

      {/* TAB 2: INTERACTIVE SCHEMA & LIVE VIEWS */}
      <Tabs.Content
        value="schema"
        className="flex-1 overflow-y-auto px-3 py-4 focus:outline-none"
      >
        <p className="px-1 pb-3 text-xs text-ink-muted">
          Klik nama tabel atau kolom untuk menyisipkan ke editor
        </p>

        <div>
          {CLUSTERS_ORDER.map((clusterId, clusterIdx) => {
            const info = CLUSTER_INFO[clusterId];
            const clusterTables = TABLES_METADATA.filter((t) => t.cluster === clusterId);
            return (
              <section
                key={clusterId}
                className={cn(clusterIdx > 0 && 'mt-6')}
              >
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="text-xs font-medium text-ink-secondary">
                    {info.label}
                  </span>
                  <span className="font-mono text-xs tabular-nums text-ink-muted">
                    {info.badge}
                  </span>
                </div>

                <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
                  {clusterTables.map((table) => (
                    <TableSchemaItem
                      key={table.name}
                      table={table}
                      rowCount={rowCounts[table.name]}
                      isOpen={!!expandedTables[table.name]}
                      expandedEnums={expandedEnums}
                      onToggle={() => toggleTable(table.name)}
                      onToggleEnum={toggleEnum}
                      onInsert={onInsertSnippet}
                      onPeek={() => onPeekRelation(table.name)}
                    />
                  ))}
                </div>
              </section>
            );
          })}

          {/* LIVE VIEWS SECTION */}
          <section className="mt-6">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-xs font-medium text-ink-secondary">
                View aktif
              </span>
              <span className="font-mono text-xs tabular-nums text-ink-muted">
                {activeViews.length} view
              </span>
            </div>

            <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
              {activeViews.map((v) => {
                const isOpen = !!expandedTables[v.name];
                return (
                  <div key={v.name}>
                    <div className="flex h-9 items-center justify-between gap-2 px-2 hover:bg-surface-subtle/70">
                      <button
                        type="button"
                        onClick={() => toggleTable(v.name)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        {isOpen ? (
                          <ChevronDown className="h-4 w-4 shrink-0 stroke-[1.5] text-ink-muted" />
                        ) : (
                          <ChevronRight className="h-4 w-4 shrink-0 stroke-[1.5] text-ink-muted" />
                        )}
                        <span className="truncate font-mono text-xs font-medium text-ink">
                          {v.name}
                        </span>
                        {!v.isBuiltin && (
                          <span className="shrink-0 font-mono text-xs text-accent-ink">
                            baru
                          </span>
                        )}
                      </button>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          title={`Sisipkan ${v.name} ke editor`}
                          onClick={() => onInsertSnippet(v.name)}
                          className="rounded p-1 text-ink-muted transition-colors duration-150 ease-calm hover:bg-surface-sunken hover:text-ink"
                        >
                          <Plus className="h-4 w-4 stroke-[1.5]" />
                        </button>
                        {v.isBuiltin && mode !== 'exam' && (
                          <button
                            type="button"
                            title={`Bedah definisi ${v.name}`}
                            onClick={() => onOpenViewDissector(v.name)}
                            className="rounded p-1 text-ink-muted transition-colors duration-150 ease-calm hover:bg-surface-sunken hover:text-ink"
                          >
                            <Code2 className="h-4 w-4 stroke-[1.5]" />
                          </button>
                        )}
                        <button
                          type="button"
                          title={`Intip 5 baris ${v.name}`}
                          onClick={() => onPeekRelation(v.name)}
                          className="rounded p-1 text-ink-muted transition-colors duration-150 ease-calm hover:bg-surface-sunken hover:text-ink"
                        >
                          <Eye className="h-4 w-4 stroke-[1.5]" />
                        </button>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="border-t border-line bg-surface-subtle/40 px-3 py-2 space-y-1">
                        {v.columns.map((col) => (
                          <button
                            key={col}
                            type="button"
                            onClick={() => onInsertSnippet(col)}
                            className="flex h-7 w-full items-center justify-between rounded px-2 pl-6 text-left font-mono text-xs text-ink-secondary transition-colors duration-150 ease-calm hover:bg-surface-sunken hover:text-ink"
                          >
                            <span className="truncate">{col}</span>
                            <span className="text-xs text-ink-muted">sisip</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </Tabs.Content>
    </Tabs.Root>
  );
}

function TableSchemaItem({
  table,
  rowCount,
  isOpen,
  expandedEnums,
  onToggle,
  onToggleEnum,
  onInsert,
  onPeek,
}: {
  table: TableMeta;
  rowCount?: number;
  isOpen: boolean;
  expandedEnums: Record<string, boolean>;
  onToggle: () => void;
  onToggleEnum: (key: string) => void;
  onInsert: (text: string) => void;
  onPeek: () => void;
}) {
  return (
    <div>
      <div className="flex h-9 items-center justify-between gap-2 px-2 hover:bg-surface-subtle/70">
        <button
          type="button"
          onClick={onToggle}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          {isOpen ? (
            <ChevronDown className="h-4 w-4 shrink-0 stroke-[1.5] text-ink-muted" />
          ) : (
            <ChevronRight className="h-4 w-4 shrink-0 stroke-[1.5] text-ink-muted" />
          )}
          <span className="truncate font-mono text-xs font-medium text-ink">
            {table.name}
          </span>
        </button>

        <div className="flex shrink-0 items-center gap-1">
          {rowCount !== undefined && (
            <span className="mr-1 font-mono text-xs tabular-nums text-ink-muted">
              {rowCount}
            </span>
          )}
          <button
            type="button"
            title={`Sisipkan nama tabel ${table.name}`}
            onClick={() => onInsert(table.name)}
            className="rounded p-1 text-ink-muted transition-colors duration-150 ease-calm hover:bg-surface-sunken hover:text-ink"
          >
            <Plus className="h-4 w-4 stroke-[1.5]" />
          </button>
          <button
            type="button"
            title={`Intip 5 baris sampel ${table.name}`}
            onClick={onPeek}
            className="rounded p-1 text-ink-muted transition-colors duration-150 ease-calm hover:bg-surface-sunken hover:text-ink"
          >
            <Eye className="h-4 w-4 stroke-[1.5]" />
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="border-t border-line bg-surface-subtle/40 px-2 py-2 space-y-0.5">
          <p className="px-2 pb-2 pl-6 text-xs leading-4 text-ink-muted">
            {table.summary}
          </p>

          {table.columns.map((col) => {
            const enumKey = `${table.name}.${col.name}`;
            const enumOpen = !!expandedEnums[enumKey];
            const highlightNullSopir = table.name === 'rental' && col.name === 'id_sopir';
            const cleanType = col.mysqlType
              .replace(' AUTO_INCREMENT', '')
              .toLowerCase();

            const roleParts: string[] = [];
            if (col.isPk) roleParts.push('pk');
            if (col.isUnique) roleParts.push('uq');
            if (col.isNullable) roleParts.push('null');

            return (
              <div
                key={col.name}
                className={cn(
                  'rounded px-2 py-1 pl-6 transition-colors duration-150 ease-calm',
                  highlightNullSopir
                    ? 'border-l-2 border-accent bg-surface/80 pl-5'
                    : 'hover:bg-surface-sunken/80'
                )}
              >
                <div className="flex min-h-6 items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onInsert(col.name)}
                    className="min-w-0 truncate text-left font-mono text-xs font-normal text-ink hover:text-accent-ink"
                    title={`Sisipkan ${col.name}`}
                  >
                    {col.name}
                  </button>

                  <div className="flex shrink-0 items-center gap-1 font-mono text-xs text-ink-muted">
                    {roleParts.length > 0 && (
                      <span className="text-ink-secondary">
                        {roleParts.join('·')}
                      </span>
                    )}
                    {roleParts.length > 0 && !col.enumValues && <span>·</span>}
                    {col.enumValues ? (
                      <button
                        type="button"
                        onClick={() => onToggleEnum(enumKey)}
                        className="rounded bg-surface-sunken px-1.5 py-0.5 font-mono text-xs text-ink-secondary transition-colors duration-150 ease-calm hover:text-ink"
                        title="Lihat daftar nilai ENUM"
                      >
                        enum({col.enumValues.length})
                      </button>
                    ) : (
                      <span>{cleanType}</span>
                    )}
                  </div>
                </div>

                {col.fk && (
                  <div className="mt-0.5 flex items-center justify-between gap-2 font-mono text-xs text-ink-muted">
                    <span className="truncate">
                      fk → {col.fk.targetTable}.{col.fk.targetColumn}
                    </span>
                    <span className="shrink-0 lowercase">
                      {col.fk.onDelete}
                    </span>
                  </div>
                )}

                {col.note && (
                  <p className="mt-1 text-xs leading-4 text-ink-secondary">
                    {col.note}
                  </p>
                )}

                {col.enumValues && enumOpen && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {col.enumValues.map((ev) => (
                      <button
                        key={ev}
                        type="button"
                        onClick={() => onInsert(`'${ev}'`)}
                        title={`Sisipkan '${ev}' ke editor`}
                        className="rounded border border-line bg-surface px-2 py-0.5 font-mono text-xs text-ink transition-colors duration-150 ease-calm hover:border-line-strong"
                      >
                        &apos;{ev}&apos;
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

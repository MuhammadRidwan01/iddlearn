'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import * as Tabs from '@radix-ui/react-tabs';
import type { Database } from 'sql.js';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  Code2,
  Copy,
  Database as DatabaseIcon,
  Download,
  Eye,
  KeyRound,
  Link2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import {
  BUILTIN_VIEWS_METADATA,
  CLUSTER_INFO,
  TABLES_METADATA,
  type ColumnMeta,
  type TableMeta,
} from '@/data/schemaMetadata';
import {
  browseRelationRows,
  deleteTableRowByPk,
  insertTableRow,
  listDatabaseRelations,
  type BrowseRelationResult,
  type DatabaseRelationSummary,
  type PragmaColumnInfo,
} from '@/engine/sqlClient';
import { ErdCanvas, ERD_EDGES } from '@/components/ErdCanvas';
import { inferNumericColumns } from '@/components/ResultBottomPane';
import { cn, formatCellDisplay } from '@/lib/format';

export type DbSectionTab = 'overview' | 'browse' | 'erd';
type RelationSubTab = 'data' | 'structure' | 'sql';

interface FkFilterState {
  column: string;
  value: string | number;
  fromTable: string;
}

export interface DbNavigationRequest {
  section: DbSectionTab;
  relation?: string | null;
  nonce: number;
}

interface DatabaseWorkbenchViewProps {
  db: Database | null;
  engineReady: boolean;
  dbVersion: number;
  rowCounts: Record<string, number>;
  navRequest?: DbNavigationRequest | null;
  onDatabaseMutated: () => Promise<void>;
  onResetDb: () => Promise<void>;
  onOpenInSandbox: (sql: string) => void;
}

const PAGE_SIZE_OPTIONS = [15, 25, 50, 0] as const; // 0 = Semua

function csvEscape(val: string | number | Uint8Array | null): string {
  if (val === null || val === undefined) return '';
  const text = val instanceof Uint8Array ? `[BLOB ${val.byteLength}B]` : String(val);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function sqlLiteralForSnippet(val: string | number | Uint8Array | null): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return String(val);
  if (val instanceof Uint8Array) return `'/* BLOB */'`;
  return `'${val.replace(/'/g, "''")}'`;
}

export function DatabaseWorkbenchView({
  db,
  engineReady,
  dbVersion,
  rowCounts,
  navRequest,
  onDatabaseMutated,
  onResetDb,
  onOpenInSandbox,
}: DatabaseWorkbenchViewProps) {
  const [section, setSection] = useState<DbSectionTab>('overview');
  const [selectedRelation, setSelectedRelation] = useState<string>('rental');
  const [relationSubTab, setRelationSubTab] = useState<RelationSubTab>('data');
  const [sidebarSearch, setSidebarSearch] = useState('');

  // Browse table state
  const [searchQuery, setSearchQuery] = useState('');
  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'ASC' | 'DESC'>('ASC');
  const [pageSize, setPageSize] = useState<number>(25);
  const [pageIndex, setPageIndex] = useState<number>(0);
  const [fkFilter, setFkFilter] = useState<FkFilterState | null>(null);
  const [localRefreshTick, setLocalRefreshTick] = useState(0);

  // Row inspect, delete, insert & feedback state
  const [selectedRowIdx, setSelectedRowIdx] = useState<number | null>(null);
  const [pendingDeleteRowIdx, setPendingDeleteRowIdx] = useState<number | null>(null);
  const [dmlBanner, setDmlBanner] = useState<{
    ok: boolean;
    message: string;
    sql: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Insert modal state
  const [insertOpen, setInsertOpen] = useState(false);
  const [insertValues, setInsertValues] = useState<Record<string, string>>({});
  const [insertNullFlags, setInsertNullFlags] = useState<Record<string, boolean>>({});
  const [insertError, setInsertError] = useState<string | null>(null);

  useEffect(() => {
    if (!navRequest) return;
    setSection(navRequest.section);
    if (navRequest.relation) {
      setSelectedRelation(navRequest.relation);
      setRelationSubTab('data');
      setFkFilter(null);
      setSearchQuery('');
      setSortColumn(null);
      setPageIndex(0);
      setSelectedRowIdx(null);
      setPendingDeleteRowIdx(null);
    }
  }, [navRequest]);

  const tableMetaMap = useMemo(() => {
    const map: Record<string, TableMeta> = {};
    for (const t of TABLES_METADATA) {
      map[t.name] = t;
    }
    return map;
  }, []);

  const builtinViewMap = useMemo(() => {
    const map: Record<string, (typeof BUILTIN_VIEWS_METADATA)[number]> = {};
    for (const v of BUILTIN_VIEWS_METADATA) {
      map[v.name] = v;
    }
    return map;
  }, []);

  // List all tables & views live from SQLite
  const relations: DatabaseRelationSummary[] = useMemo(() => {
    if (!db || !engineReady) return [];
    void dbVersion;
    void localRefreshTick;
    return listDatabaseRelations(db);
  }, [db, engineReady, dbVersion, localRefreshTick]);

  const baseTables = useMemo(
    () => relations.filter((r) => r.type === 'table'),
    [relations]
  );
  const viewRelations = useMemo(
    () => relations.filter((r) => r.type === 'view'),
    [relations]
  );

  // Ensure selectedRelation exists in database
  useEffect(() => {
    if (relations.length === 0) return;
    if (!relations.some((r) => r.name === selectedRelation)) {
      setSelectedRelation(relations[0].name);
    }
  }, [relations, selectedRelation]);

  const totalBaseRows = useMemo(
    () => baseTables.reduce((sum, t) => sum + t.rowCount, 0),
    [baseTables]
  );

  const browseResult: BrowseRelationResult | null = useMemo(() => {
    if (!db || !engineReady || !selectedRelation) return null;
    void dbVersion;
    void localRefreshTick;
    return browseRelationRows(db, selectedRelation, {
      sortColumn,
      sortDirection,
      filterColumn: fkFilter?.column ?? null,
      filterExactValue: fkFilter?.value ?? null,
      search: searchQuery,
      limit: pageSize,
      offset: pageSize > 0 ? pageIndex * pageSize : 0,
    });
  }, [
    db,
    engineReady,
    selectedRelation,
    dbVersion,
    localRefreshTick,
    sortColumn,
    sortDirection,
    fkFilter,
    searchQuery,
    pageSize,
    pageIndex,
  ]);

  const activeMeta: TableMeta | null = tableMetaMap[selectedRelation] ?? null;
  const activeViewMeta = builtinViewMap[selectedRelation] ?? null;

  const columnMetaByName = useMemo(() => {
    const map: Record<string, ColumnMeta> = {};
    if (activeMeta) {
      for (const col of activeMeta.columns) {
        map[col.name] = col;
      }
    }
    return map;
  }, [activeMeta]);

  const primaryKeyCol = useMemo(() => {
    if (!browseResult || browseResult.relationType !== 'table') return null;
    const pkCols = browseResult.pragmaColumns.filter((c) => c.isPk);
    return pkCols.length === 1 ? pkCols[0].name : null;
  }, [browseResult]);

  const numericCols = useMemo(
    () => (browseResult ? inferNumericColumns(browseResult.table) : []),
    [browseResult]
  );

  const outgoingFks = useMemo(
    () => ERD_EDGES.filter((e) => e.fromTable === selectedRelation),
    [selectedRelation]
  );

  const incomingFks = useMemo(
    () => ERD_EDGES.filter((e) => e.toTable === selectedRelation),
    [selectedRelation]
  );

  const copyText = useCallback(async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  }, []);

  const openRelationInBrowser = useCallback(
    (
      name: string,
      opts?: { subTab?: RelationSubTab; fk?: FkFilterState | null }
    ) => {
      setSelectedRelation(name);
      setSection('browse');
      setRelationSubTab(opts?.subTab ?? 'data');
      setFkFilter(opts?.fk ?? null);
      setSearchQuery('');
      setSortColumn(null);
      setSortDirection('ASC');
      setPageIndex(0);
      setSelectedRowIdx(null);
      setPendingDeleteRowIdx(null);
      setDmlBanner(null);
    },
    []
  );

  const handleColumnSort = (colName: string) => {
    setPageIndex(0);
    setSelectedRowIdx(null);
    setPendingDeleteRowIdx(null);
    if (sortColumn !== colName) {
      setSortColumn(colName);
      setSortDirection('ASC');
    } else if (sortDirection === 'ASC') {
      setSortDirection('DESC');
    } else {
      setSortColumn(null);
      setSortDirection('ASC');
    }
  };

  const handleExportCsv = () => {
    if (!db || !selectedRelation) return;
    const full = browseRelationRows(db, selectedRelation, {
      sortColumn,
      sortDirection,
      filterColumn: fkFilter?.column ?? null,
      filterExactValue: fkFilter?.value ?? null,
      search: searchQuery,
      limit: 0,
    });
    if (full.error || full.table.columns.length === 0) return;

    const lines = [
      full.table.columns.map(csvEscape).join(','),
      ...full.table.values.map((row) => row.map(csvEscape).join(',')),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedRelation}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openInsertModal = () => {
    if (!browseResult || browseResult.relationType !== 'table') return;
    const initVals: Record<string, string> = {};
    const initNulls: Record<string, boolean> = {};
    for (const col of browseResult.pragmaColumns) {
      const meta = columnMetaByName[col.name];
      const cleanedDefault = col.defaultValue
        ? col.defaultValue.replace(/^'(.*)'$/, '$1')
        : '';
      if (col.isPk) {
        initVals[col.name] = '';
        initNulls[col.name] = false;
      } else if (meta?.enumValues && meta.enumValues.length > 0) {
        initVals[col.name] = cleanedDefault || meta.enumValues[0];
        initNulls[col.name] = false;
      } else {
        initVals[col.name] = cleanedDefault;
        initNulls[col.name] = !col.notNull && !cleanedDefault;
      }
    }
    setInsertValues(initVals);
    setInsertNullFlags(initNulls);
    setInsertError(null);
    setInsertOpen(true);
  };

  const buildInsertPayload = useCallback((): Record<string, string | number | null> => {
    if (!browseResult) return {};
    const payload: Record<string, string | number | null> = {};
    for (const col of browseResult.pragmaColumns) {
      const raw = insertValues[col.name] ?? '';
      const isNullChecked = insertNullFlags[col.name] ?? false;

      // Skip empty auto-increment PK so SQLite generates the next ID
      if (col.isPk && raw.trim() === '') {
        continue;
      }
      if (!col.notNull && isNullChecked) {
        payload[col.name] = null;
        continue;
      }
      const upperType = col.type.toUpperCase();
      if (
        (upperType.includes('INT') ||
          upperType.includes('NUM') ||
          upperType.includes('DEC') ||
          upperType.includes('REAL')) &&
        raw.trim() !== '' &&
        !Number.isNaN(Number(raw))
      ) {
        payload[col.name] = Number(raw);
      } else {
        payload[col.name] = raw;
      }
    }
    return payload;
  }, [browseResult, insertValues, insertNullFlags]);

  const handleConfirmInsert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !browseResult) return;
    const payload = buildInsertPayload();
    const res = insertTableRow(db, browseResult.relationName, payload);
    if (!res.ok) {
      setInsertError(res.error ?? 'Gagal menambahkan baris.');
      return;
    }
    setInsertOpen(false);
    setInsertError(null);
    setDmlBanner({
      ok: true,
      message: `1 baris berhasil ditambahkan ke ${browseResult.relationName}`,
      sql: res.executedSql,
    });
    await onDatabaseMutated();
    setLocalRefreshTick((t) => t + 1);
  };

  const handleConfirmDeleteRow = async (rowIdx: number) => {
    if (!db || !browseResult || !primaryKeyCol) return;
    const pkColIndex = browseResult.table.columns.indexOf(primaryKeyCol);
    if (pkColIndex < 0) return;
    const row = browseResult.table.values[rowIdx];
    if (!row) return;
    const pkVal = row[pkColIndex];
    if (pkVal === null || pkVal === undefined || pkVal instanceof Uint8Array) return;

    const res = deleteTableRowByPk(db, browseResult.relationName, primaryKeyCol, pkVal);
    setPendingDeleteRowIdx(null);
    if (!res.ok) {
      setDmlBanner({
        ok: false,
        message: res.error ?? 'Penghapusan ditolak oleh constraint database.',
        sql: res.executedSql,
      });
      return;
    }
    setSelectedRowIdx(null);
    setDmlBanner({
      ok: true,
      message: `${res.affectedRows} baris dihapus dari ${browseResult.relationName}`,
      sql: res.executedSql,
    });
    await onDatabaseMutated();
    setLocalRefreshTick((t) => t + 1);
  };

  const normalizedSidebarFilter = sidebarSearch.trim().toLowerCase();
  const filteredBaseTables = useMemo(
    () =>
      normalizedSidebarFilter
        ? baseTables.filter((t) =>
            t.name.toLowerCase().includes(normalizedSidebarFilter)
          )
        : baseTables,
    [baseTables, normalizedSidebarFilter]
  );
  const filteredViews = useMemo(
    () =>
      normalizedSidebarFilter
        ? viewRelations.filter((v) =>
            v.name.toLowerCase().includes(normalizedSidebarFilter)
          )
        : viewRelations,
    [viewRelations, normalizedSidebarFilter]
  );

  const totalPages =
    browseResult && pageSize > 0
      ? Math.max(1, Math.ceil(browseResult.filteredRows / pageSize))
      : 1;
  const clampedPage = Math.min(pageIndex, totalPages - 1);
  const pageStartNum =
    browseResult && browseResult.filteredRows > 0
      ? pageSize > 0
        ? clampedPage * pageSize + 1
        : 1
      : 0;
  const pageEndNum =
    browseResult && browseResult.filteredRows > 0
      ? pageSize > 0
        ? Math.min(browseResult.filteredRows, (clampedPage + 1) * pageSize)
        : browseResult.filteredRows
      : 0;

  const inspectedRow =
    browseResult && selectedRowIdx !== null
      ? browseResult.table.values[selectedRowIdx] ?? null
      : null;

  return (
    <Tabs.Root
      value={section}
      onValueChange={(v) => setSection(v as DbSectionTab)}
      className="flex h-full w-full flex-col overflow-hidden bg-surface"
    >
      {/* =====================================================================
          DBMS TOP SUB-NAVBAR (Ringkasan DB | Jelajah Tabel | Diagram ERD)
      ===================================================================== */}
      <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface-subtle px-5">
        <div className="flex h-full min-w-0 items-center gap-5">
          <div className="hidden md:flex items-center gap-2 pr-2 border-r border-line">
            <DatabaseIcon className="h-3.5 w-3.5 stroke-[1.75] text-accent-ink" />
            <span className="font-mono text-xs font-medium text-ink">
              rental_mobil
            </span>
            <span className="rounded bg-surface-sunken px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
              FK ON
            </span>
          </div>

          <Tabs.List
            aria-label="Navigasi DBMS rental_mobil"
            className="flex h-full items-center gap-5"
          >
            <Tabs.Trigger
              value="overview"
              className={cn(
                'inline-flex h-full items-center gap-2 border-b-2 text-[13px] font-medium transition-colors duration-150 ease-calm',
                section === 'overview'
                  ? 'border-accent text-ink'
                  : 'border-transparent text-ink-muted hover:text-ink'
              )}
            >
              <span>Ringkasan DB</span>
              <span className="font-mono text-xs tabular-nums text-ink-muted">
                {relations.length}
              </span>
            </Tabs.Trigger>

            <Tabs.Trigger
              value="browse"
              className={cn(
                'inline-flex h-full items-center gap-2 border-b-2 text-[13px] font-medium transition-colors duration-150 ease-calm',
                section === 'browse'
                  ? 'border-accent text-ink'
                  : 'border-transparent text-ink-muted hover:text-ink'
              )}
            >
              <span>Jelajah Tabel</span>
              <span className="hidden sm:inline font-mono text-xs text-accent-ink">
                {selectedRelation}
              </span>
            </Tabs.Trigger>

            <Tabs.Trigger
              value="erd"
              className={cn(
                'inline-flex h-full items-center gap-2 border-b-2 text-[13px] font-medium transition-colors duration-150 ease-calm',
                section === 'erd'
                  ? 'border-accent text-ink'
                  : 'border-transparent text-ink-muted hover:text-ink'
              )}
            >
              <span>Diagram ERD</span>
              <span className="font-mono text-xs tabular-nums text-ink-muted">
                9
              </span>
            </Tabs.Trigger>
          </Tabs.List>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            disabled={!engineReady}
            onClick={() => setLocalRefreshTick((t) => t + 1)}
            title="Muat ulang data dari SQLite lokal"
            className="btn-press flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5 stroke-[1.5]" />
          </button>

          <button
            type="button"
            disabled={!engineReady}
            onClick={async () => {
              await onResetDb();
              setDmlBanner({
                ok: true,
                message: 'Database dikembalikan ke snapshot awal seed.sql',
                sql: '/* Reset DB: seluruh 9 tabel & 6 view dipulihkan */',
              });
              setLocalRefreshTick((t) => t + 1);
            }}
            className="btn-press inline-flex h-7 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-ink-secondary hover:border-line-strong hover:text-ink disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5 stroke-[1.5]" />
            <span className="hidden sm:inline">Reset seed</span>
          </button>
        </div>
      </div>

      {/* =====================================================================
          SECTION 1: RINGKASAN DB (phpMyAdmin Database Structure Overview)
      ===================================================================== */}
      <Tabs.Content
        value="overview"
        className="flex-1 overflow-y-auto px-6 py-7 focus:outline-none"
      >
        <div className="mx-auto w-full max-w-6xl space-y-6">
          <div className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1.5">
              <p className="font-mono text-xs text-accent-ink">
                DBMS Lokal · SQLite WASM + MySQL Shim
              </p>
              <h1 className="text-[24px] font-medium leading-tight tracking-[-0.02em] text-ink">
                Basis data <code className="font-mono">rental_mobil</code>
              </h1>
              <p className="max-w-[64ch] text-xs leading-5 text-ink-secondary">
                Kelola dan periksa isi seluruh tabel, struktur kolom, relasi foreign key, serta definisi view secara interaktif seperti phpMyAdmin. Perubahan data tersimpan lokal di browser.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSection('erd')}
                className="btn-press inline-flex h-8 items-center gap-1.5 rounded-lg border border-line-strong bg-surface-subtle px-3 text-xs font-medium text-ink hover:bg-surface-elevated"
              >
                <span>Buka Diagram ERD</span>
                <ArrowRight className="h-3.5 w-3.5 stroke-[1.5]" />
              </button>
              <button
                type="button"
                onClick={() => openRelationInBrowser(selectedRelation, { subTab: 'data' })}
                className="btn-press inline-flex h-8 items-center gap-1.5 rounded-lg bg-ink px-3.5 text-xs font-medium text-surface shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:opacity-90"
              >
                <span>Jelajah isi tabel</span>
                <ArrowRight className="h-3.5 w-3.5 stroke-[1.5]" />
              </button>
            </div>
          </div>

          {/* 4-cell DB Telemetry */}
          <div className="grid grid-cols-2 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface-subtle lg:grid-cols-4 lg:divide-x lg:divide-y-0">
            <div className="p-4 space-y-1">
              <p className="text-xs text-ink-muted">Tabel dasar</p>
              <p className="font-mono text-2xl font-medium leading-none tabular-nums text-ink">
                {baseTables.length}
              </p>
              <p className="font-mono text-[11px] text-ink-secondary">
                Master · Transaksi · Operasional
              </p>
            </div>
            <div className="p-4 space-y-1">
              <p className="text-xs text-ink-muted">View aktif</p>
              <p className="font-mono text-2xl font-medium leading-none tabular-nums text-ink">
                {viewRelations.length}
              </p>
              <p className="font-mono text-[11px] text-ink-secondary">
                6 bawaan · {Math.max(0, viewRelations.length - 6)} kustom
              </p>
            </div>
            <div className="p-4 space-y-1">
              <p className="text-xs text-ink-muted">Total baris tabel</p>
              <p className="font-mono text-2xl font-medium leading-none tabular-nums text-accent-ink">
                {totalBaseRows}
              </p>
              <p className="font-mono text-[11px] text-ink-secondary">
                sinkron langsung dengan Sandbox &amp; Drill
              </p>
            </div>
            <div className="p-4 space-y-1">
              <p className="text-xs text-ink-muted">Relasi foreign key</p>
              <p className="font-mono text-2xl font-medium leading-none tabular-nums text-ink">
                {ERD_EDGES.length}
              </p>
              <p className="font-mono text-[11px] text-ink-secondary">
                RESTRICT · CASCADE · SET NULL
              </p>
            </div>
          </div>

          {/* Base Tables Ledger */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-medium text-ink-secondary">
                Daftar tabel ({baseTables.length})
              </h2>
              <span className="font-mono text-[11px] text-ink-muted">
                Klik nama tabel atau tombol Jelajahi untuk melihat isi baris
              </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-line bg-surface">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-line bg-surface-subtle text-ink-muted">
                    <th className="px-4 py-2.5 font-normal">Tabel</th>
                    <th className="hidden md:table-cell px-4 py-2.5 font-normal">Klaster</th>
                    <th className="hidden lg:table-cell px-4 py-2.5 font-normal">Deskripsi</th>
                    <th className="px-4 py-2.5 text-right font-normal">Kolom</th>
                    <th className="px-4 py-2.5 text-right font-normal">Baris</th>
                    <th className="px-4 py-2.5 text-right font-normal">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {baseTables.map((rel) => {
                    const meta = tableMetaMap[rel.name];
                    const fkCount = ERD_EDGES.filter((e) => e.fromTable === rel.name).length;
                    return (
                      <tr
                        key={rel.name}
                        className="transition-colors duration-150 ease-calm hover:bg-surface-subtle/60"
                      >
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => openRelationInBrowser(rel.name, { subTab: 'data' })}
                            className="inline-flex items-center gap-2 font-mono font-medium text-ink hover:text-accent-ink"
                          >
                            <Table2 className="h-3.5 w-3.5 shrink-0 stroke-[1.5] text-ink-muted" />
                            <span>{rel.name}</span>
                          </button>
                          {fkCount > 0 && (
                            <span className="ml-2 font-mono text-[10px] text-ink-muted">
                              {fkCount} FK
                            </span>
                          )}
                        </td>
                        <td className="hidden md:table-cell px-4 py-3 text-ink-secondary">
                          {meta ? CLUSTER_INFO[meta.cluster].label : 'Kustom'}
                        </td>
                        <td className="hidden lg:table-cell max-w-[320px] truncate px-4 py-3 text-ink-muted">
                          {meta?.summary ?? 'Tabel buatan pengguna'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-ink-secondary">
                          {rel.columnCount}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-medium tabular-nums text-ink">
                          {rel.rowCount}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                openRelationInBrowser(rel.name, { subTab: 'data' })
                              }
                              className="btn-press rounded border border-line-strong bg-surface-subtle px-2 py-1 text-[11px] font-medium text-ink hover:border-accent hover:text-accent-ink"
                            >
                              Jelajahi
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openRelationInBrowser(rel.name, { subTab: 'structure' })
                              }
                              className="btn-press rounded border border-line bg-surface px-2 py-1 text-[11px] text-ink-secondary hover:border-line-strong hover:text-ink"
                            >
                              Struktur
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenInSandbox(`SELECT * FROM ${rel.name} LIMIT 50;`)
                              }
                              className="btn-press hidden sm:inline-flex rounded border border-line bg-surface px-2 py-1 font-mono text-[11px] text-ink-muted hover:border-line-strong hover:text-ink"
                            >
                              SQL
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Views Ledger */}
          <div className="space-y-2.5">
            <h2 className="text-xs font-medium text-ink-secondary">
              Daftar view ({viewRelations.length})
            </h2>
            <div className="overflow-x-auto rounded-xl border border-line bg-surface">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-line bg-surface-subtle text-ink-muted">
                    <th className="px-4 py-2.5 font-normal">View</th>
                    <th className="hidden md:table-cell px-4 py-2.5 font-normal">Asal</th>
                    <th className="hidden lg:table-cell px-4 py-2.5 font-normal">Ringkasan</th>
                    <th className="px-4 py-2.5 text-right font-normal">Kolom</th>
                    <th className="px-4 py-2.5 text-right font-normal">Baris</th>
                    <th className="px-4 py-2.5 text-right font-normal">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {viewRelations.map((rel) => {
                    const vMeta = builtinViewMap[rel.name];
                    return (
                      <tr
                        key={rel.name}
                        className="transition-colors duration-150 ease-calm hover:bg-surface-subtle/60"
                      >
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => openRelationInBrowser(rel.name, { subTab: 'data' })}
                            className="inline-flex items-center gap-2 font-mono font-medium text-ink hover:text-accent-ink"
                          >
                            <Eye className="h-3.5 w-3.5 shrink-0 stroke-[1.5] text-accent-ink" />
                            <span>{rel.name}</span>
                          </button>
                        </td>
                        <td className="hidden md:table-cell px-4 py-3">
                          <span
                            className={cn(
                              'rounded px-1.5 py-0.5 font-mono text-[10px]',
                              rel.isBuiltinView
                                ? 'bg-surface-sunken text-ink-secondary'
                                : 'bg-accent-soft text-accent-ink'
                            )}
                          >
                            {rel.isBuiltinView ? 'bawaan' : 'kustom'}
                          </span>
                        </td>
                        <td className="hidden lg:table-cell max-w-[320px] truncate px-4 py-3 text-ink-muted">
                          {vMeta?.title ?? 'View buatan pengguna'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-ink-secondary">
                          {rel.columnCount}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-medium tabular-nums text-ink">
                          {rel.rowCount}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                openRelationInBrowser(rel.name, { subTab: 'data' })
                              }
                              className="btn-press rounded border border-line-strong bg-surface-subtle px-2 py-1 text-[11px] font-medium text-ink hover:border-accent hover:text-accent-ink"
                            >
                              Jelajahi
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openRelationInBrowser(rel.name, { subTab: 'sql' })
                              }
                              className="btn-press rounded border border-line bg-surface px-2 py-1 text-[11px] text-ink-secondary hover:border-line-strong hover:text-ink"
                            >
                              DDL
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenInSandbox(
                                  vMeta?.sampleFilterQuery ?? `SELECT * FROM ${rel.name};`
                                )
                              }
                              className="btn-press hidden sm:inline-flex rounded border border-line bg-surface px-2 py-1 font-mono text-[11px] text-ink-muted hover:border-line-strong hover:text-ink"
                            >
                              SQL
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </Tabs.Content>

      {/* =====================================================================
          SECTION 2: JELAJAH TABEL (phpMyAdmin Split-Pane Browser)
      ===================================================================== */}
      <Tabs.Content
        value="browse"
        className="flex flex-1 overflow-hidden focus:outline-none"
      >
        {/* Left phpMyAdmin Object Tree Rail */}
        <aside className="hidden md:flex w-[248px] shrink-0 flex-col border-r border-line bg-surface-sunken">
          <div className="border-b border-line p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 stroke-[1.5] text-ink-muted" />
              <input
                type="text"
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
                placeholder="Filter tabel / view..."
                className="h-8 w-full rounded-lg border border-line bg-surface pl-8 pr-2.5 font-mono text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-4">
            {/* Tables Group */}
            <div className="space-y-0.5">
              <div className="flex items-center justify-between px-2 py-1 text-[11px] font-medium text-ink-muted">
                <span>Tabel dasar</span>
                <span className="font-mono tabular-nums">{filteredBaseTables.length}</span>
              </div>
              {filteredBaseTables.map((rel) => {
                const active = rel.name === selectedRelation;
                return (
                  <button
                    key={rel.name}
                    type="button"
                    onClick={() => openRelationInBrowser(rel.name, { subTab: relationSubTab })}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors duration-150 ease-calm',
                      active
                        ? 'bg-surface-elevated font-medium text-ink ring-1 ring-line'
                        : 'text-ink-secondary hover:bg-surface hover:text-ink'
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Table2
                        className={cn(
                          'h-3.5 w-3.5 shrink-0 stroke-[1.5]',
                          active ? 'text-accent-ink' : 'text-ink-muted'
                        )}
                      />
                      <span className="truncate font-mono">{rel.name}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-ink-muted">
                      {rel.rowCount}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Views Group */}
            <div className="space-y-0.5">
              <div className="flex items-center justify-between px-2 py-1 text-[11px] font-medium text-ink-muted">
                <span>View</span>
                <span className="font-mono tabular-nums">{filteredViews.length}</span>
              </div>
              {filteredViews.map((rel) => {
                const active = rel.name === selectedRelation;
                return (
                  <button
                    key={rel.name}
                    type="button"
                    onClick={() => openRelationInBrowser(rel.name, { subTab: relationSubTab })}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors duration-150 ease-calm',
                      active
                        ? 'bg-surface-elevated font-medium text-ink ring-1 ring-line'
                        : 'text-ink-secondary hover:bg-surface hover:text-ink'
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Eye
                        className={cn(
                          'h-3.5 w-3.5 shrink-0 stroke-[1.5]',
                          active ? 'text-accent-ink' : 'text-ink-muted'
                        )}
                      />
                      <span className="truncate font-mono">{rel.name}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-ink-muted">
                      {rel.rowCount}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Right Table Workbench */}
        <div className="flex flex-1 flex-col overflow-hidden bg-surface">
          {/* Mobile relation switcher */}
          <div className="flex md:hidden items-center gap-2 border-b border-line bg-surface-subtle px-4 py-2">
            <label htmlFor="mobile-relation-select" className="text-xs text-ink-muted">
              Objek:
            </label>
            <select
              id="mobile-relation-select"
              value={selectedRelation}
              onChange={(e) =>
                openRelationInBrowser(e.target.value, { subTab: relationSubTab })
              }
              className="h-8 flex-1 rounded-lg border border-line-strong bg-surface px-2.5 font-mono text-xs text-ink"
            >
              <optgroup label="Tabel">
                {baseTables.map((t) => (
                  <option key={t.name} value={t.name}>
                    {t.name} ({t.rowCount})
                  </option>
                ))}
              </optgroup>
              <optgroup label="View">
                {viewRelations.map((v) => (
                  <option key={v.name} value={v.name}>
                    {v.name} ({v.rowCount})
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          {/* Active Relation Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-subtle/50 px-5 py-3">
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-mono text-sm font-semibold text-ink">
                  {selectedRelation}
                </h2>
                <span
                  className={cn(
                    'rounded px-1.5 py-0.5 font-mono text-[10px] font-medium',
                    browseResult?.relationType === 'view'
                      ? 'bg-accent-soft text-accent-ink'
                      : 'bg-surface-sunken text-ink-secondary'
                  )}
                >
                  {browseResult?.relationType === 'view' ? 'VIEW' : 'BASE TABLE'}
                </span>
                <span className="font-mono text-xs tabular-nums text-ink-muted">
                  {browseResult?.totalRows ?? 0} baris ·{' '}
                  {browseResult?.pragmaColumns.length ?? 0} kolom
                </span>
              </div>
              <p className="truncate text-xs text-ink-muted">
                {activeMeta?.summary ??
                  activeViewMeta?.purpose ??
                  'Objek database aktif pada rental_mobil'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {browseResult?.relationType === 'table' && (
                <button
                  type="button"
                  onClick={openInsertModal}
                  className="btn-press inline-flex h-8 items-center gap-1.5 rounded-lg bg-ink px-3 text-xs font-medium text-surface shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:opacity-90"
                >
                  <Plus className="h-3.5 w-3.5 stroke-[1.75]" />
                  <span>Tambah baris</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleExportCsv}
                disabled={!browseResult || browseResult.table.columns.length === 0}
                className="btn-press inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-ink-secondary hover:border-line-strong hover:text-ink disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5 stroke-[1.5]" />
                <span className="hidden sm:inline">CSV</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onOpenInSandbox(
                    browseResult?.executedSql || `SELECT * FROM ${selectedRelation};`
                  )
                }
                className="btn-press inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-ink-secondary hover:border-line-strong hover:text-ink"
              >
                <Code2 className="h-3.5 w-3.5 stroke-[1.5]" />
                <span>Buka di Sandbox</span>
              </button>
            </div>
          </div>

          {/* phpMyAdmin Per-Table Sub-Tabs */}
          <Tabs.Root
            value={relationSubTab}
            onValueChange={(v) => setRelationSubTab(v as RelationSubTab)}
            className="flex flex-1 flex-col overflow-hidden"
          >
            <div className="flex h-10 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-5">
              <Tabs.List
                aria-label="Tab inspeksi tabel"
                className="flex h-full items-center gap-5"
              >
                <Tabs.Trigger
                  value="data"
                  className={cn(
                    'inline-flex h-full items-center gap-1.5 border-b-2 text-xs font-medium transition-colors duration-150 ease-calm',
                    relationSubTab === 'data'
                      ? 'border-accent text-ink'
                      : 'border-transparent text-ink-muted hover:text-ink'
                  )}
                >
                  <span>Jelajah data</span>
                  <span className="font-mono text-[11px] tabular-nums text-ink-muted">
                    {browseResult?.filteredRows ?? 0}
                  </span>
                </Tabs.Trigger>

                <Tabs.Trigger
                  value="structure"
                  className={cn(
                    'inline-flex h-full items-center gap-1.5 border-b-2 text-xs font-medium transition-colors duration-150 ease-calm',
                    relationSubTab === 'structure'
                      ? 'border-accent text-ink'
                      : 'border-transparent text-ink-muted hover:text-ink'
                  )}
                >
                  <span>Struktur</span>
                  <span className="font-mono text-[11px] tabular-nums text-ink-muted">
                    {browseResult?.pragmaColumns.length ?? 0}
                  </span>
                </Tabs.Trigger>

                <Tabs.Trigger
                  value="sql"
                  className={cn(
                    'inline-flex h-full items-center gap-1.5 border-b-2 text-xs font-medium transition-colors duration-150 ease-calm',
                    relationSubTab === 'sql'
                      ? 'border-accent text-ink'
                      : 'border-transparent text-ink-muted hover:text-ink'
                  )}
                >
                  <span>Definisi SQL</span>
                </Tabs.Trigger>
              </Tabs.List>

              {browseResult?.relationType === 'table' && outgoingFks.length > 0 && (
                <div className="hidden lg:flex items-center gap-1.5 text-[11px] text-ink-muted">
                  <Link2 className="h-3 w-3 stroke-[1.5]" />
                  <span>Klik nilai kolom FK untuk melompat ke tabel induk</span>
                </div>
              )}
            </div>

            {/* ---------------------------------------------------------------
                SUB-TAB A: JELAJAH DATA (phpMyAdmin Browse Grid)
            --------------------------------------------------------------- */}
            <Tabs.Content
              value="data"
              className="flex flex-1 flex-col overflow-hidden focus:outline-none"
            >
              {/* Live Executed SQL Ribbon */}
              {browseResult?.executedSql && (
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line bg-surface-sunken px-5 py-2 text-xs">
                  <code className="truncate font-mono text-[11px] text-ink-secondary">
                    {browseResult.executedSql}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyText('browse-sql', browseResult.executedSql)}
                    className="shrink-0 inline-flex items-center gap-1 font-mono text-[11px] text-ink-muted hover:text-ink"
                  >
                    {copiedKey === 'browse-sql' ? (
                      <>
                        <Check className="h-3 w-3 text-positive" />
                        <span className="text-positive">tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>salin</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* DML Feedback Banner */}
              {dmlBanner && (
                <div
                  className={cn(
                    'flex shrink-0 items-start justify-between gap-3 border-b border-line border-l-2 bg-surface-subtle px-5 py-2.5 text-xs',
                    dmlBanner.ok ? 'border-l-positive' : 'border-l-negative'
                  )}
                >
                  <div className="min-w-0 space-y-0.5">
                    <p
                      className={cn(
                        'font-medium',
                        dmlBanner.ok ? 'text-ink' : 'text-negative'
                      )}
                    >
                      {dmlBanner.message}
                    </p>
                    <p className="truncate font-mono text-[11px] text-ink-muted">
                      {dmlBanner.sql}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDmlBanner(null)}
                    aria-label="Tutup notifikasi"
                    className="shrink-0 text-ink-muted hover:text-ink"
                  >
                    <X className="h-3.5 w-3.5 stroke-[1.5]" />
                  </button>
                </div>
              )}

              {/* Search, FK Filter Breadcrumb & Pagination Bar */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-5 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 stroke-[1.5] text-ink-muted" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setPageIndex(0);
                        setSelectedRowIdx(null);
                      }}
                      placeholder={`Cari baris di ${selectedRelation}...`}
                      className="h-8 w-56 rounded-lg border border-line bg-surface-subtle pl-8 pr-7 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setPageIndex(0);
                        }}
                        aria-label="Hapus pencarian"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {fkFilter && (
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-accent/40 bg-accent-soft px-2.5 font-mono text-xs text-accent-ink">
                        <span>
                          {fkFilter.column} = {String(fkFilter.value)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setFkFilter(null);
                            setPageIndex(0);
                          }}
                          aria-label="Hapus filter FK"
                          className="hover:text-ink"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          openRelationInBrowser(fkFilter.fromTable, { subTab: 'data' })
                        }
                        className="btn-press inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-surface-subtle px-2.5 text-xs text-ink-secondary hover:text-ink"
                      >
                        <ArrowLeft className="h-3.5 w-3.5 stroke-[1.5]" />
                        <span>Kembali ke {fkFilter.fromTable}</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3 text-xs">
                  <span className="font-mono tabular-nums text-ink-muted">
                    {browseResult && browseResult.filteredRows > 0
                      ? `${pageStartNum}–${pageEndNum} dari ${browseResult.filteredRows}`
                      : '0 baris'}
                  </span>

                  <div className="flex items-center gap-1">
                    <span className="hidden sm:inline text-ink-muted">Baris:</span>
                    <select
                      aria-label="Jumlah baris per halaman"
                      value={pageSize}
                      onChange={(e) => {
                        setPageSize(Number(e.target.value));
                        setPageIndex(0);
                        setSelectedRowIdx(null);
                      }}
                      className="h-7 rounded-lg border border-line bg-surface-subtle px-2 font-mono text-xs text-ink focus:border-accent focus:outline-none"
                    >
                      {PAGE_SIZE_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt === 0 ? 'Semua' : opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  {pageSize > 0 && totalPages > 1 && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={clampedPage <= 0}
                        onClick={() => {
                          setPageIndex((p) => Math.max(0, p - 1));
                          setSelectedRowIdx(null);
                        }}
                        aria-label="Halaman sebelumnya"
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-surface-subtle text-ink-secondary hover:text-ink disabled:opacity-40"
                      >
                        <ChevronLeft className="h-3.5 w-3.5 stroke-[1.5]" />
                      </button>
                      <span className="px-1 font-mono text-xs tabular-nums text-ink-secondary">
                        {clampedPage + 1}/{totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={clampedPage >= totalPages - 1}
                        onClick={() => {
                          setPageIndex((p) => Math.min(totalPages - 1, p + 1));
                          setSelectedRowIdx(null);
                        }}
                        aria-label="Halaman berikutnya"
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-surface-subtle text-ink-secondary hover:text-ink disabled:opacity-40"
                      >
                        <ChevronRight className="h-3.5 w-3.5 stroke-[1.5]" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Scrollable Data Grid */}
              <div className="flex-1 overflow-auto">
                {!browseResult ? (
                  <div className="p-10 text-center text-xs text-ink-muted">
                    Memuat mesin SQLite...
                  </div>
                ) : browseResult.error ? (
                  <div className="m-5 rounded-lg border border-line border-l-2 border-l-negative bg-surface-subtle p-4 text-xs text-ink-secondary">
                    {browseResult.error}
                  </div>
                ) : (
                  <table className="w-full border-collapse text-xs">
                    <thead className="sticky top-0 z-10 bg-surface-subtle">
                      <tr className="border-b border-line">
                        <th className="w-11 whitespace-nowrap border-r border-line px-3 py-2 text-right font-mono font-normal text-ink-muted">
                          #
                        </th>
                        {primaryKeyCol && (
                          <th className="w-16 whitespace-nowrap border-r border-line px-2 py-2 text-center font-normal text-ink-muted">
                            Aksi
                          </th>
                        )}
                        {browseResult.table.columns.map((col, idx) => {
                          const meta = columnMetaByName[col];
                          const isSorted = sortColumn === col;
                          return (
                            <th
                              key={col}
                              className={cn(
                                'whitespace-nowrap px-3.5 py-2 font-mono font-medium text-ink-secondary',
                                numericCols[idx] ? 'text-right' : 'text-left'
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => handleColumnSort(col)}
                                className={cn(
                                  'inline-flex items-center gap-1.5 hover:text-ink',
                                  numericCols[idx] && 'flex-row-reverse'
                                )}
                              >
                                <span className="inline-flex items-center gap-1">
                                  {meta?.isPk && (
                                    <span className="text-[10px] font-semibold text-accent-ink">
                                      PK
                                    </span>
                                  )}
                                  {meta?.fk && (
                                    <span className="text-[10px] text-ink-muted">
                                      FK
                                    </span>
                                  )}
                                  <span>{col}</span>
                                </span>
                                {isSorted ? (
                                  sortDirection === 'ASC' ? (
                                    <ArrowUp className="h-3 w-3 text-accent-ink" />
                                  ) : (
                                    <ArrowDown className="h-3 w-3 text-accent-ink" />
                                  )
                                ) : (
                                  <ArrowUpDown className="h-3 w-3 opacity-35" />
                                )}
                              </button>
                            </th>
                          );
                        })}
                        <th aria-hidden="true" className="w-full p-0" />
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-line">
                      {browseResult.table.values.length === 0 ? (
                        <tr>
                          <td
                            colSpan={
                              browseResult.table.columns.length + (primaryKeyCol ? 3 : 2)
                            }
                            className="px-5 py-10 text-center text-xs text-ink-muted"
                          >
                            {searchQuery || fkFilter
                              ? 'Tidak ada baris yang cocok dengan filter saat ini.'
                              : `Relasi ${selectedRelation} sedang kosong (0 baris).`}
                          </td>
                        </tr>
                      ) : (
                        browseResult.table.values.map((row, rIdx) => {
                          const isSelected = selectedRowIdx === rIdx;
                          const isPendingDelete = pendingDeleteRowIdx === rIdx;
                          const rowNumber =
                            pageSize > 0 ? clampedPage * pageSize + rIdx + 1 : rIdx + 1;

                          return (
                            <tr
                              key={rIdx}
                              onClick={() =>
                                setSelectedRowIdx((prev) => (prev === rIdx ? null : rIdx))
                              }
                              className={cn(
                                'cursor-pointer transition-colors duration-150 ease-calm',
                                isSelected
                                  ? 'bg-surface-elevated/80'
                                  : 'hover:bg-surface-subtle/60'
                              )}
                            >
                              <td
                                className={cn(
                                  'whitespace-nowrap border-r border-line px-3 py-2 text-right font-mono tabular-nums text-ink-muted',
                                  isSelected && 'border-l-2 border-l-accent'
                                )}
                              >
                                {rowNumber}
                              </td>

                              {primaryKeyCol && (
                                <td
                                  onClick={(e) => e.stopPropagation()}
                                  className="whitespace-nowrap border-r border-line px-2 py-1.5 text-center"
                                >
                                  {isPendingDelete ? (
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => handleConfirmDeleteRow(rIdx)}
                                        className="rounded bg-negative px-1.5 py-0.5 text-[10px] font-medium text-white hover:opacity-90"
                                      >
                                        Ya
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setPendingDeleteRowIdx(null)}
                                        className="rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] text-ink-muted hover:text-ink"
                                      >
                                        Batal
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setPendingDeleteRowIdx(rIdx)}
                                      title="Hapus baris ini"
                                      className="inline-flex h-6 w-6 items-center justify-center rounded text-ink-muted hover:bg-surface-sunken hover:text-negative"
                                    >
                                      <Trash2 className="h-3.5 w-3.5 stroke-[1.5]" />
                                    </button>
                                  )}
                                </td>
                              )}

                              {row.map((cell, cIdx) => {
                                const colName = browseResult.table.columns[cIdx] ?? '';
                                const colMeta = columnMetaByName[colName];
                                const formatted = formatCellDisplay(cell, colName);
                                const isNum = numericCols[cIdx] || formatted.isNumeric;
                                const canJumpFk =
                                  Boolean(colMeta?.fk) &&
                                  !formatted.isNull &&
                                  (typeof cell === 'string' || typeof cell === 'number');

                                return (
                                  <td
                                    key={cIdx}
                                    className={cn(
                                      'max-w-[260px] truncate whitespace-nowrap px-3.5 py-2',
                                      isNum
                                        ? 'font-mono tabular-nums text-right'
                                        : 'text-left'
                                    )}
                                  >
                                    {formatted.isNull ? (
                                      <span className="font-mono text-[11px] text-ink-muted">
                                        NULL
                                      </span>
                                    ) : canJumpFk && colMeta?.fk ? (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openRelationInBrowser(colMeta.fk!.targetTable, {
                                            subTab: 'data',
                                            fk: {
                                              column: colMeta.fk!.targetColumn,
                                              value: cell as string | number,
                                              fromTable: selectedRelation,
                                            },
                                          });
                                        }}
                                        title={`Lompat ke ${colMeta.fk.targetTable} (${colMeta.fk.targetColumn} = ${String(cell)})`}
                                        className="font-mono text-ink underline decoration-dotted decoration-accent underline-offset-4 hover:text-accent-ink"
                                      >
                                        {formatted.text}
                                      </button>
                                    ) : (
                                      <span className="text-ink">{formatted.text}</span>
                                    )}
                                  </td>
                                );
                              })}
                              <td aria-hidden="true" className="w-full p-0" />
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Selected Row Detail Drawer */}
              {inspectedRow && browseResult && (
                <div className="max-h-[34%] shrink-0 overflow-y-auto border-t border-line-strong bg-surface-subtle px-5 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-line">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-medium text-ink">Inspektor baris</span>
                      <span className="font-mono text-ink-muted">
                        {selectedRelation}
                        {primaryKeyCol
                          ? ` · ${primaryKeyCol} = ${String(
                              inspectedRow[
                                browseResult.table.columns.indexOf(primaryKeyCol)
                              ] ?? ''
                            )}`
                          : ''}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {primaryKeyCol && (
                        <button
                          type="button"
                          onClick={() => {
                            const pkVal =
                              inspectedRow[
                                browseResult.table.columns.indexOf(primaryKeyCol)
                              ];
                            copyText(
                              'row-select',
                              `SELECT * FROM ${selectedRelation} WHERE ${primaryKeyCol} = ${sqlLiteralForSnippet(
                                pkVal
                              )};`
                            );
                          }}
                          className="btn-press rounded border border-line bg-surface px-2 py-1 font-mono text-[11px] text-ink-secondary hover:text-ink"
                        >
                          {copiedKey === 'row-select' ? 'Tersalin' : 'Salin SELECT'}
                        </button>
                      )}
                      {browseResult.relationType === 'table' && (
                        <button
                          type="button"
                          onClick={() => {
                            const cols = browseResult.table.columns.join(', ');
                            const vals = inspectedRow
                              .map((v) => sqlLiteralForSnippet(v))
                              .join(', ');
                            copyText(
                              'row-insert',
                              `INSERT INTO ${selectedRelation} (${cols}) VALUES (${vals});`
                            );
                          }}
                          className="btn-press rounded border border-line bg-surface px-2 py-1 font-mono text-[11px] text-ink-secondary hover:text-ink"
                        >
                          {copiedKey === 'row-insert' ? 'Tersalin' : 'Salin INSERT'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedRowIdx(null)}
                        aria-label="Tutup inspektor baris"
                        className="text-ink-muted hover:text-ink"
                      >
                        <X className="h-3.5 w-3.5 stroke-[1.5]" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-2.5 grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                    {browseResult.table.columns.map((col, idx) => {
                      const val = inspectedRow[idx];
                      const formatted = formatCellDisplay(val, col);
                      return (
                        <div
                          key={col}
                          className="flex items-baseline justify-between gap-3 border-b border-line/60 py-1"
                        >
                          <span className="shrink-0 font-mono text-[11px] text-ink-muted">
                            {col}
                          </span>
                          <span
                            className={cn(
                              'min-w-0 break-words text-right font-mono text-[11px]',
                              formatted.isNull ? 'text-ink-muted' : 'text-ink'
                            )}
                          >
                            {formatted.isNull ? 'NULL' : formatted.text}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </Tabs.Content>

            {/* ---------------------------------------------------------------
                SUB-TAB B: STRUKTUR (phpMyAdmin Structure + Foreign Keys)
            --------------------------------------------------------------- */}
            <Tabs.Content
              value="structure"
              className="flex-1 overflow-y-auto p-5 space-y-6 focus:outline-none"
            >
              <div className="overflow-x-auto rounded-xl border border-line bg-surface">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-line bg-surface-subtle text-ink-muted">
                      <th className="w-10 px-3.5 py-2.5 text-right font-mono font-normal">
                        #
                      </th>
                      <th className="px-3.5 py-2.5 font-normal">Kolom</th>
                      <th className="px-3.5 py-2.5 font-normal">Tipe MySQL</th>
                      <th className="hidden md:table-cell px-3.5 py-2.5 font-normal">
                        Tipe SQLite
                      </th>
                      <th className="px-3.5 py-2.5 font-normal">Null</th>
                      <th className="px-3.5 py-2.5 font-normal">Kunci</th>
                      <th className="hidden sm:table-cell px-3.5 py-2.5 font-normal">
                        Default
                      </th>
                      <th className="hidden lg:table-cell px-3.5 py-2.5 font-normal">
                        Catatan / Relasi
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {(browseResult?.pragmaColumns ?? []).map(
                      (pCol: PragmaColumnInfo, idx: number) => {
                        const meta = columnMetaByName[pCol.name];
                        const isNullable = meta
                          ? Boolean(meta.isNullable)
                          : !pCol.notNull;
                        const keyBadges: string[] = [];
                        if (pCol.isPk || meta?.isPk) keyBadges.push('PK');
                        if (meta?.fk) keyBadges.push('FK');
                        if (meta?.isUnique) keyBadges.push('UNIQUE');

                        return (
                          <tr
                            key={pCol.name}
                            className="hover:bg-surface-subtle/50"
                          >
                            <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-ink-muted">
                              {idx + 1}
                            </td>
                            <td className="px-3.5 py-2.5 font-mono font-medium text-ink">
                              {pCol.name}
                            </td>
                            <td className="px-3.5 py-2.5 font-mono text-ink-secondary">
                              {meta?.mysqlType ?? (pCol.type || 'TEXT')}
                            </td>
                            <td className="hidden md:table-cell px-3.5 py-2.5 font-mono text-ink-muted">
                              {meta?.sqliteType ?? (pCol.type || 'ANY')}
                            </td>
                            <td className="px-3.5 py-2.5 font-mono text-ink-secondary">
                              {isNullable ? 'YES' : 'NO'}
                            </td>
                            <td className="px-3.5 py-2.5">
                              {keyBadges.length > 0 ? (
                                <div className="flex flex-wrap items-center gap-1">
                                  {keyBadges.map((badge) => (
                                    <span
                                      key={badge}
                                      className={cn(
                                        'rounded px-1.5 py-0.5 font-mono text-[10px] font-medium',
                                        badge === 'PK'
                                          ? 'bg-accent-soft text-accent-ink'
                                          : 'bg-surface-sunken text-ink-secondary'
                                      )}
                                    >
                                      {badge}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-ink-muted">—</span>
                              )}
                            </td>
                            <td className="hidden sm:table-cell px-3.5 py-2.5 font-mono text-ink-muted">
                              {meta?.defaultValue ?? pCol.defaultValue ?? '—'}
                            </td>
                            <td className="hidden lg:table-cell px-3.5 py-2.5 text-ink-muted">
                              {meta?.fk ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openRelationInBrowser(meta.fk!.targetTable, {
                                      subTab: 'structure',
                                    })
                                  }
                                  className="font-mono text-ink-secondary underline decoration-dotted hover:text-accent-ink"
                                >
                                  → {meta.fk.targetTable}.{meta.fk.targetColumn} (ON DELETE{' '}
                                  {meta.fk.onDelete})
                                </button>
                              ) : (
                                meta?.note ?? '—'
                              )}
                            </td>
                          </tr>
                        );
                      }
                    )}
                  </tbody>
                </table>
              </div>

              {/* Foreign Key Relationships Summary */}
              {(outgoingFks.length > 0 || incomingFks.length > 0) && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded-xl border border-line bg-surface-subtle p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-medium text-ink">
                      <KeyRound className="h-3.5 w-3.5 stroke-[1.5] text-accent-ink" />
                      <span>Referensi keluar ({outgoingFks.length})</span>
                    </div>
                    {outgoingFks.length === 0 ? (
                      <p className="text-xs text-ink-muted">
                        Tabel ini tidak memiliki kolom foreign key.
                      </p>
                    ) : (
                      <div className="divide-y divide-line">
                        {outgoingFks.map((edge) => (
                          <div
                            key={edge.id}
                            className="flex items-center justify-between gap-3 py-2 text-xs"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <p className="font-mono text-ink">
                                {edge.fromCol} →{' '}
                                <button
                                  type="button"
                                  onClick={() =>
                                    openRelationInBrowser(edge.toTable, {
                                      subTab: 'data',
                                    })
                                  }
                                  className="font-medium text-accent-ink hover:underline"
                                >
                                  {edge.toTable}.{edge.toCol}
                                </button>
                              </p>
                              <p className="text-[11px] text-ink-muted">{edge.note}</p>
                            </div>
                            <span className="shrink-0 rounded bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary ring-1 ring-line">
                              {edge.onDelete}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl border border-line bg-surface-subtle p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-medium text-ink">
                      <Link2 className="h-3.5 w-3.5 stroke-[1.5] text-ink-secondary" />
                      <span>Direferensikan oleh ({incomingFks.length})</span>
                    </div>
                    {incomingFks.length === 0 ? (
                      <p className="text-xs text-ink-muted">
                        Belum ada tabel anak yang merujuk ke tabel ini.
                      </p>
                    ) : (
                      <div className="divide-y divide-line">
                        {incomingFks.map((edge) => (
                          <div
                            key={edge.id}
                            className="flex items-center justify-between gap-3 py-2 text-xs"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <p className="font-mono text-ink">
                                <button
                                  type="button"
                                  onClick={() =>
                                    openRelationInBrowser(edge.fromTable, {
                                      subTab: 'data',
                                    })
                                  }
                                  className="font-medium text-accent-ink hover:underline"
                                >
                                  {edge.fromTable}.{edge.fromCol}
                                </button>{' '}
                                → {edge.toCol}
                              </p>
                              <p className="text-[11px] text-ink-muted">
                                Kardinalitas {edge.cardinality}
                              </p>
                            </div>
                            <span className="shrink-0 rounded bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary ring-1 ring-line">
                              ON DELETE {edge.onDelete}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </Tabs.Content>

            {/* ---------------------------------------------------------------
                SUB-TAB C: DEFINISI SQL (CREATE TABLE / CREATE VIEW)
            --------------------------------------------------------------- */}
            <Tabs.Content
              value="sql"
              className="flex-1 overflow-y-auto p-5 space-y-4 focus:outline-none"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-ink-secondary">
                  Definisi DDL aktual dari{' '}
                  <code className="font-mono text-ink">sqlite_master</code> untuk{' '}
                  <code className="font-mono text-ink">{selectedRelation}</code>
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      copyText('ddl-sql', `${browseResult?.ddlSql ?? ''};`)
                    }
                    className="btn-press inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface-subtle px-3 text-xs font-medium text-ink-secondary hover:border-line-strong hover:text-ink"
                  >
                    {copiedKey === 'ddl-sql' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-positive" />
                        <span className="text-positive">DDL tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Salin DDL</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenInSandbox(
                        activeViewMeta?.sampleFilterQuery ??
                          `SELECT * FROM ${selectedRelation} LIMIT 25;`
                      )
                    }
                    className="btn-press h-8 rounded-lg bg-ink px-3 text-xs font-medium text-surface hover:opacity-90"
                  >
                    Query di Sandbox
                  </button>
                </div>
              </div>

              <pre className="overflow-x-auto rounded-xl border border-line bg-surface-sunken p-4 font-mono text-xs leading-6 text-ink">
                {browseResult?.ddlSql ? `${browseResult.ddlSql};` : '-- DDL tidak tersedia'}
              </pre>
            </Tabs.Content>
          </Tabs.Root>
        </div>
      </Tabs.Content>

      {/* =====================================================================
          SECTION 3: FULL-PAGE INTERACTIVE ERD DIAGRAM
      ===================================================================== */}
      <Tabs.Content
        value="erd"
        className="flex flex-1 overflow-hidden focus:outline-none"
      >
        <ErdCanvas
          rowCounts={rowCounts}
          fitKey={section === 'erd'}
          openTableTitle={(tableName) => `Buka isi tabel ${tableName}`}
          openTableButtonLabel="Buka isi tabel"
          onOpenTable={(tableName) =>
            openRelationInBrowser(tableName, { subTab: 'data' })
          }
        />
      </Tabs.Content>

      {/* =====================================================================
          INSERT ROW DIALOG (phpMyAdmin-style Insert into Base Table)
      ===================================================================== */}
      <Dialog.Root open={insertOpen} onOpenChange={setInsertOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 flex max-h-[86vh] w-[94vw] max-w-xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-line-strong bg-surface shadow-2xl focus:outline-none">
            <div className="flex items-center justify-between gap-3 border-b border-line bg-surface-subtle px-5 py-4">
              <div className="space-y-0.5">
                <Dialog.Title className="font-mono text-sm font-medium text-ink">
                  INSERT INTO {selectedRelation}
                </Dialog.Title>
                <Dialog.Description className="text-xs text-ink-muted">
                  Tambahkan baris baru langsung ke database lokal (constraint PK, UNIQUE, CHECK &amp; FK aktif).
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

            <form
              onSubmit={handleConfirmInsert}
              className="flex flex-1 flex-col overflow-hidden"
            >
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
                {insertError && (
                  <div className="rounded-lg border border-line border-l-2 border-l-negative bg-surface-subtle px-3.5 py-2.5 text-xs text-negative font-mono">
                    {insertError}
                  </div>
                )}

                {(browseResult?.pragmaColumns ?? []).map((col) => {
                  const meta = columnMetaByName[col.name];
                  const isNullable = meta ? Boolean(meta.isNullable) : !col.notNull;
                  const isNull = isNullable && Boolean(insertNullFlags[col.name]);
                  const val = insertValues[col.name] ?? '';

                  return (
                    <div
                      key={col.name}
                      className="grid grid-cols-1 gap-1.5 sm:grid-cols-12 sm:items-center"
                    >
                      <div className="sm:col-span-5">
                        <div className="flex items-center gap-1.5">
                          <label
                            htmlFor={`ins-${col.name}`}
                            className="font-mono text-xs font-medium text-ink"
                          >
                            {col.name}
                          </label>
                          {col.isPk && (
                            <span className="rounded bg-accent-soft px-1 font-mono text-[10px] text-accent-ink">
                              PK
                            </span>
                          )}
                          {meta?.fk && (
                            <span className="rounded bg-surface-sunken px-1 font-mono text-[10px] text-ink-muted">
                              FK→{meta.fk.targetTable}
                            </span>
                          )}
                        </div>
                        <p className="font-mono text-[10px] text-ink-muted">
                          {meta?.mysqlType ?? col.type}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 sm:col-span-7">
                        {meta?.enumValues && meta.enumValues.length > 0 ? (
                          <select
                            id={`ins-${col.name}`}
                            disabled={isNull}
                            value={val}
                            onChange={(e) =>
                              setInsertValues((prev) => ({
                                ...prev,
                                [col.name]: e.target.value,
                              }))
                            }
                            className="h-8 flex-1 rounded-lg border border-line-strong bg-surface-subtle px-2.5 font-mono text-xs text-ink focus:border-accent focus:outline-none disabled:opacity-40"
                          >
                            {meta.enumValues.map((ev) => (
                              <option key={ev} value={ev}>
                                {ev}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            id={`ins-${col.name}`}
                            type="text"
                            disabled={isNull}
                            value={val}
                            onChange={(e) =>
                              setInsertValues((prev) => ({
                                ...prev,
                                [col.name]: e.target.value,
                              }))
                            }
                            placeholder={
                              col.isPk
                                ? 'Kosongkan untuk AUTO_INCREMENT'
                                : meta?.mysqlType === 'DATE'
                                ? 'YYYY-MM-DD'
                                : isNull
                                ? 'NULL'
                                : ''
                            }
                            className="h-8 flex-1 rounded-lg border border-line-strong bg-surface-subtle px-2.5 font-mono text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none disabled:opacity-40"
                          />
                        )}

                        {isNullable && !col.isPk && (
                          <label className="inline-flex shrink-0 cursor-pointer items-center gap-1 font-mono text-[11px] text-ink-muted">
                            <input
                              type="checkbox"
                              checked={isNull}
                              onChange={(e) =>
                                setInsertNullFlags((prev) => ({
                                  ...prev,
                                  [col.name]: e.target.checked,
                                }))
                              }
                              className="accent-amber-500"
                            />
                            <span>NULL</span>
                          </label>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-line bg-surface-subtle px-5 py-3">
                <Dialog.Close asChild>
                  <button
                    type="button"
                    className="h-8 rounded-lg px-3 text-xs font-medium text-ink-muted hover:text-ink"
                  >
                    Batal
                  </button>
                </Dialog.Close>
                <button
                  type="submit"
                  className="btn-press h-8 rounded-lg bg-ink px-4 text-xs font-medium text-surface shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:opacity-90"
                >
                  Simpan baris
                </button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </Tabs.Root>
  );
}

'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Eye, Maximize2, Minus, Plus, X } from 'lucide-react';
import { TABLES_METADATA, type TableMeta } from '@/data/schemaMetadata';
import { cn } from '@/lib/format';

interface MiniErdModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rowCounts: Record<string, number>;
  onPeekTable: (name: string) => void;
}

type RuleFilter = 'ALL' | 'RESTRICT' | 'CASCADE' | 'SET NULL';
type Side = 'left' | 'right';

interface ErdEdge {
  id: string;
  fromTable: string; // child (FK)
  fromCol: string;
  fromSide: Side;
  toTable: string; // parent (PK)
  toCol: string;
  toSide: Side;
  midX: number;
  toYOffset?: number;
  cardinality: 'N : 1' | '1 : 1 (UNIQUE)' | 'N : 0..1 (NULL)';
  childMax: 'many' | 'one';
  parentNullable?: boolean;
  onDelete: 'RESTRICT' | 'CASCADE' | 'SET NULL';
  note: string;
}

// Planar 4-column ERD layout (1252 x 748) engineered for zero edge crossings
const CANVAS_W = 1252;
const CANVAS_H = 748;
const NODE_W = 228;
const HEADER_H = 32;
const BODY_PAD = 4;
const ROW_H = 22;

const NODE_POSITIONS: Record<string, { x: number; y: number }> = {
  // Column 1 (Fleet peripherals)
  perawatan: { x: 32, y: 196 },
  kategori_mobil: { x: 32, y: 420 },

  // Column 2 (Primary master entities)
  pelanggan: { x: 340, y: 24 },
  mobil: { x: 340, y: 244 },
  sopir: { x: 340, y: 552 },

  // Column 3 (Core hub + Staff)
  rental: { x: 664, y: 160 },
  petugas: { x: 664, y: 552 },

  // Column 4 (Post-rental settlement entities)
  pembayaran: { x: 992, y: 24 },
  pengembalian: { x: 992, y: 256 },
};

const EDGES: ErdEdge[] = [
  {
    id: 'e1',
    fromTable: 'mobil',
    fromCol: 'id_kategori',
    fromSide: 'left',
    toTable: 'kategori_mobil',
    toCol: 'id_kategori',
    toSide: 'right',
    midX: 300,
    cardinality: 'N : 1',
    childMax: 'many',
    onDelete: 'RESTRICT',
    note: 'Kategori tidak dapat dihapus selama masih ada unit mobil di dalamnya',
  },
  {
    id: 'e2',
    fromTable: 'perawatan',
    fromCol: 'id_mobil',
    fromSide: 'right',
    toTable: 'mobil',
    toCol: 'id_mobil',
    toSide: 'left',
    midX: 300,
    cardinality: 'N : 1',
    childMax: 'many',
    onDelete: 'CASCADE',
    note: 'Jika unit mobil dihapus, seluruh riwayat servisnya ikut terhapus',
  },
  {
    id: 'e3',
    fromTable: 'rental',
    fromCol: 'id_pelanggan',
    fromSide: 'left',
    toTable: 'pelanggan',
    toCol: 'id_pelanggan',
    toSide: 'right',
    midX: 616,
    cardinality: 'N : 1',
    childMax: 'many',
    onDelete: 'RESTRICT',
    note: 'Pelanggan yang pernah menyewa dilindungi agar histori transaksi tetap utuh',
  },
  {
    id: 'e4',
    fromTable: 'rental',
    fromCol: 'id_mobil',
    fromSide: 'left',
    toTable: 'mobil',
    toCol: 'id_mobil',
    toSide: 'right',
    midX: 600,
    cardinality: 'N : 1',
    childMax: 'many',
    onDelete: 'RESTRICT',
    note: 'Unit mobil yang sudah tercatat di rental tidak dapat dihapus langsung',
  },
  {
    id: 'e5',
    fromTable: 'rental',
    fromCol: 'id_petugas',
    fromSide: 'right',
    toTable: 'petugas',
    toCol: 'id_petugas',
    toSide: 'right',
    midX: 918,
    toYOffset: -4,
    cardinality: 'N : 1',
    childMax: 'many',
    onDelete: 'RESTRICT',
    note: 'Petugas pembuat kontrak rental dipertahankan pada catatan transaksi',
  },
  {
    id: 'e6',
    fromTable: 'rental',
    fromCol: 'id_sopir',
    fromSide: 'left',
    toTable: 'sopir',
    toCol: 'id_sopir',
    toSide: 'right',
    midX: 624,
    cardinality: 'N : 0..1 (NULL)',
    childMax: 'many',
    parentNullable: true,
    onDelete: 'SET NULL',
    note: 'NULL berarti lepas kunci — gunakan LEFT JOIN ke sopir agar transaksi tetap tampil',
  },
  {
    id: 'e7',
    fromTable: 'pembayaran',
    fromCol: 'id_rental',
    fromSide: 'left',
    toTable: 'rental',
    toCol: 'id_rental',
    toSide: 'right',
    midX: 948,
    toYOffset: -4,
    cardinality: 'N : 1',
    childMax: 'many',
    onDelete: 'CASCADE',
    note: 'Satu rental dapat memiliki beberapa pembayaran (DP, pelunasan, denda)',
  },
  {
    id: 'e8',
    fromTable: 'pengembalian',
    fromCol: 'id_rental',
    fromSide: 'left',
    toTable: 'rental',
    toCol: 'id_rental',
    toSide: 'right',
    midX: 948,
    toYOffset: 4,
    cardinality: '1 : 1 (UNIQUE)',
    childMax: 'one',
    onDelete: 'CASCADE',
    note: 'Kolom id_rental bersifat UNIQUE sehingga tiap rental maksimal punya satu pengembalian',
  },
  {
    id: 'e9',
    fromTable: 'pengembalian',
    fromCol: 'id_petugas',
    fromSide: 'left',
    toTable: 'petugas',
    toCol: 'id_petugas',
    toSide: 'right',
    midX: 948,
    toYOffset: 4,
    cardinality: 'N : 1',
    childMax: 'many',
    onDelete: 'RESTRICT',
    note: 'Petugas pemeriksa fisik mobil saat pengembalian dapat berbeda dari petugas pemesanan',
  },
];

function compactSqlType(mysqlType: string): string {
  const cleaned = mysqlType.replace(' AUTO_INCREMENT', '');
  if (cleaned.startsWith('ENUM(')) {
    const count = cleaned.split(',').length;
    return `enum(${count})`;
  }
  return cleaned.toLowerCase();
}

function getAnchorPoint(
  tableMap: Record<string, TableMeta>,
  tableName: string,
  colName: string,
  side: Side,
  yOffset = 0
): { x: number; y: number } {
  const pos = NODE_POSITIONS[tableName] ?? { x: 0, y: 0 };
  const table = tableMap[tableName];
  const colIdx = table
    ? Math.max(
        0,
        table.columns.findIndex((c) => c.name === colName)
      )
    : 0;
  const x = side === 'left' ? pos.x : pos.x + NODE_W;
  const y = pos.y + HEADER_H + BODY_PAD + colIdx * ROW_H + ROW_H / 2 + yOffset;
  return { x, y };
}

function buildOrthogonalPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  midX: number
): string {
  const r = 6;
  const dy = y2 - y1;
  if (Math.abs(dy) < 2) {
    return `M ${x1} ${y1} L ${x2} ${y2}`;
  }
  const dirY = dy > 0 ? 1 : -1;
  const dirX1 = midX >= x1 ? 1 : -1;
  const dirX2 = x2 >= midX ? 1 : -1;
  const cr = Math.min(r, Math.abs(dy) / 2, Math.abs(midX - x1) / 2, Math.abs(x2 - midX) / 2);

  if (cr < 2) {
    return `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`;
  }

  return [
    `M ${x1} ${y1}`,
    `L ${midX - dirX1 * cr} ${y1}`,
    `Q ${midX} ${y1} ${midX} ${y1 + dirY * cr}`,
    `L ${midX} ${y2 - dirY * cr}`,
    `Q ${midX} ${y2} ${midX + dirX2 * cr} ${y2}`,
    `L ${x2} ${y2}`,
  ].join(' ');
}

function CrowsFootEnd({
  x,
  y,
  side,
  kind,
  stroke,
  strokeWidth,
}: {
  x: number;
  y: number;
  side: Side;
  kind: 'many' | 'one-optional' | 'one-mandatory';
  stroke: string;
  strokeWidth: number;
}) {
  // Direction moving outward from the node edge into the corridor
  const dir = side === 'left' ? -1 : 1;

  if (kind === 'many') {
    // Standard 0..N crow's foot: 3 prongs touching node edge + small hollow circle
    const forkBaseX = x + dir * 12;
    const circleX = x + dir * 18;
    return (
      <g>
        <line x1={forkBaseX} y1={y} x2={x} y2={y - 6} stroke={stroke} strokeWidth={strokeWidth} />
        <line x1={forkBaseX} y1={y} x2={x} y2={y + 6} stroke={stroke} strokeWidth={strokeWidth} />
        <circle
          cx={circleX}
          cy={y}
          r={3.5}
          fill="rgb(var(--surface))"
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      </g>
    );
  }

  if (kind === 'one-optional') {
    // Standard 0..1: single bar near edge + hollow circle
    const barX = x + dir * 8;
    const circleX = x + dir * 16;
    return (
      <g>
        <line x1={barX} y1={y - 6} x2={barX} y2={y + 6} stroke={stroke} strokeWidth={strokeWidth} />
        <circle
          cx={circleX}
          cy={y}
          r={3.5}
          fill="rgb(var(--surface))"
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      </g>
    );
  }

  // Standard 1 (mandatory one): double vertical bars
  const bar1X = x + dir * 7;
  const bar2X = x + dir * 12;
  return (
    <g>
      <line x1={bar1X} y1={y - 6} x2={bar1X} y2={y + 6} stroke={stroke} strokeWidth={strokeWidth} />
      <line x1={bar2X} y1={y - 6} x2={bar2X} y2={y + 6} stroke={stroke} strokeWidth={strokeWidth} />
    </g>
  );
}

export function MiniErdModal({
  open,
  onOpenChange,
  rowCounts,
  onPeekTable,
}: MiniErdModalProps) {
  const [ruleFilter, setRuleFilter] = useState<RuleFilter>('ALL');
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(0.86);

  const viewportRef = useRef<HTMLDivElement | null>(null);

  const tableMap = useMemo(() => {
    const map: Record<string, TableMeta> = {};
    for (const t of TABLES_METADATA) {
      map[t.name] = t;
    }
    return map;
  }, []);

  const fitCanvasToViewport = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const pad = 32;
    const scaleX = (el.clientWidth - pad) / CANVAS_W;
    const scaleY = (el.clientHeight - pad) / CANVAS_H;
    const next = Math.max(0.55, Math.min(1.05, Math.floor(Math.min(scaleX, scaleY) * 100) / 100));
    setZoom(next);
  }, []);

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(fitCanvasToViewport);
    return () => window.cancelAnimationFrame(raf);
  }, [open, fitCanvasToViewport]);

  const activeEdgeId = hoveredEdgeId ?? selectedEdgeId;

  const visibleEdges = useMemo(
    () => EDGES.filter((e) => ruleFilter === 'ALL' || e.onDelete === ruleFilter),
    [ruleFilter]
  );

  const isEdgeHighlighted = useCallback(
    (edge: ErdEdge) => {
      if (activeEdgeId) return edge.id === activeEdgeId;
      if (selectedTable) {
        return edge.fromTable === selectedTable || edge.toTable === selectedTable;
      }
      return false;
    },
    [activeEdgeId, selectedTable]
  );

  const hasFocus = Boolean(activeEdgeId || selectedTable || ruleFilter !== 'ALL');

  const focusedEdge = useMemo(
    () => EDGES.find((e) => e.id === activeEdgeId) ?? null,
    [activeEdgeId]
  );

  const selectedTableEdges = useMemo(
    () =>
      selectedTable
        ? visibleEdges.filter(
            (e) => e.fromTable === selectedTable || e.toTable === selectedTable
          )
        : [],
    [selectedTable, visibleEdges]
  );

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 flex h-[90vh] w-[96vw] max-w-[1360px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-line-strong bg-surface shadow-2xl focus:outline-none">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-subtle px-5 py-3">
            <div className="flex items-baseline gap-3">
              <Dialog.Title className="text-sm font-medium text-ink">
                Diagram ERD ·{' '}
                <code className="font-mono text-xs text-ink-secondary">rental_mobil</code>
              </Dialog.Title>
              <Dialog.Description className="hidden md:inline text-xs text-ink-muted">
                9 tabel · 9 relasi foreign key · klik tabel atau garis relasi untuk menyorot jalur JOIN
              </Dialog.Description>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* ON DELETE filter */}
              <div className="flex items-center gap-1 rounded-lg border border-line bg-surface-sunken p-1">
                {(['ALL', 'RESTRICT', 'CASCADE', 'SET NULL'] as RuleFilter[]).map((rf) => (
                  <button
                    key={rf}
                    type="button"
                    onClick={() => {
                      setRuleFilter(rf);
                      setSelectedEdgeId(null);
                    }}
                    className={cn(
                      'h-7 rounded px-2.5 font-mono text-xs font-medium transition-colors duration-150 ease-calm',
                      ruleFilter === rf
                        ? 'bg-surface-elevated text-ink ring-1 ring-line'
                        : 'text-ink-muted hover:text-ink'
                    )}
                  >
                    {rf === 'ALL' ? 'Semua (9)' : rf}
                  </button>
                ))}
              </div>

              {/* Zoom controls */}
              <div className="flex items-center gap-1 rounded-lg border border-line bg-surface-sunken p-1">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.1) * 100) / 100))}
                  title="Perkecil"
                  className="flex h-7 w-7 items-center justify-center rounded text-ink-muted hover:bg-surface-elevated hover:text-ink"
                >
                  <Minus className="h-4 w-4 stroke-[1.5]" />
                </button>
                <span className="w-11 text-center font-mono text-xs tabular-nums text-ink-secondary">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(1.25, Math.round((z + 0.1) * 100) / 100))}
                  title="Perbesar"
                  className="flex h-7 w-7 items-center justify-center rounded text-ink-muted hover:bg-surface-elevated hover:text-ink"
                >
                  <Plus className="h-4 w-4 stroke-[1.5]" />
                </button>
                <button
                  type="button"
                  onClick={fitCanvasToViewport}
                  title="Sesuaikan layar"
                  className="flex h-7 w-7 items-center justify-center rounded text-ink-muted hover:bg-surface-elevated hover:text-ink"
                >
                  <Maximize2 className="h-4 w-4 stroke-[1.5]" />
                </button>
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
          </div>

          {/* Standard ERD Interactive Canvas */}
          <div
            ref={viewportRef}
            onClick={() => {
              setSelectedTable(null);
              setSelectedEdgeId(null);
            }}
            className="relative flex-1 overflow-auto bg-surface-sunken"
            style={{
              backgroundImage:
                'radial-gradient(circle, rgb(var(--line-strong) / 0.45) 1px, transparent 1px)',
              backgroundSize: '20px 20px',
            }}
          >
            <div className="flex min-h-full min-w-full items-center justify-center p-4">
              <div
                style={{
                  width: CANVAS_W * zoom,
                  height: CANVAS_H * zoom,
                }}
                className="relative shrink-0"
              >
                <div
                  style={{
                    width: CANVAS_W,
                    height: CANVAS_H,
                    transform: `scale(${zoom})`,
                    transformOrigin: 'top left',
                  }}
                  className="relative"
                >
                  {/* SVG Orthogonal Crow's Foot Connectors Layer */}
                  <svg
                    width={CANVAS_W}
                    height={CANVAS_H}
                    viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
                    className="pointer-events-none absolute inset-0"
                  >
                    {EDGES.map((edge) => {
                      const matchesFilter =
                        ruleFilter === 'ALL' || edge.onDelete === ruleFilter;
                      const highlighted = matchesFilter && isEdgeHighlighted(edge);
                      const dimmed =
                        !matchesFilter ||
                        (Boolean(activeEdgeId || selectedTable) && !highlighted);

                      const from = getAnchorPoint(
                        tableMap,
                        edge.fromTable,
                        edge.fromCol,
                        edge.fromSide
                      );
                      const to = getAnchorPoint(
                        tableMap,
                        edge.toTable,
                        edge.toCol,
                        edge.toSide,
                        edge.toYOffset ?? 0
                      );

                      const pathD = buildOrthogonalPath(
                        from.x,
                        from.y,
                        to.x,
                        to.y,
                        edge.midX
                      );

                      const stroke = highlighted
                        ? 'rgb(var(--accent))'
                        : 'rgb(var(--ink-muted))';
                      const strokeWidth = highlighted ? 2 : 1.25;
                      const opacity = !matchesFilter ? 0.12 : dimmed ? 0.28 : 0.85;

                      return (
                        <g key={edge.id} style={{ opacity }}>
                          {/* Wide invisible hit target for easy hover/click */}
                          <path
                            d={pathD}
                            fill="none"
                            stroke="transparent"
                            strokeWidth={14}
                            className="pointer-events-auto cursor-pointer"
                            onMouseEnter={() => setHoveredEdgeId(edge.id)}
                            onMouseLeave={() => setHoveredEdgeId(null)}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTable(null);
                              setSelectedEdgeId((prev) =>
                                prev === edge.id ? null : edge.id
                              );
                            }}
                          />
                          {/* Visible orthogonal relation path */}
                          <path
                            d={pathD}
                            fill="none"
                            stroke={stroke}
                            strokeWidth={strokeWidth}
                            strokeDasharray={edge.parentNullable ? '5 4' : undefined}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          {/* Child end (FK side) */}
                          <CrowsFootEnd
                            x={from.x}
                            y={from.y}
                            side={edge.fromSide}
                            kind={edge.childMax === 'many' ? 'many' : 'one-optional'}
                            stroke={stroke}
                            strokeWidth={strokeWidth}
                          />
                          {/* Parent end (PK side) */}
                          <CrowsFootEnd
                            x={to.x}
                            y={to.y}
                            side={edge.toSide}
                            kind={edge.parentNullable ? 'one-optional' : 'one-mandatory'}
                            stroke={stroke}
                            strokeWidth={strokeWidth}
                          />
                        </g>
                      );
                    })}
                  </svg>

                  {/* Standard Database Entity Boxes */}
                  {TABLES_METADATA.map((table) => {
                    const pos = NODE_POSITIONS[table.name] ?? { x: 0, y: 0 };
                    const isSelected = selectedTable === table.name;
                    const isConnectedByTable =
                      selectedTable !== null &&
                      visibleEdges.some(
                        (e) =>
                          (e.fromTable === selectedTable && e.toTable === table.name) ||
                          (e.toTable === selectedTable && e.fromTable === table.name)
                      );
                    const isConnectedByEdge =
                      focusedEdge !== null &&
                      (focusedEdge.fromTable === table.name ||
                        focusedEdge.toTable === table.name);
                    const isMatchedByFilter =
                      ruleFilter === 'ALL' ||
                      visibleEdges.some(
                        (e) => e.fromTable === table.name || e.toTable === table.name
                      );

                    const isHighlighted =
                      isSelected || isConnectedByEdge;
                    const isDimmed =
                      !isMatchedByFilter ||
                      (Boolean(selectedTable) && !isSelected && !isConnectedByTable) ||
                      (Boolean(focusedEdge) && !isConnectedByEdge);

                    return (
                      <div
                        key={table.name}
                        role="button"
                        tabIndex={0}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedEdgeId(null);
                          setSelectedTable((prev) =>
                            prev === table.name ? null : table.name
                          );
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedEdgeId(null);
                            setSelectedTable((prev) =>
                              prev === table.name ? null : table.name
                            );
                          }
                        }}
                        style={{
                          left: pos.x,
                          top: pos.y,
                          width: NODE_W,
                        }}
                        className={cn(
                          'absolute cursor-pointer overflow-hidden rounded-lg border bg-surface transition-[border-color,opacity,background-color] duration-150 ease-calm select-none',
                          isHighlighted
                            ? 'border-accent shadow-sm'
                            : isConnectedByTable
                            ? 'border-line-strong'
                            : 'border-line hover:border-line-strong',
                          isDimmed && 'opacity-45 hover:opacity-100'
                        )}
                      >
                        {/* Entity Table Header */}
                        <div
                          style={{ height: HEADER_H }}
                          className={cn(
                            'flex items-center justify-between gap-2 border-b border-line px-2.5',
                            isHighlighted ? 'bg-surface-elevated' : 'bg-surface-subtle'
                          )}
                        >
                          <span className="truncate font-mono text-xs font-medium text-ink">
                            {table.name}
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            <span className="font-mono text-xs tabular-nums text-ink-muted">
                              {rowCounts[table.name] ?? 0}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenChange(false);
                                onPeekTable(table.name);
                              }}
                              title={`Intip 5 baris ${table.name}`}
                              className="rounded p-0.5 text-ink-muted hover:bg-surface-sunken hover:text-ink"
                            >
                              <Eye className="h-3.5 w-3.5 stroke-[1.5]" />
                            </button>
                          </div>
                        </div>

                        {/* Entity Columns */}
                        <div style={{ paddingTop: BODY_PAD, paddingBottom: BODY_PAD }}>
                          {table.columns.map((col) => {
                            const isEdgeCol =
                              focusedEdge !== null &&
                              ((focusedEdge.fromTable === table.name &&
                                focusedEdge.fromCol === col.name) ||
                                (focusedEdge.toTable === table.name &&
                                  focusedEdge.toCol === col.name));

                            const keyTag = col.isPk
                              ? 'PK'
                              : col.fk
                              ? 'FK'
                              : col.isUnique
                              ? 'UQ'
                              : '';

                            return (
                              <div
                                key={col.name}
                                style={{ height: ROW_H }}
                                className={cn(
                                  'flex items-center justify-between gap-2 px-2.5 font-mono text-[11px]',
                                  isEdgeCol && 'bg-accent-soft/60'
                                )}
                              >
                                <div className="flex min-w-0 items-center gap-1.5">
                                  <span
                                    className={cn(
                                      'w-5 shrink-0 text-[10px] font-medium',
                                      col.isPk
                                        ? 'text-accent-ink'
                                        : col.fk
                                        ? 'text-ink-secondary'
                                        : 'text-ink-muted'
                                    )}
                                  >
                                    {keyTag}
                                  </span>
                                  <span
                                    className={cn(
                                      'truncate',
                                      col.isPk || col.fk
                                        ? 'font-medium text-ink'
                                        : 'text-ink-secondary'
                                    )}
                                  >
                                    {col.name}
                                  </span>
                                </div>
                                <span className="shrink-0 text-[10px] text-ink-muted">
                                  {col.isNullable && col.fk
                                    ? 'null'
                                    : compactSqlType(col.mysqlType)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Inspector & Standard Crow's Foot Legend */}
          <div className="flex h-10 shrink-0 items-center justify-between gap-4 border-t border-line bg-surface-subtle px-5 text-xs">
            {focusedEdge ? (
              <div className="flex min-w-0 flex-1 items-center gap-3 overflow-hidden">
                <span className="shrink-0 font-mono font-medium text-ink">
                  {focusedEdge.fromTable}.{focusedEdge.fromCol} → {focusedEdge.toTable}.
                  {focusedEdge.toCol}
                </span>
                <span className="shrink-0 font-mono text-accent-ink">
                  {focusedEdge.cardinality}
                </span>
                <span className="shrink-0 font-mono text-ink-secondary">
                  ON DELETE {focusedEdge.onDelete}
                </span>
                <span className="truncate text-ink-muted">{focusedEdge.note}</span>
              </div>
            ) : selectedTable ? (
              <div className="flex min-w-0 flex-1 items-center gap-3 overflow-hidden">
                <span className="shrink-0 font-mono font-medium text-ink">{selectedTable}</span>
                <span className="shrink-0 text-ink-secondary">
                  {selectedTableEdges.length} relasi:
                </span>
                <span className="truncate font-mono text-ink-muted">
                  {selectedTableEdges
                    .map((e) =>
                      e.fromTable === selectedTable
                        ? `${e.fromCol} → ${e.toTable}`
                        : `${e.fromTable}.${e.fromCol} → ${selectedTable}`
                    )
                    .join(' · ')}
                </span>
              </div>
            ) : (
              <div className="flex min-w-0 flex-1 items-center gap-5 overflow-x-auto whitespace-nowrap text-ink-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="font-mono font-medium text-accent-ink">PK</span>
                  <span>Primary key</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="font-mono font-medium text-ink-secondary">FK</span>
                  <span>Foreign key</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="font-mono text-ink-secondary">||</span>
                  <span>Tepat satu (1)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="font-mono text-ink-secondary">o|</span>
                  <span>Nol atau satu (0..1)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="font-mono text-ink-secondary">o&lt;</span>
                  <span>Nol atau banyak (0..N)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-4 border-t border-dashed border-ink-muted" />
                  <span>Nullable FK (LEFT JOIN)</span>
                </span>
              </div>
            )}

            {hasFocus && (
              <button
                type="button"
                onClick={() => {
                  setRuleFilter('ALL');
                  setSelectedTable(null);
                  setSelectedEdgeId(null);
                }}
                className="shrink-0 font-medium text-ink-secondary hover:text-ink"
              >
                Reset sorotan
              </button>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

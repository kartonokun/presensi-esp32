import React from 'react';

/**
 * Skeleton UI primitives — Neobrutalism-themed shimmer blocks.
 *
 * Usage:
 *   <Skeleton className="h-6 w-32" />           — generic block
 *   <Skeleton.StatCard />                        — dashboard stat card
 *   <Skeleton.TableRow cols={7} />               — table body row
 *   <Skeleton.DeviceCard />                      — device grid card
 *   <Skeleton.FeedItem />                        — live-feed row
 *   <Skeleton.Text lines={3} />                  — paragraph lines
 */

function Skeleton({ className = '', style = {} }) {
  return (
    <div className={`skeleton ${className}`} style={style} aria-hidden="true" />
  );
}

/* ── Stat card (Dashboard) ───────────────────────────────── */
Skeleton.StatCard = function StatCardSkeleton() {
  return (
    <div className="border-[2.5px] border-black rounded-lg shadow-[5px_5px_0_#0d0d0d] p-6 bg-white flex items-start justify-between gap-4">
      <div className="flex-1 space-y-2.5">
        <Skeleton className="h-2.5 w-24" />
        <Skeleton className="h-9 w-16" />
        <Skeleton className="h-2.5 w-32" />
      </div>
      <Skeleton className="w-12 h-12 rounded-lg flex-shrink-0" />
    </div>
  );
};

/* ── Table row ───────────────────────────────────────────── */
Skeleton.TableRow = function TableRowSkeleton({ cols = 5 }) {
  const widths = ['w-8', 'w-32', 'w-20', 'w-16', 'w-24', 'w-20', 'w-16'];
  return (
    <tr className="border-b-2 border-black">
      {Array.from({ length: cols }).map((_, i) => (
        <td key={i} className="px-4 py-3.5">
          <Skeleton className={`h-4 ${widths[i % widths.length]}`} />
        </td>
      ))}
    </tr>
  );
};

Skeleton.Table = function TableSkeleton({ cols = 5, rows = 5 }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton.TableRow key={i} cols={cols} />
      ))}
    </>
  );
};

/* ── Device card (Devices page) ─────────────────────────── */
Skeleton.DeviceCard = function DeviceCardSkeleton() {
  return (
    <div className="nb-card bg-white overflow-hidden">
      <div className="p-6 border-b-[2.5px] border-black bg-[#f4f4f5] flex justify-between">
        <Skeleton className="w-12 h-12 rounded-xl" />
        <Skeleton className="h-6 w-14 rounded-md" />
      </div>
      <div className="p-6 space-y-4">
        <div className="space-y-2">
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-3.5 w-1/2" />
        </div>
        <div className="bg-[#f4f4f5] border-[2px] border-black rounded-lg p-3 space-y-2">
          <Skeleton className="h-2.5 w-24" />
          <Skeleton className="h-3.5 w-full" />
        </div>
        <Skeleton className="h-9 w-full rounded-md" />
      </div>
    </div>
  );
};

/* ── Live-feed row ───────────────────────────────────────── */
Skeleton.FeedItem = function FeedItemSkeleton() {
  return (
    <div className="flex items-center gap-3.5 p-3.5 bg-white border-[2.5px] border-black rounded-lg shadow-[3px_3px_0_#000]">
      <Skeleton className="w-11 h-11 rounded-md flex-shrink-0" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-3.5 w-36" />
        <Skeleton className="h-3 w-24" />
      </div>
      <div className="space-y-1.5 flex-shrink-0 items-end flex flex-col">
        <Skeleton className="h-5 w-16 rounded-md" />
        <Skeleton className="h-5 w-14 rounded-md" />
      </div>
    </div>
  );
};

/* ── Settings form field ─────────────────────────────────── */
Skeleton.Field = function FieldSkeleton() {
  return (
    <div className="space-y-2">
      <Skeleton className="h-2.5 w-28" />
      <Skeleton className="h-[44px] w-full" />
    </div>
  );
};

/* ── Multi-line text paragraph ───────────────────────────── */
Skeleton.Text = function TextSkeleton({ lines = 3 }) {
  const lineWidths = ['w-full', 'w-5/6', 'w-4/5', 'w-3/4', 'w-2/3'];
  return (
    <div className="space-y-2">
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} className={`h-3.5 ${lineWidths[i % lineWidths.length]}`} />
      ))}
    </div>
  );
};

export default Skeleton;

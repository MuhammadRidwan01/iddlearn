'use client';

import dynamic from 'next/dynamic';

const StudioWorkspace = dynamic(() => import('@/components/StudioWorkspace'), {
  ssr: false,
  loading: () => (
    <div className="flex h-screen w-screen flex-col bg-surface text-ink">
      <div className="flex h-12 items-center justify-between border-b border-line bg-surface-subtle px-4">
        <div className="flex items-center gap-3">
          <div className="h-4 w-24 rounded bg-surface-sunken" />
          <div className="h-4 w-20 rounded bg-surface-sunken" />
        </div>
        <div className="h-8 w-52 rounded-lg bg-surface-sunken" />
        <div className="h-8 w-36 rounded-lg bg-surface-sunken" />
      </div>
      <div className="flex flex-1 overflow-hidden">
        <div className="w-[280px] border-r border-line bg-surface-sunken p-4 space-y-3">
          <div className="h-8 rounded-lg bg-surface" />
          <div className="h-12 rounded-lg bg-surface" />
          <div className="h-12 rounded-lg bg-surface" />
          <div className="h-12 rounded-lg bg-surface" />
        </div>
        <div className="flex-1 p-6 space-y-4">
          <div className="h-24 rounded-lg bg-surface-subtle" />
          <div className="h-64 rounded-lg bg-surface-subtle" />
        </div>
      </div>
    </div>
  ),
});

export default function HomePage() {
  return <StudioWorkspace />;
}

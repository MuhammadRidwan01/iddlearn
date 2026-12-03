'use client';

import React from 'react';
import { splitInlineCode } from '@/lib/format';

export function FormattedText({
  text,
  className = '',
}: {
  text: string;
  className?: string;
}) {
  const lines = text.split('\n');
  return (
    <div className={className}>
      {lines.map((line, lineIdx) => {
        const isBullet = line.trim().startsWith('- ');
        const content = isBullet ? line.trim().slice(2) : line;
        const segments = splitInlineCode(content);

        if (isBullet) {
          return (
            <div key={lineIdx} className="mt-1 flex items-start gap-2 pl-1">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-ink-muted" />
              <span>
                {segments.map((seg, i) =>
                  seg.type === 'code' ? (
                    <code
                      key={i}
                      className="rounded bg-surface-sunken px-1 py-0.5 font-mono text-xs font-normal text-ink"
                    >
                      {seg.value}
                    </code>
                  ) : seg.type === 'bold' ? (
                    <strong key={i} className="font-medium text-ink">
                      {seg.value}
                    </strong>
                  ) : (
                    <React.Fragment key={i}>{seg.value}</React.Fragment>
                  )
                )}
              </span>
            </div>
          );
        }

        return (
          <p key={lineIdx} className={lineIdx > 0 ? 'mt-2' : ''}>
            {segments.map((seg, i) =>
              seg.type === 'code' ? (
                <code
                  key={i}
                  className="rounded bg-surface-sunken px-1 py-0.5 font-mono text-xs font-normal text-ink"
                >
                  {seg.value}
                </code>
              ) : seg.type === 'bold' ? (
                <strong key={i} className="font-medium text-ink">
                  {seg.value}
                </strong>
              ) : (
                <React.Fragment key={i}>{seg.value}</React.Fragment>
              )
            )}
          </p>
        );
      })}
    </div>
  );
}

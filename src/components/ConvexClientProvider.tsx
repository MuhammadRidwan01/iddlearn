'use client';

import React, { createContext, useContext, useMemo } from 'react';
import { ConvexProvider, ConvexReactClient } from 'convex/react';

interface ConvexStatusValue {
  configured: boolean;
  url: string | null;
}

const ConvexStatusContext = createContext<ConvexStatusValue>({
  configured: false,
  url: null,
});

export function useConvexStatus(): ConvexStatusValue {
  return useContext(ConvexStatusContext);
}

export function ConvexClientProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const convexUrl = (process.env.NEXT_PUBLIC_CONVEX_URL ?? '').trim() || null;

  const client = useMemo(() => {
    if (!convexUrl) return null;
    return new ConvexReactClient(convexUrl);
  }, [convexUrl]);

  const status = useMemo<ConvexStatusValue>(
    () => ({
      configured: Boolean(client),
      url: convexUrl,
    }),
    [client, convexUrl]
  );

  if (!client) {
    return (
      <ConvexStatusContext.Provider value={status}>
        {children}
      </ConvexStatusContext.Provider>
    );
  }

  return (
    <ConvexStatusContext.Provider value={status}>
      <ConvexProvider client={client}>{children}</ConvexProvider>
    </ConvexStatusContext.Provider>
  );
}

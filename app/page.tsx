'use client';

import { useEffect, useState } from 'react';
import { MondayContext } from '@/types';
import PostList from '@/components/PostList';
import ComposerForm from '@/components/ComposerForm';

declare global {
  interface Window {
    monday: {
      listen: (event: string, callback: (res: { data: unknown }) => void) => void;
      setToken: (token: string) => void;
    };
  }
}

export default function BoardPage() {
  const [mondayContext, setMondayContext] = useState<MondayContext | null>(null);
  const [sdkReady, setSdkReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    function initMonday() {
      if (typeof window === 'undefined') return;

      const monday = window.monday;
      if (!monday || typeof monday.listen !== 'function') {
        // SDK not yet available — retry
        const timer = setTimeout(initMonday, 100);
        return () => clearTimeout(timer);
      }

      monday.listen('context', (res: { data: unknown }) => {
        if (cancelled) return;

        const raw = res.data as Record<string, unknown>;

        const boardId =
          typeof raw?.boardId === 'number'
            ? String(raw.boardId)
            : typeof raw?.boardId === 'string'
            ? raw.boardId
            : null;

        const userId =
          typeof raw?.user === 'object' && raw?.user !== null
            ? String((raw.user as Record<string, unknown>).id ?? '')
            : typeof raw?.userId === 'number'
            ? String(raw.userId)
            : typeof raw?.userId === 'string'
            ? raw.userId
            : null;

        const userName =
          typeof raw?.user === 'object' && raw?.user !== null
            ? String((raw.user as Record<string, unknown>).name ?? '')
            : null;

        const account =
          typeof raw?.account === 'object' && raw?.account !== null
            ? (raw.account as Record<string, unknown>)
            : null;

        const token =
          typeof raw?.sessionToken === 'string' ? raw.sessionToken : null;

        if (!boardId || !userId) {
          setError('Could not retrieve board or user context from Monday.com.');
          setSdkReady(true);
          return;
        }

        const ctx: MondayContext = {
          boardId,
          userId,
          userName: userName ?? userId,
          accountId: account ? String(account.id ?? '') : '',
          sessionToken: token ?? '',
        };

        setMondayContext(ctx);
        setSdkReady(true);
      });
    }

    const cleanup = initMonday();

    return () => {
      cancelled = true;
      if (typeof cleanup === 'function') cleanup();
    };
  }, []);

  if (!sdkReady) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-50">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-gray-500 font-medium">Loading BoardPulse…</p>
        </div>
      </div>
    );
  }

  if (error || !mondayContext) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-50">
        <div className="max-w-sm w-full mx-4 bg-white rounded-xl shadow-sm border border-red-100 p-6 text-center">
          <div className="w-10 h-10 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-3">
            <svg
              className="w-5 h-5 text-red-500"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
              />
            </svg>
          </div>
          <h2 className="text-base font-semibold text-gray-800 mb-1">Context Unavailable</h2>
          <p className="text-sm text-gray-500">
            {error ?? 'Unable to load Monday.com context. Please reload the app inside a board view.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-gray-50">
      {/* Header */}
      <header className="sticky top-0 z-10 bg-white border-b border-gray-200 px-5 py-3 flex items-center gap-3 shadow-sm">
        <div className="w-7 h-7 bg-blue-600 rounded-lg flex items-center justify-center flex-shrink-0">
          <svg
            className="w-4 h-4 text-white"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M8 10h.01M12 10h.01M16 10h.01M21 16c0 1.1-.9 2-2 2H7l-4 4V6a2 2 0 012-2h14a2 2 0 012 2v10z"
            />
          </svg>
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="text-sm font-semibold text-gray-900 leading-tight">BoardPulse</h1>
          <p className="text-xs text-gray-400 truncate">Board #{mondayContext.boardId}</p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <div className="w-6 h-6 rounded-full bg-blue-100 flex items-center justify-center">
            <span className="text-xs font-semibold text-blue-700">
              {mondayContext.userName.charAt(0).toUpperCase()}
            </span>
          </div>
          <span className="text-xs text-gray-500 max-w-[120px] truncate">{mondayContext.userName}</span>
        </div>
      </header>

      {/* Composer */}
      <div className="px-4 pt-4 pb-2">
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-4 pt-3 pb-1">
            <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
              New Discussion
            </h2>
          </div>
          <ComposerForm
            boardId={mondayContext.boardId}
            authorId={mondayContext.userId}
            authorName={mondayContext.userName}
            sessionToken={mondayContext.sessionToken}
            mode="post"
          />
        </div>
      </div>

      {/* Post list */}
      <main className="flex-1 px-4 pb-6 pt-2 overflow-y-auto">
        <PostList
          boardId={mondayContext.boardId}
          currentUserId={mondayContext.userId}
          currentUserName={mondayContext.userName}
          sessionToken={mondayContext.sessionToken}
        />
      </main>
    </div>
  );
}
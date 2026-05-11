'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { createBrowserClient } from '@/lib/supabase';
import { Post, MondayContext } from '@/types';
import PostCard from '@/components/PostCard';
import ComposerForm from '@/components/ComposerForm';
import type { RealtimeChannel } from '@supabase/supabase-js';

interface PostListProps {
  boardId: string;
  mondayContext: MondayContext;
}

export default function PostList({ boardId, mondayContext }: PostListProps) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [optimisticIds, setOptimisticIds] = useState<Set<string>>(new Set());
  const channelRef = useRef<RealtimeChannel | null>(null);
  const supabase = createBrowserClient();

  const fetchPosts = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch(`/api/posts?boardId=${encodeURIComponent(boardId)}`, {
        headers: {
          'x-monday-token': mondayContext.token ?? '',
        },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error ?? `Failed to fetch posts (${res.status})`);
      }
      const data: Post[] = await res.json();
      setPosts(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unknown error fetching posts');
    } finally {
      setLoading(false);
    }
  }, [boardId, mondayContext.token]);

  useEffect(() => {
    fetchPosts();
  }, [fetchPosts]);

  useEffect(() => {
    if (!boardId) return;

    const channel = supabase
      .channel(`posts:board_id=eq.${boardId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'posts',
          filter: `board_id=eq.${boardId}`,
        },
        (payload) => {
          const newPost = payload.new as Post;
          setPosts((prev) => {
            const alreadyExists = prev.some((p) => p.id === newPost.id);
            if (alreadyExists) return prev;
            return [newPost, ...prev];
          });
          setOptimisticIds((prev) => {
            if (prev.has(newPost.id)) {
              const next = new Set(prev);
              next.delete(newPost.id);
              return next;
            }
            return prev;
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'posts',
          filter: `board_id=eq.${boardId}`,
        },
        (payload) => {
          const deletedId = (payload.old as Partial<Post>).id;
          if (deletedId) {
            setPosts((prev) => prev.filter((p) => p.id !== deletedId));
          }
        }
      )
      .subscribe();

    channelRef.current = channel;

    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [boardId, supabase]);

  const handleNewPost = useCallback(
    async (title: string, body: string): Promise<void> => {
      const optimisticId = `optimistic-${Date.now()}-${Math.random()}`;
      const optimisticPost: Post = {
        id: optimisticId,
        board_id: boardId,
        title,
        body,
        author_id: mondayContext.userId ?? '',
        author_name: mondayContext.userName ?? 'You',
        created_at: new Date().toISOString(),
        reply_count: 0,
      };

      setOptimisticIds((prev) => new Set(prev).add(optimisticId));
      setPosts((prev) => [optimisticPost, ...prev]);

      try {
        const res = await fetch('/api/posts', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-monday-token': mondayContext.token ?? '',
          },
          body: JSON.stringify({ boardId, title, body }),
        });

        if (!res.ok) {
          const errorBody = await res.json().catch(() => ({}));
          throw new Error(errorBody?.error ?? `Failed to create post (${res.status})`);
        }

        const created: Post = await res.json();

        setPosts((prev) =>
          prev.map((p) => (p.id === optimisticId ? created : p))
        );
        setOptimisticIds((prev) => {
          const next = new Set(prev);
          next.delete(optimisticId);
          return next;
        });
      } catch (err: unknown) {
        setPosts((prev) => prev.filter((p) => p.id !== optimisticId));
        setOptimisticIds((prev) => {
          const next = new Set(prev);
          next.delete(optimisticId);
          return next;
        });
        setError(err instanceof Error ? err.message : 'Failed to create post');
      }
    },
    [boardId, mondayContext]
  );

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex-shrink-0 border-b border-gray-200 bg-white px-4 py-4">
        <h2 className="text-lg font-semibold text-gray-900 mb-3">Board Discussion</h2>
        <ComposerForm
          boardId={boardId}
          mondayContext={mondayContext}
          onSubmit={handleNewPost}
          placeholder="Start a new discussion…"
          showTitleField
        />
      </div>

      {error && (
        <div className="flex-shrink-0 mx-4 mt-3 rounded-md bg-red-50 border border-red-200 px-4 py-3">
          <div className="flex items-center gap-2">
            <svg
              className="h-4 w-4 text-red-500 flex-shrink-0"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.28 7.22a.75.75 0 00-1.06 1.06L8.94 10l-1.72 1.72a.75.75 0 101.06 1.06L10 11.06l1.72 1.72a.75.75 0 101.06-1.06L11.06 10l1.72-1.72a.75.75 0 00-1.06-1.06L10 8.94 8.28 7.22z"
                clipRule="evenodd"
              />
            </svg>
            <p className="text-sm text-red-700">{error}</p>
            <button
              type="button"
              onClick={() => setError(null)}
              className="ml-auto text-red-400 hover:text-red-600 transition-colors focus:outline-none focus:ring-2 focus:ring-red-400 rounded"
              aria-label="Dismiss error"
            >
              <svg
                className="h-4 w-4"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
              </svg>
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto min-h-0">
        {loading ? (
          <div className="flex flex-col gap-4 px-4 py-6">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm animate-pulse"
              >
                <div className="flex items-center gap-3 mb-3">
                  <div className="h-8 w-8 rounded-full bg-gray-200" />
                  <div className="flex flex-col gap-1 flex-1">
                    <div className="h-3 w-32 rounded bg-gray-200" />
                    <div className="h-2 w-20 rounded bg-gray-100" />
                  </div>
                </div>
                <div className="h-4 w-3/4 rounded bg-gray-200 mb-2" />
                <div className="h-3 w-full rounded bg-gray-100 mb-1" />
                <div className="h-3 w-5/6 rounded bg-gray-100" />
              </div>
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full px-6 py-16 text-center">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-indigo-50">
              <svg
                className="h-8 w-8 text-indigo-400"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.5}
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M8.625 9.75a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375m-13.5 3.01c0 1.6 1.123 2.994 2.707 3.227 1.087.16 2.185.283 3.293.369V21l4.184-4.183a1.14 1.14 0 01.778-.332 48.294 48.294 0 005.83-.498c1.585-.233 2.708-1.626 2.708-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z"
                />
              </svg>
            </div>
            <h3 className="text-base font-semibold text-gray-800 mb-1">No discussions yet</h3>
            <p className="text-sm text-gray-500 max-w-xs">
              Be the first to start a board-level discussion. Your team will be notified.
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-3 px-4 py-4" role="list">
            {posts.map((post) => (
              <li key={post.id} role="listitem">
                <div
                  className={
                    optimisticIds.has(post.id)
                      ? 'opacity-60 pointer-events-none transition-opacity duration-300'
                      : 'transition-opacity duration-300'
                  }
                >
                  {optimisticIds.has(post.id) && (
                    <div className="flex items-center gap-1.5 mb-1 px-1">
                      <svg
                        className="h-3 w-3 animate-spin text-indigo-400"
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                        />
                        <path
                          className="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                        />
                      </svg>
                      <span className="text-xs text-indigo-400 font-medium">Posting…</span>
                    </div>
                  )}
                  <PostCard
                    post={post}
                    mondayContext={mondayContext}
                    boardId={boardId}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
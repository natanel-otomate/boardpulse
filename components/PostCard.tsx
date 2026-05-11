'use client'

import { useState } from 'react'
import type { Post, Reply } from '@/types'
import ComposerForm from '@/components/ComposerForm'

interface PostCardProps {
  post: Post
  currentUserId: string
  currentUserName: string
  boardId: string
}

function formatTimestamp(isoString: string): string {
  const date = new Date(isoString)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffSeconds = Math.floor(diffMs / 1000)
  const diffMinutes = Math.floor(diffSeconds / 60)
  const diffHours = Math.floor(diffMinutes / 60)
  const diffDays = Math.floor(diffHours / 24)

  if (diffSeconds < 60) return 'just now'
  if (diffMinutes < 60) return `${diffMinutes}m ago`
  if (diffHours < 24) return `${diffHours}h ago`
  if (diffDays < 7) return `${diffDays}d ago`

  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  })
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

function getAvatarColor(name: string): string {
  const colors = [
    'bg-violet-500',
    'bg-blue-500',
    'bg-emerald-500',
    'bg-amber-500',
    'bg-rose-500',
    'bg-cyan-500',
    'bg-fuchsia-500',
    'bg-indigo-500',
  ]
  let hash = 0
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash)
  }
  return colors[Math.abs(hash) % colors.length]
}

export default function PostCard({
  post,
  currentUserId,
  currentUserName,
  boardId,
}: PostCardProps) {
  const [showReplies, setShowReplies] = useState(false)
  const [replies, setReplies] = useState<Reply[]>([])
  const [loadingReplies, setLoadingReplies] = useState(false)
  const [repliesError, setRepliesError] = useState<string | null>(null)
  const [replyCount, setReplyCount] = useState(post.reply_count ?? 0)

  async function fetchReplies() {
    setLoadingReplies(true)
    setRepliesError(null)
    try {
      const res = await fetch(`/api/replies?postId=${post.id}`, {
        headers: {
          'x-monday-token': window.__mondayToken ?? '',
        },
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error ?? `Failed to load replies (${res.status})`)
      }
      const data: Reply[] = await res.json()
      setReplies(data)
    } catch (err) {
      setRepliesError(err instanceof Error ? err.message : 'Failed to load replies')
    } finally {
      setLoadingReplies(false)
    }
  }

  function handleToggleReplies() {
    if (!showReplies && replies.length === 0) {
      fetchReplies()
    }
    setShowReplies((prev) => !prev)
  }

  function handleReplyAdded(newReply: Reply) {
    setReplies((prev) => [...prev, newReply])
    setReplyCount((prev) => prev + 1)
  }

  const avatarColor = getAvatarColor(post.author_name)
  const initials = getInitials(post.author_name)

  return (
    <article className="bg-white rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition-shadow duration-200 overflow-hidden">
      {/* Post Header */}
      <div className="px-5 pt-5 pb-3">
        <div className="flex items-start gap-3">
          {/* Avatar */}
          <div
            className={`flex-shrink-0 w-9 h-9 rounded-full ${avatarColor} flex items-center justify-center text-white text-xs font-semibold select-none`}
          >
            {initials}
          </div>

          {/* Author + timestamp */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold text-gray-900 truncate">
                {post.author_name}
              </span>
              <span className="text-xs text-gray-400 flex-shrink-0">
                {formatTimestamp(post.created_at)}
              </span>
            </div>

            {/* Title */}
            {post.title && (
              <h3 className="mt-1 text-base font-semibold text-gray-900 leading-snug">
                {post.title}
              </h3>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="mt-3 text-sm text-gray-700 leading-relaxed whitespace-pre-wrap break-words">
          {post.body}
        </div>
      </div>

      {/* Footer actions */}
      <div className="px-5 py-3 border-t border-gray-100 flex items-center gap-3">
        <button
          onClick={handleToggleReplies}
          className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-indigo-600 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1 rounded"
          aria-expanded={showReplies}
          aria-controls={`replies-${post.id}`}
        >
          {/* Chat bubble icon */}
          <svg
            className="w-4 h-4 flex-shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 01-2.555-.337A5.972 5.972 0 015.41 20.97a5.969 5.969 0 01-.474-.065 4.48 4.48 0 00.978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25z"
            />
          </svg>

          <span>
            {replyCount === 0
              ? 'Reply'
              : replyCount === 1
              ? '1 reply'
              : `${replyCount} replies`}
          </span>

          {/* Inline reply count badge */}
          {replyCount > 0 && (
            <span className="ml-0.5 inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1 rounded-full bg-indigo-100 text-indigo-700 text-xs font-medium">
              {replyCount}
            </span>
          )}
        </button>
      </div>

      {/* Reply thread panel */}
      {showReplies && (
        <div
          id={`replies-${post.id}`}
          className="border-t border-gray-100 bg-gray-50"
        >
          {/* Loading state */}
          {loadingReplies && (
            <div className="flex items-center justify-center py-6 gap-2 text-sm text-gray-400">
              <svg
                className="w-4 h-4 animate-spin text-indigo-400"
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
                  d="M4 12a8 8 0 018-8v8H4z"
                />
              </svg>
              <span>Loading replies…</span>
            </div>
          )}

          {/* Error state */}
          {repliesError && !loadingReplies && (
            <div className="mx-4 my-4 flex items-center gap-2 rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
              <svg
                className="w-4 h-4 flex-shrink-0 text-red-500"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
                />
              </svg>
              <span>{repliesError}</span>
              <button
                onClick={fetchReplies}
                className="ml-auto text-xs font-medium text-red-600 hover:text-red-800 underline focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 rounded"
              >
                Retry
              </button>
            </div>
          )}

          {/* Reply list */}
          {!loadingReplies && !repliesError && (
            <div className="divide-y divide-gray-100">
              {replies.length === 0 ? (
                <p className="px-5 py-4 text-sm text-gray-400 italic">
                  No replies yet. Be the first to respond.
                </p>
              ) : (
                replies.map((reply) => (
                  <ReplyItem key={reply.id} reply={reply} />
                ))
              )}
            </div>
          )}

          {/* Reply composer */}
          {!loadingReplies && (
            <div className="px-4 pb-4 pt-3">
              <ComposerForm
                mode="reply"
                postId={post.id}
                boardId={boardId}
                authorId={currentUserId}
                authorName={currentUserName}
                onSuccess={handleReplyAdded}
                placeholder="Write a reply…"
              />
            </div>
          )}
        </div>
      )}
    </article>
  )
}

interface ReplyItemProps {
  reply: Reply
}

function ReplyItem({ reply }: ReplyItemProps) {
  const avatarColor = getAvatarColor(reply.author_name)
  const initials = getInitials(reply.author_name)

  return (
    <div className="flex items-start gap-3 px-5 py-3">
      {/* Avatar */}
      <div
        className={`flex-shrink-0 w-7 h-7 rounded-full ${avatarColor} flex items-center justify-center text-white text-xs font-semibold select-none`}
      >
        {initials}
      </div>

      <div className="flex-1 min-w-0">
        {/* Author + timestamp */}
        <div className="flex items-center gap-2 flex-wrap mb-1">
          <span className="text-xs font-semibold text-gray-800 truncate">
            {reply.author_name}
          </span>
          <span className="text-xs text-gray-400 flex-shrink-0">
            {formatTimestamp(reply.created_at)}
          </span>
        </div>

        {/* Body */}
        <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap break-words">
          {reply.body}
        </p>
      </div>
    </div>
  )
}

declare global {
  interface Window {
    __mondayToken?: string
  }
}
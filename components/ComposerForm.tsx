'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import type { BoardSubscriber, MondayContext } from '@/types'

interface MentionCandidate {
  id: string
  name: string
}

interface ComposerFormProps {
  boardId: string
  mondayContext: MondayContext
  subscribers: BoardSubscriber[]
  mode: 'post' | 'reply'
  postId?: string
  onSuccess?: () => void
  onCancel?: () => void
}

interface PostPayload {
  board_id: string
  title: string
  body: string
  author_id: string
  author_name: string
}

interface ReplyPayload {
  post_id: string
  body: string
  author_id: string
  author_name: string
}

const MAX_TITLE_LENGTH = 120
const MAX_BODY_LENGTH = 2000
const MIN_BODY_LENGTH = 1

function extractMentions(text: string): string[] {
  const regex = /@\[([^\]]+)\]\(([^)]+)\)/g
  const ids: string[] = []
  let match: RegExpExecArray | null
  while ((match = regex.exec(text)) !== null) {
    ids.push(match[2])
  }
  return [...new Set(ids)]
}

function renderBodyWithMentions(text: string): string {
  return text.replace(/@\[([^\]]+)\]\(([^)]+)\)/g, '@$1')
}

export default function ComposerForm({
  boardId,
  mondayContext,
  subscribers,
  mode,
  postId,
  onSuccess,
  onCancel,
}: ComposerFormProps) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [rawBody, setRawBody] = useState('')
  const [mentionQuery, setMentionQuery] = useState('')
  const [mentionDropdownOpen, setMentionDropdownOpen] = useState(false)
  const [mentionCandidates, setMentionCandidates] = useState<MentionCandidate[]>([])
  const [dropdownIndex, setDropdownIndex] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [errors, setErrors] = useState<{ title?: string; body?: string; submit?: string }>({})
  const [mentionStartIndex, setMentionStartIndex] = useState<number | null>(null)

  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)

  const authorId = mondayContext.user?.id ? String(mondayContext.user.id) : ''
  const authorName = mondayContext.user?.name ?? 'Unknown'

  const filterCandidates = useCallback(
    (query: string): MentionCandidate[] => {
      const q = query.toLowerCase()
      return subscribers
        .filter((s) => s.name.toLowerCase().includes(q))
        .slice(0, 8)
        .map((s) => ({ id: String(s.id), name: s.name }))
    },
    [subscribers]
  )

  useEffect(() => {
    if (mentionDropdownOpen) {
      setMentionCandidates(filterCandidates(mentionQuery))
      setDropdownIndex(0)
    }
  }, [mentionQuery, mentionDropdownOpen, filterCandidates])

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMentionDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  function handleBodyChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const value = e.target.value
    setRawBody(value)

    const cursorPos = e.target.selectionStart ?? value.length
    const textUpToCursor = value.slice(0, cursorPos)
    const atIndex = textUpToCursor.lastIndexOf('@')

    if (atIndex !== -1) {
      const textAfterAt = textUpToCursor.slice(atIndex + 1)
      const hasSpace = /\s/.test(textAfterAt)
      if (!hasSpace) {
        setMentionQuery(textAfterAt)
        setMentionStartIndex(atIndex)
        setMentionDropdownOpen(true)
        setErrors((prev) => ({ ...prev, body: undefined }))
        setBody(value)
        return
      }
    }

    setMentionDropdownOpen(false)
    setMentionStartIndex(null)
    setMentionQuery('')
    setBody(value)
    setErrors((prev) => ({ ...prev, body: undefined }))
  }

  function insertMention(candidate: MentionCandidate) {
    if (mentionStartIndex === null || !bodyRef.current) return

    const before = rawBody.slice(0, mentionStartIndex)
    const after = rawBody.slice(bodyRef.current.selectionStart ?? rawBody.length)
    const mentionToken = `@[${candidate.name}](${candidate.id})`
    const newBody = `${before}${mentionToken} ${after}`

    setRawBody(newBody)
    setBody(newBody)
    setMentionDropdownOpen(false)
    setMentionStartIndex(null)
    setMentionQuery('')

    setTimeout(() => {
      if (bodyRef.current) {
        const newCursorPos = before.length + mentionToken.length + 1
        bodyRef.current.focus()
        bodyRef.current.setSelectionRange(newCursorPos, newCursorPos)
      }
    }, 0)
  }

  function handleBodyKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (!mentionDropdownOpen || mentionCandidates.length === 0) return

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setDropdownIndex((i) => (i + 1) % mentionCandidates.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setDropdownIndex((i) => (i - 1 + mentionCandidates.length) % mentionCandidates.length)
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault()
      const candidate = mentionCandidates[dropdownIndex]
      if (candidate) insertMention(candidate)
    } else if (e.key === 'Escape') {
      setMentionDropdownOpen(false)
    }
  }

  function validate(): boolean {
    const newErrors: { title?: string; body?: string } = {}

    if (mode === 'post') {
      if (!title.trim()) {
        newErrors.title = 'Title is required.'
      } else if (title.trim().length > MAX_TITLE_LENGTH) {
        newErrors.title = `Title must be ${MAX_TITLE_LENGTH} characters or fewer.`
      }
    }

    const displayBody = renderBodyWithMentions(body)
    if (displayBody.trim().length < MIN_BODY_LENGTH) {
      newErrors.body = 'Message body is required.'
    } else if (body.length > MAX_BODY_LENGTH) {
      newErrors.body = `Body must be ${MAX_BODY_LENGTH} characters or fewer.`
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  async function persistMentions(sourceId: string, mentionedIds: string[]) {
    if (mentionedIds.length === 0) return

    try {
      await fetch('/api/mentions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source_id: sourceId,
          source_type: mode === 'post' ? 'post' : 'reply',
          board_id: boardId,
          mentioner_id: authorId,
          mentioner_name: authorName,
          mentioned_ids: mentionedIds,
          monday_token: mondayContext.token,
        }),
      })
    } catch {
      // Non-blocking — mention persistence failure should not block UI
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!validate()) return

    setSubmitting(true)
    setErrors((prev) => ({ ...prev, submit: undefined }))

    try {
      if (mode === 'post') {
        const payload: PostPayload = {
          board_id: boardId,
          title: title.trim(),
          body: body.trim(),
          author_id: authorId,
          author_name: authorName,
        }

        const res = await fetch('/api/posts', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-monday-token': mondayContext.token ?? '',
          },
          body: JSON.stringify(payload),
        })

        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          throw new Error(data?.error ?? 'Failed to create post.')
        }

        const created = await res.json()
        const mentionedIds = extractMentions(body)
        await persistMentions(created?.id ?? '', mentionedIds)

        setTitle('')
        setBody('')
        setRawBody('')
        onSuccess?.()
      } else {
        if (!postId) throw new Error('postId is required for replies.')

        const payload: ReplyPayload = {
          post_id: postId,
          body: body.trim(),
          author_id: authorId,
          author_name: authorName,
        }

        const res = await fetch('/api/replies', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-monday-token': mondayContext.token ?? '',
          },
          body: JSON.stringify(payload),
        })

        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          throw new Error(data?.error ?? 'Failed to post reply.')
        }

        const created = await res.json()
        const mentionedIds = extractMentions(body)
        await persistMentions(created?.id ?? '', mentionedIds)

        setBody('')
        setRawBody('')
        onSuccess?.()
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'An unexpected error occurred.'
      setErrors((prev) => ({ ...prev, submit: message }))
    } finally {
      setSubmitting(false)
    }
  }

  const displayBody = rawBody.replace(
    /@\[([^\]]+)\]\(([^)]+)\)/g,
    (_match, name) => `@${name}`
  )

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-3 w-full"
      aria-label={mode === 'post' ? 'New discussion post' : 'New reply'}
      noValidate
    >
      {mode === 'post' && (
        <div className="flex flex-col gap-1">
          <label
            htmlFor="composer-title"
            className="text-sm font-medium text-gray-700"
          >
            Title
          </label>
          <input
            id="composer-title"
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value)
              setErrors((prev) => ({ ...prev, title: undefined }))
            }}
            placeholder="What's this discussion about?"
            maxLength={MAX_TITLE_LENGTH + 10}
            disabled={submitting}
            className={`w-full rounded-md border px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50 disabled:text-gray-400 ${
              errors.title ? 'border-red-400' : 'border-gray-300'
            }`}
          />
          {errors.title && (
            <p className="text-xs text-red-500" role="alert">
              {errors.title}
            </p>
          )}
          <p className="text-xs text-gray-400 text-right">
            {title.length}/{MAX_TITLE_LENGTH}
          </p>
        </div>
      )}

      <div className="flex flex-col gap-1 relative">
        <label
          htmlFor="composer-body"
          className="text-sm font-medium text-gray-700"
        >
          {mode === 'post' ? 'Message' : 'Reply'}
        </label>

        <div className="relative">
          <textarea
            id="composer-body"
            ref={bodyRef}
            value={displayBody}
            onChange={handleBodyChange}
            onKeyDown={handleBodyKeyDown}
            placeholder={
              mode === 'post'
                ? 'Write your message… Use @ to mention teammates'
                : 'Write a reply… Use @ to mention teammates'
            }
            rows={mode === 'post' ? 4 : 3}
            disabled={submitting}
            maxLength={MAX_BODY_LENGTH + 50}
            className={`w-full rounded-md border px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none disabled:bg-gray-50 disabled:text-gray-400 ${
              errors.body ? 'border-red-400' : 'border-gray-300'
            }`}
          />

          {mentionDropdownOpen && mentionCandidates.length > 0 && (
            <div
              ref={dropdownRef}
              role="listbox"
              aria-label="Mention suggestions"
              className="absolute z-50 left-0 mt-1 w-64 rounded-md border border-gray-200 bg-white shadow-lg overflow-hidden"
              style={{ top: '100%' }}
            >
              {mentionCandidates.map((candidate, idx) => (
                <button
                  key={candidate.id}
                  type="button"
                  role="option"
                  aria-selected={idx === dropdownIndex}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    insertMention(candidate)
                  }}
                  className={`w-full text-left px-4 py-2 text-sm flex items-center gap-2 cursor-pointer transition-colors ${
                    idx === dropdownIndex
                      ? 'bg-blue-50 text-blue-700 font-medium'
                      : 'text-gray-800 hover:bg-gray-50'
                  }`}
                >
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-blue-100 text-blue-700 text-xs font-semibold shrink-0">
                    {candidate.name.charAt(0).toUpperCase()}
                  </span>
                  <span className="truncate">{candidate.name}</span>
                </button>
              ))}
            </div>
          )}

          {mentionDropdownOpen && mentionCandidates.length === 0 && mentionQuery.length > 0 && (
            <div
              className="absolute z-50 left-0 mt-1 w-64 rounded-md border border-gray-200 bg-white shadow-lg overflow-hidden"
              style={{ top: '100%' }}
            >
              <p className="px-4 py-2 text-sm text-gray-400 italic">No matching teammates</p>
            </div>
          )}
        </div>

        {errors.body && (
          <p className="text-xs text-red-500" role="alert">
            {errors.body}
          </p>
        )}
        <p className="text-xs text-gray-400 text-right">
          {renderBodyWithMentions(body).length}/{MAX_BODY_LENGTH}
        </p>
      </div>

      {errors.submit && (
        <div
          className="rounded-md bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-600"
          role="alert"
        >
          {errors.submit}
        </div>
      )}

      <div className="flex items-center justify-end gap-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="rounded-md px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-gray-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {submitting && (
            <svg
              className="h-4 w-4 animate-spin text-white"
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
          )}
          {submitting
            ? mode === 'post'
              ? 'Posting…'
              : 'Replying…'
            : mode === 'post'
            ? 'Post'
            : 'Reply'}
        </button>
      </div>
    </form>
  )
}
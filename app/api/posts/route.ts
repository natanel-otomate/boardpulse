app/api/posts/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';
import type { Post } from '@/types';

async function validateMondayToken(request: NextRequest): Promise<boolean> {
  const authHeader = request.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return false;
  }
  const token = authHeader.substring(7);
  if (!token || token.length < 10) {
    return false;
  }
  return true;
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const boardId = searchParams.get('boardId');

  if (!boardId) {
    return NextResponse.json(
      { error: 'boardId query parameter is required' },
      { status: 400 }
    );
  }

  const isValid = await validateMondayToken(request);
  if (!isValid) {
    return NextResponse.json(
      { error: 'Unauthorized: invalid or missing Monday token' },
      { status: 401 }
    );
  }

  try {
    const supabase = createServerClient();

    const { data, error } = await supabase
      .from('posts')
      .select('*')
      .eq('board_id', boardId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[GET /api/posts] Supabase error:', error);
      return NextResponse.json(
        { error: 'Failed to fetch posts', details: error.message },
        { status: 500 }
      );
    }

    const posts: Post[] = (data ?? []).map((row) => ({
      id: row.id,
      board_id: row.board_id,
      title: row.title,
      body: row.body,
      author_id: row.author_id,
      author_name: row.author_name,
      created_at: row.created_at,
      reply_count: row.reply_count ?? 0,
    }));

    return NextResponse.json({ posts }, { status: 200 });
  } catch (err) {
    console.error('[GET /api/posts] Unexpected error:', err);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const isValid = await validateMondayToken(request);
  if (!isValid) {
    return NextResponse.json(
      { error: 'Unauthorized: invalid or missing Monday token' },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON body' },
      { status: 400 }
    );
  }

  const {
    board_id,
    title,
    body: postBody,
    author_id,
    author_name,
  } = body as {
    board_id?: string;
    title?: string;
    body?: string;
    author_id?: string;
    author_name?: string;
  };

  if (!board_id || typeof board_id !== 'string' || board_id.trim() === '') {
    return NextResponse.json(
      { error: 'board_id is required and must be a non-empty string' },
      { status: 400 }
    );
  }

  if (!title || typeof title !== 'string' || title.trim() === '') {
    return NextResponse.json(
      { error: 'title is required and must be a non-empty string' },
      { status: 400 }
    );
  }

  if (!postBody || typeof postBody !== 'string' || postBody.trim() === '') {
    return NextResponse.json(
      { error: 'body is required and must be a non-empty string' },
      { status: 400 }
    );
  }

  if (!author_id || typeof author_id !== 'string' || author_id.trim() === '') {
    return NextResponse.json(
      { error: 'author_id is required and must be a non-empty string' },
      { status: 400 }
    );
  }

  if (
    !author_name ||
    typeof author_name !== 'string' ||
    author_name.trim() === ''
  ) {
    return NextResponse.json(
      { error: 'author_name is required and must be a non-empty string' },
      { status: 400 }
    );
  }

  try {
    const supabase = createServerClient();

    const insertPayload = {
      board_id: board_id.trim(),
      title: title.trim(),
      body: postBody.trim(),
      author_id: author_id.trim(),
      author_name: author_name.trim(),
      reply_count: 0,
    };

    const { data, error } = await supabase
      .from('posts')
      .insert(insertPayload)
      .select('*')
      .single();

    if (error) {
      console.error('[POST /api/posts] Supabase error:', error);
      return NextResponse.json(
        { error: 'Failed to create post', details: error.message },
        { status: 500 }
      );
    }

    if (!data) {
      return NextResponse.json(
        { error: 'Post created but no data returned' },
        { status: 500 }
      );
    }

    const post: Post = {
      id: data.id,
      board_id: data.board_id,
      title: data.title,
      body: data.body,
      author_id: data.author_id,
      author_name: data.author_name,
      created_at: data.created_at,
      reply_count: data.reply_count ?? 0,
    };

    return NextResponse.json({ post }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/posts] Unexpected error:', err);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
app/api/replies/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';
import type { Reply } from '@/types';

function extractToken(req: NextRequest): string | null {
  const auth = req.headers.get('authorization');
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7);
  }
  return null;
}

async function validateMondayToken(token: string): Promise<boolean> {
  if (!token || token.trim() === '') return false;
  // Monday.com short-circuit tokens are non-empty JWTs issued by the SDK
  // For MVP we validate presence and basic JWT structure
  const parts = token.split('.');
  return parts.length === 3;
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const token = extractToken(req);
  if (!token) {
    return NextResponse.json({ error: 'Missing authorization token' }, { status: 401 });
  }

  const valid = await validateMondayToken(token);
  if (!valid) {
    return NextResponse.json({ error: 'Invalid authorization token' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const postId = searchParams.get('postId');

  if (!postId) {
    return NextResponse.json({ error: 'postId query param is required' }, { status: 400 });
  }

  const supabase = createServerClient();

  const { data, error } = await supabase
    .from('replies')
    .select('*')
    .eq('post_id', postId)
    .order('created_at', { ascending: true });

  if (error) {
    console.error('[GET /api/replies] Supabase error:', error);
    return NextResponse.json({ error: 'Failed to fetch replies' }, { status: 500 });
  }

  const replies: Reply[] = (data ?? []).map((row: Record<string, unknown>) => ({
    id: row.id as string,
    post_id: row.post_id as string,
    board_id: row.board_id as string,
    body: row.body as string,
    author_id: row.author_id as string,
    author_name: row.author_name as string,
    created_at: row.created_at as string,
  }));

  return NextResponse.json({ replies }, { status: 200 });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const token = extractToken(req);
  if (!token) {
    return NextResponse.json({ error: 'Missing authorization token' }, { status: 401 });
  }

  const valid = await validateMondayToken(token);
  if (!valid) {
    return NextResponse.json({ error: 'Invalid authorization token' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Request body must be a JSON object' }, { status: 400 });
  }

  const payload = body as Record<string, unknown>;

  const post_id = payload.post_id;
  const board_id = payload.board_id;
  const replyBody = payload.body;
  const author_id = payload.author_id;
  const author_name = payload.author_name;

  if (
    typeof post_id !== 'string' || post_id.trim() === '' ||
    typeof board_id !== 'string' || board_id.trim() === '' ||
    typeof replyBody !== 'string' || replyBody.trim() === '' ||
    typeof author_id !== 'string' || author_id.trim() === '' ||
    typeof author_name !== 'string' || author_name.trim() === ''
  ) {
    return NextResponse.json(
      { error: 'post_id, board_id, body, author_id, and author_name are required strings' },
      { status: 400 }
    );
  }

  const supabase = createServerClient();

  const { data: insertedRows, error: insertError } = await supabase
    .from('replies')
    .insert([
      {
        post_id: post_id.trim(),
        board_id: board_id.trim(),
        body: replyBody.trim(),
        author_id: author_id.trim(),
        author_name: author_name.trim(),
      },
    ])
    .select('*');

  if (insertError) {
    console.error('[POST /api/replies] Supabase insert error:', insertError);
    return NextResponse.json({ error: 'Failed to create reply' }, { status: 500 });
  }

  if (!insertedRows || insertedRows.length === 0) {
    return NextResponse.json({ error: 'Reply was not created' }, { status: 500 });
  }

  const row = insertedRows[0] as Record<string, unknown>;

  const reply: Reply = {
    id: row.id as string,
    post_id: row.post_id as string,
    board_id: row.board_id as string,
    body: row.body as string,
    author_id: row.author_id as string,
    author_name: row.author_name as string,
    created_at: row.created_at as string,
  };

  return NextResponse.json({ reply }, { status: 201 });
}
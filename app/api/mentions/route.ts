app/api/mentions/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';
import type { Mention } from '@/types';

const MONDAY_API_URL = 'https://api.monday.com/v2';

async function triggerMondayNotification(
  token: string,
  userId: number,
  text: string
): Promise<void> {
  const query = `
    mutation CreateNotification($userId: ID!, $text: String!) {
      create_notification(
        user_id: $userId,
        target_id: $userId,
        text: $text,
        target_type: Project
      ) {
        id
      }
    }
  `;

  try {
    const response = await fetch(MONDAY_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: token,
      },
      body: JSON.stringify({
        query,
        variables: {
          userId: String(userId),
          text,
        },
      }),
    });

    if (!response.ok) {
      console.error(
        `Monday notification failed for user ${userId}: HTTP ${response.status}`
      );
    }
  } catch (err) {
    console.error(`Monday notification error for user ${userId}:`, err);
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const mondayToken = req.headers.get('x-monday-token');
  if (!mondayToken) {
    return NextResponse.json(
      { error: 'Missing Monday token' },
      { status: 401 }
    );
  }

  let body: {
    post_id?: string;
    reply_id?: string;
    board_id: string;
    mentioner_id: string;
    mentioner_name: string;
    mentioned_user_ids: number[];
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const {
    post_id,
    reply_id,
    board_id,
    mentioner_id,
    mentioner_name,
    mentioned_user_ids,
  } = body;

  if (
    !board_id ||
    !mentioner_id ||
    !mentioner_name ||
    !Array.isArray(mentioned_user_ids) ||
    mentioned_user_ids.length === 0
  ) {
    return NextResponse.json(
      { error: 'Missing required fields' },
      { status: 400 }
    );
  }

  if (!post_id && !reply_id) {
    return NextResponse.json(
      { error: 'Either post_id or reply_id is required' },
      { status: 400 }
    );
  }

  const supabase = createServerClient();

  const mentionRecords: Omit<Mention, 'id' | 'created_at'>[] =
    mentioned_user_ids.map((userId) => ({
      post_id: post_id ?? null,
      reply_id: reply_id ?? null,
      board_id,
      mentioner_id,
      mentioner_name,
      mentioned_user_id: String(userId),
    }));

  const { data: insertedMentions, error: insertError } = await supabase
    .from('mentions')
    .insert(mentionRecords)
    .select();

  if (insertError) {
    console.error('Supabase mention insert error:', insertError);
    return NextResponse.json(
      { error: 'Failed to persist mention records' },
      { status: 500 }
    );
  }

  const notificationText = `${mentioner_name} mentioned you in a BoardPulse discussion.`;

  for (const userId of mentioned_user_ids) {
    triggerMondayNotification(mondayToken, userId, notificationText).catch(
      (err) => {
        console.error(
          `Non-blocking notification error for user ${userId}:`,
          err
        );
      }
    );
  }

  return NextResponse.json(
    { mentions: insertedMentions },
    { status: 201 }
  );
}
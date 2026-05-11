import { createClient, SupabaseClient } from '@supabase/supabase-js';

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      posts: {
        Row: {
          id: string;
          board_id: string;
          title: string;
          body: string;
          author_id: string;
          author_name: string;
          created_at: string;
          reply_count: number;
        };
        Insert: {
          id?: string;
          board_id: string;
          title: string;
          body: string;
          author_id: string;
          author_name: string;
          created_at?: string;
          reply_count?: number;
        };
        Update: {
          id?: string;
          board_id?: string;
          title?: string;
          body?: string;
          author_id?: string;
          author_name?: string;
          created_at?: string;
          reply_count?: number;
        };
      };
      replies: {
        Row: {
          id: string;
          post_id: string;
          body: string;
          author_id: string;
          author_name: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          post_id: string;
          body: string;
          author_id: string;
          author_name: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          post_id?: string;
          body?: string;
          author_id?: string;
          author_name?: string;
          created_at?: string;
        };
      };
      mentions: {
        Row: {
          id: string;
          post_id: string | null;
          reply_id: string | null;
          mentioner_id: string;
          mentioner_name: string;
          mentioned_user_id: string;
          mentioned_user_name: string;
          board_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          post_id?: string | null;
          reply_id?: string | null;
          mentioner_id: string;
          mentioner_name: string;
          mentioned_user_id: string;
          mentioned_user_name: string;
          board_id: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          post_id?: string | null;
          reply_id?: string | null;
          mentioner_id?: string;
          mentioner_name?: string;
          mentioned_user_id?: string;
          mentioned_user_name?: string;
          board_id?: string;
          created_at?: string;
        };
      };
    };
    Views: Record<string, never>;
    Functions: {
      set_current_board_id: {
        Args: { board_id: string };
        Returns: void;
      };
    };
    Enums: Record<string, never>;
  };
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl) {
  throw new Error('Missing environment variable: NEXT_PUBLIC_SUPABASE_URL');
}

if (!supabaseAnonKey) {
  throw new Error('Missing environment variable: NEXT_PUBLIC_SUPABASE_ANON_KEY');
}

let browserClientInstance: SupabaseClient<Database> | null = null;

export function createBrowserClient(): SupabaseClient<Database> {
  if (browserClientInstance) {
    return browserClientInstance;
  }

  browserClientInstance = createClient<Database>(supabaseUrl!, supabaseAnonKey!, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return browserClientInstance;
}

export function createServerClient(): SupabaseClient<Database> {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!serviceRoleKey) {
    console.warn(
      'SUPABASE_SERVICE_ROLE_KEY is not set. Falling back to anon key for server client. ' +
        'RLS policies will be enforced. Set SUPABASE_SERVICE_ROLE_KEY to bypass RLS on server routes.'
    );

    return createClient<Database>(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }

  return createClient<Database>(supabaseUrl!, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export async function setCurrentBoardId(
  client: SupabaseClient<Database>,
  boardId: string
): Promise<void> {
  const { error } = await client.rpc('set_current_board_id', {
    board_id: boardId,
  });

  if (error) {
    throw new Error(`Failed to set current_board_id for RLS: ${error.message}`);
  }
}
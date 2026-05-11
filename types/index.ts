export interface Post {
  id: string;
  board_id: string;
  author_id: string;
  author_name: string;
  title: string;
  body: string;
  reply_count: number;
  created_at: string;
  updated_at: string;
}

export interface Reply {
  id: string;
  post_id: string;
  board_id: string;
  author_id: string;
  author_name: string;
  body: string;
  created_at: string;
  updated_at: string;
}

export interface Mention {
  id: string;
  post_id: string | null;
  reply_id: string | null;
  board_id: string;
  mentioner_id: string;
  mentioner_name: string;
  mentioned_user_id: string;
  mentioned_user_name: string;
  created_at: string;
}

export interface MondayContext {
  boardId: string;
  user: {
    id: string;
    name: string;
  };
  account?: {
    id: string;
  };
  theme?: string;
}

export interface BoardSubscriber {
  id: string;
  name: string;
}

export interface Database {
  public: {
    Tables: {
      posts: {
        Row: Post;
        Insert: Omit<Post, 'id' | 'reply_count' | 'created_at' | 'updated_at'> & {
          id?: string;
          reply_count?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Omit<Post, 'id'>>;
      };
      replies: {
        Row: Reply;
        Insert: Omit<Reply, 'id' | 'created_at' | 'updated_at'> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Omit<Reply, 'id'>>;
      };
      mentions: {
        Row: Mention;
        Insert: Omit<Mention, 'id' | 'created_at'> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Omit<Mention, 'id'>>;
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
  };
}
lib/monday.ts
import { MondayContext, BoardSubscriber } from '@/types';

declare global {
  interface Window {
    mondaySdk: () => MondaySDK;
  }
}

interface MondaySDK {
  setToken: (token: string) => void;
  get: (type: string) => Promise<{ data: unknown }>;
  listen: (type: string, callback: (res: { data: unknown }) => void) => void;
  api: (query: string, options?: { variables?: Record<string, unknown> }) => Promise<{ data: unknown; errors?: unknown[] }>;
}

let sdkInstance: MondaySDK | null = null;

function getSDK(): MondaySDK {
  if (sdkInstance) return sdkInstance;

  if (typeof window === 'undefined') {
    throw new Error('Monday SDK is only available in the browser');
  }

  if (typeof window.mondaySdk !== 'function') {
    throw new Error('Monday SDK script has not loaded yet');
  }

  sdkInstance = window.mondaySdk();
  return sdkInstance;
}

export function initMonday(token?: string): MondaySDK {
  const monday = getSDK();
  if (token) {
    monday.setToken(token);
  }
  return monday;
}

export function getMondayContext(): Promise<MondayContext> {
  return new Promise((resolve, reject) => {
    try {
      const monday = getSDK();

      const timeout = setTimeout(() => {
        reject(new Error('Monday context timed out'));
      }, 10000);

      monday.listen('context', (res: { data: unknown }) => {
        clearTimeout(timeout);
        const data = res.data as Record<string, unknown>;

        const context: MondayContext = {
          boardId: String(data.boardId ?? ''),
          userId: Number(data.user ? (data.user as Record<string, unknown>).id : data.userId ?? 0),
          userName: String(
            data.user
              ? (data.user as Record<string, unknown>).name
              : data.userName ?? ''
          ),
          accountId: String(data.account
            ? (data.account as Record<string, unknown>).id
            : data.accountId ?? ''),
          token: String(data.sessionToken ?? ''),
        };

        resolve(context);
      });
    } catch (err) {
      reject(err);
    }
  });
}

export async function getBoardSubscribers(
  boardId: string,
  token: string
): Promise<BoardSubscriber[]> {
  const monday = getSDK();
  monday.setToken(token);

  const query = `
    query GetBoardSubscribers($boardId: ID!) {
      boards(ids: [$boardId]) {
        subscribers {
          id
          name
          email
        }
      }
    }
  `;

  const response = await monday.api(query, {
    variables: { boardId },
  });

  const data = response.data as {
    boards?: Array<{
      subscribers?: Array<{ id: string; name: string; email: string }>;
    }>;
  };

  const boards = data?.boards ?? [];
  const subscribers = boards[0]?.subscribers ?? [];

  return subscribers.map((s) => ({
    id: String(s.id),
    name: String(s.name),
    email: String(s.email),
  }));
}

export async function triggerMondayNotification(
  token: string,
  targetUserId: number,
  sourceUserId: number,
  targetItemId: number,
  notificationText: string
): Promise<boolean> {
  const monday = getSDK();
  monday.setToken(token);

  const mutation = `
    mutation TriggerNotification(
      $userId: Int!,
      $sourceUserId: Int!,
      $targetId: Int!,
      $targetType: NotificationTargetType!,
      $text: String!
    ) {
      create_notification(
        user_id: $userId,
        target_id: $targetId,
        text: $text,
        target_type: $targetType
      ) {
        text
      }
    }
  `;

  try {
    const response = await monday.api(mutation, {
      variables: {
        userId: targetUserId,
        sourceUserId: sourceUserId,
        targetId: targetItemId,
        targetType: 'Project',
        text: notificationText,
      },
    });

    if (response.errors && response.errors.length > 0) {
      console.error('Monday notification error:', response.errors);
      return false;
    }

    return true;
  } catch (err) {
    console.error('Failed to trigger Monday notification:', err);
    return false;
  }
}

export async function serverTriggerMondayNotification(
  token: string,
  targetUserId: number,
  targetItemId: number,
  notificationText: string
): Promise<boolean> {
  const mutation = `
    mutation TriggerNotification(
      $userId: Int!,
      $targetId: Int!,
      $targetType: NotificationTargetType!,
      $text: String!
    ) {
      create_notification(
        user_id: $userId,
        target_id: $targetId,
        text: $text,
        target_type: $targetType
      ) {
        text
      }
    }
  `;

  const variables = {
    userId: targetUserId,
    targetId: targetItemId,
    targetType: 'Project',
    text: notificationText,
  };

  try {
    const response = await fetch('https://api.monday.com/v2', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: token,
      },
      body: JSON.stringify({ query: mutation, variables }),
    });

    if (!response.ok) {
      console.error('Monday API HTTP error:', response.status);
      return false;
    }

    const json = (await response.json()) as { errors?: unknown[] };

    if (json.errors && json.errors.length > 0) {
      console.error('Monday API mutation errors:', json.errors);
      return false;
    }

    return true;
  } catch (err) {
    console.error('Failed to trigger Monday notification via fetch:', err);
    return false;
  }
}
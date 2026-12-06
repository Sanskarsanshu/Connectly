import type {
  ApiError,
  ApiSuccess,
  AppCapabilities,
  BlockedUserItem,
  CallDTO,
  CallHistoryQuery,
  ChatConversationSummary,
  ChatMessageDTO,
  ContactRequestItem,
  ContactSummary,
  CreateCallInput,
  DeleteAccountInput,
  LiveKitTokenDTO,
  LoginInput,
  RegisterInput,
  SelfUser,
  UpdateProfileInput,
  UserSearchResult,
} from '@connectly/shared';

const API_BASE =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '') ||
  (import.meta.env.PROD ? '/api/v1' : 'http://localhost:4000/api/v1');

let memoryCsrfToken: string | null = null;
let refreshPromise: Promise<boolean> | null = null;
let onSessionExpiredHandler: (() => void) | null = null;

export function setOnSessionExpired(handler: (() => void) | null): void {
  onSessionExpiredHandler = handler;
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function setCsrfToken(token: string | null): void {
  memoryCsrfToken = token;
}

export function getCsrfToken(): string | null {
  return memoryCsrfToken;
}

async function ensureCsrfToken(): Promise<string> {
  if (memoryCsrfToken) return memoryCsrfToken;
  const res = await fetch(`${API_BASE}/auth/csrf`, {
    method: 'GET',
    credentials: 'include',
  });
  const json = (await res.json()) as ApiSuccess<{ csrfToken: string }>;
  memoryCsrfToken = json.data.csrfToken;
  return memoryCsrfToken;
}

async function trySilentRefresh(): Promise<boolean> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const csrf = await ensureCsrfToken();
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrf,
        },
      });
      if (!res.ok) {
        memoryCsrfToken = null;
        onSessionExpiredHandler?.();
        return false;
      }
      const json = (await res.json()) as ApiSuccess<{ csrfToken?: string }>;
      if (json.data.csrfToken) {
        memoryCsrfToken = json.data.csrfToken;
      }
      return true;
    } catch {
      memoryCsrfToken = null;
      onSessionExpiredHandler?.();
      return false;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function request<T>(
  path: string,
  options: RequestInit & { skipAuthRefresh?: boolean } = {},
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers = new Headers(options.headers);

  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    const csrf = await ensureCsrfToken();
    headers.set('X-CSRF-Token', csrf);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    method,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && !options.skipAuthRefresh && !path.startsWith('/auth/')) {
    const refreshed = await trySilentRefresh();
    if (refreshed) {
      return request<T>(path, { ...options, skipAuthRefresh: true });
    }
  }

  const text = await res.text();
  let parsed: ApiSuccess<T> | ApiError;
  try {
    parsed = JSON.parse(text) as ApiSuccess<T> | ApiError;
  } catch {
    throw new ApiClientError(res.status, 'INVALID_RESPONSE', 'Unexpected server response');
  }

  if (!res.ok || !parsed.success) {
    const errBody = (parsed as ApiError).error;
    throw new ApiClientError(
      res.status,
      errBody?.code ?? 'REQUEST_FAILED',
      errBody?.message ?? 'Request failed',
      errBody?.details,
    );
  }

  return parsed.data;
}

export interface AuthMeResponse {
  user: SelfUser;
  csrfToken: string;
  capabilities: AppCapabilities;
}

export const authApi = {
  async me(): Promise<AuthMeResponse | null> {
    try {
      const data = await request<AuthMeResponse>('/auth/me', { skipAuthRefresh: false });
      setCsrfToken(data.csrfToken);
      return data;
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        return null;
      }
      throw err;
    }
  },
  async register(input: RegisterInput): Promise<AuthMeResponse> {
    const data = await request<AuthMeResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
      skipAuthRefresh: true,
    });
    setCsrfToken(data.csrfToken);
    return data;
  },
  async login(input: LoginInput): Promise<AuthMeResponse> {
    const data = await request<AuthMeResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
      skipAuthRefresh: true,
    });
    setCsrfToken(data.csrfToken);
    return data;
  },
  async logout(): Promise<void> {
    const data = await request<{ loggedOut: boolean; csrfToken?: string }>('/auth/logout', {
      method: 'POST',
      skipAuthRefresh: true,
    });
    setCsrfToken(data.csrfToken ?? null);
  },
  async socketToken(): Promise<{ socketToken: string }> {
    return request<{ socketToken: string }>('/auth/socket-token');
  },
};

export const usersApi = {
  search(q: string) {
    return request<{ users: UserSearchResult[] }>(`/users/search?q=${encodeURIComponent(q)}`);
  },
  updateMe(input: UpdateProfileInput) {
    return request<{ user: SelfUser }>('/users/me', {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
  deleteMe(input: DeleteAccountInput) {
    return request<{ deleted: boolean }>('/users/me', {
      method: 'DELETE',
      body: JSON.stringify(input),
    });
  },
};

export const contactsApi = {
  list() {
    return request<{ contacts: ContactSummary[] }>('/contacts');
  },
  listRequests() {
    return request<{ incoming: ContactRequestItem[]; outgoing: ContactRequestItem[] }>(
      '/contacts/requests',
    );
  },
  listBlocked() {
    return request<{ blocked: BlockedUserItem[] }>('/contacts/blocked');
  },
  sendRequest(recipientId: string) {
    return request<{ request: ContactRequestItem }>('/contacts/requests', {
      method: 'POST',
      body: JSON.stringify({ recipientId }),
    });
  },
  respondRequest(requestId: string, action: 'accept' | 'reject' | 'cancel') {
    return request<{ status: string }>(`/contacts/requests/${requestId}`, {
      method: 'PATCH',
      body: JSON.stringify({ action }),
    });
  },
  removeContact(userId: string) {
    return request<{ removed: boolean }>(`/contacts/${userId}`, {
      method: 'DELETE',
    });
  },
  blockUser(userId: string) {
    return request<{ blocked: boolean }>(`/blocks/${userId}`, {
      method: 'POST',
    });
  },
  unblockUser(userId: string) {
    return request<{ unblocked: boolean }>(`/blocks/${userId}`, {
      method: 'DELETE',
    });
  },
};

export const callsApi = {
  create(input: CreateCallInput) {
    return request<{ call: CallDTO; recipientOffline: boolean }>('/calls', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  list(query: Partial<CallHistoryQuery> = {}) {
    const params = new URLSearchParams();
    if (query.scope) params.set('scope', query.scope);
    if (query.callType) params.set('callType', query.callType);
    if (query.status) params.set('status', query.status);
    if (query.page) params.set('page', String(query.page));
    if (query.limit) params.set('limit', String(query.limit));
    const qs = params.toString();
    return request<{ calls: CallDTO[]; total: number; page: number; limit: number }>(
      `/calls${qs ? `?${qs}` : ''}`,
    );
  },
  getActive() {
    return request<{ call: CallDTO | null }>('/calls/active');
  },
  getById(callId: string) {
    return request<{ call: CallDTO }>(`/calls/${callId}`);
  },
  invite(callId: string, participantIds: string[]) {
    return request<{ call: CallDTO }>(`/calls/${callId}/invite`, {
      method: 'POST',
      body: JSON.stringify({ participantIds }),
    });
  },
  accept(callId: string) {
    return request<{ call: CallDTO }>(`/calls/${callId}/accept`, { method: 'POST' });
  },
  decline(callId: string) {
    return request<{ call: CallDTO }>(`/calls/${callId}/decline`, { method: 'POST' });
  },
  cancel(callId: string) {
    return request<{ call: CallDTO }>(`/calls/${callId}/cancel`, { method: 'POST' });
  },
  leave(callId: string) {
    return request<{ call: CallDTO }>(`/calls/${callId}/leave`, { method: 'POST' });
  },
  end(callId: string) {
    return request<{ call: CallDTO }>(`/calls/${callId}/end`, { method: 'POST' });
  },
  getToken(callId: string) {
    return request<LiveKitTokenDTO>(`/calls/${callId}/token`, { method: 'POST' });
  },
};

export const chatApi = {
  listConversations() {
    return request<{ conversations: ChatConversationSummary[]; totalUnread: number }>(
      '/chat/conversations',
    );
  },
  listMessages(userId: string, opts: { before?: string; limit?: number } = {}) {
    const params = new URLSearchParams();
    if (opts.before) params.set('before', opts.before);
    if (opts.limit) params.set('limit', String(opts.limit));
    const qs = params.toString();
    return request<{ messages: ChatMessageDTO[]; hasMore: boolean }>(
      `/chat/${userId}/messages${qs ? `?${qs}` : ''}`,
    );
  },
  sendMessage(userId: string, body: string) {
    return request<{ message: ChatMessageDTO }>(`/chat/${userId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    });
  },
  markRead(userId: string) {
    return request<{ updatedCount: number; readAt: string }>(`/chat/${userId}/read`, {
      method: 'POST',
    });
  },
};

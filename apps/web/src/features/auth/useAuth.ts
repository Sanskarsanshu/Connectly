import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiClientError, authApi, type AuthMeResponse } from '@/lib/api';

export const AUTH_QUERY_KEY = ['auth', 'me'] as const;

export function useAuth() {
  const queryClient = useQueryClient();

  const query = useQuery<AuthMeResponse | null, ApiClientError>({
    queryKey: AUTH_QUERY_KEY,
    queryFn: () => authApi.me(),
    retry: false,
    retryOnMount: false,
    refetchOnWindowFocus: false,
    staleTime: 5 * 60 * 1000,
  });

  const setAuthData = (data: AuthMeResponse | null) => {
    queryClient.setQueryData(AUTH_QUERY_KEY, data);
  };

  return {
    user: query.data?.user ?? null,
    capabilities: query.data?.capabilities ?? {
      mediaConfigured: false,
      maxGroupParticipants: 8,
      livekitUrl: null,
    },
    isLoading: query.isLoading,
    isAuthenticated: Boolean(query.data?.user),
    refetch: query.refetch,
    setAuthData,
  };
}

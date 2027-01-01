import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api";
import { useAuthStore } from "@/stores/authStore";

/** 401 means that the session has ended, for example because the password was changed on another device. */
const checkSession = (err: Error) => {
  if (err instanceof ApiError && err.status === 401) useAuthStore.getState().refresh();
};

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: checkSession }),
  mutationCache: new MutationCache({ onError: checkSession }),
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      // A clear "no" from the server stays a "no"; only a missing answer is worth a second try.
      retry: (failed, err) => failed < 1 && !(err instanceof ApiError && err.status && err.status < 500),
    },
  },
});

// Nothing that one person loaded may be shown to the next one.
useAuthStore.subscribe((now, before) => {
  if (!before.loading && now.user?.id !== before.user?.id) queryClient.clear();
});

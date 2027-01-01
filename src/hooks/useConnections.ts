import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "./useAuth";
import { toast } from "@/hooks/use-toast";

export function useConnections() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const refreshLists = () => {
    for (const key of ["wp_connections", "global-analytics", "activity-feed"]) {
      queryClient.invalidateQueries({ queryKey: [key] });
    }
  };

  const connectionsQuery = useQuery({
    queryKey: ["wp_connections"],
    queryFn: async () => (await api.connections()).connections,
    enabled: !!user,
  });

  const createConnection = useMutation({
    mutationFn: (input: { site_url: string; site_name: string }) => api.addConnection(input),
    onSuccess: () => {
      refreshLists();
      toast({ title: "Connection added!" });
    },
    onError: (err: Error) => {
      toast({ title: "Failed to add connection", description: err.message, variant: "destructive" });
    },
  });

  const deleteConnection = useMutation({
    mutationFn: (id: string) => api.deleteConnection(id),
    onSuccess: () => {
      refreshLists();
      toast({ title: "Connection removed" });
    },
    onError: (err: Error) => {
      toast({ title: "Failed to remove connection", description: err.message, variant: "destructive" });
    },
  });

  const testConnection = useMutation({
    mutationFn: (siteUrl: string) => api.testConnection(siteUrl),
    onSuccess: ({ posts }) => {
      toast({ title: "Connection successful!", description: `The newest ${posts} posts of this site can be read.` });
    },
    onError: (err: Error) => {
      toast({ title: "Connection failed", description: err.message, variant: "destructive" });
    },
  });

  return {
    connections: connectionsQuery.data || [],
    isLoading: connectionsQuery.isLoading,
    error: connectionsQuery.error,
    refetch: connectionsQuery.refetch,
    createConnection,
    deleteConnection,
    testConnection,
  };
}

/** The newest posts of a connected site, read from the site itself at this moment. */
export function useConnectionContent(connectionId: string | null) {
  return useQuery({
    queryKey: ["wp_content", connectionId],
    queryFn: async () => (await api.sitePosts(connectionId!)).posts,
    enabled: !!connectionId,
    staleTime: 60 * 1000,
  });
}

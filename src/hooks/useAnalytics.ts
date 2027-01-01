import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Analytics } from "@/shared/api";
import { useAuth } from "./useAuth";

/** The server names only the days on which somebody took a quiz; the chart shows all 30. */
function last30Days(known: Analytics["chartData"]) {
  const days = new Map(known.map((d) => [d.date, d]));
  return Array.from({ length: 30 }, (_, i) => {
    const date = new Date(Date.now() - (29 - i) * 86_400_000).toISOString().slice(0, 10);
    return days.get(date) ?? { date, attempts: 0, avgScore: null };
  });
}

export function useGlobalAnalytics() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["global-analytics"],
    queryFn: async () => {
      const analytics = await api.analytics();
      return { ...analytics, chartData: last30Days(analytics.chartData) };
    },
    enabled: !!user,
  });
}

export function useAIUsage() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["ai-usage"],
    queryFn: async () => {
      const { logs } = await api.aiUsage();
      const totalTokens = logs.reduce((s, l) => s + l.total_tokens, 0);
      const totalCost = logs.reduce((s, l) => s + l.cost_estimate_usd, 0);

      return { logs, totalTokens, totalCost, totalGenerations: logs.length };
    },
    enabled: !!user,
  });
}

export function useActivity() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["activity-feed"],
    queryFn: async () => (await api.activity()).activity,
    enabled: !!user,
  });
}

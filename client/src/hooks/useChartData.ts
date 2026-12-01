import { useQuery } from "@tanstack/react-query";
import type { ChartDataDto, MemberChartDataDto } from "@shared/chartData";
import { useAuth } from "../context/AuthContext";

/**
 * Data for the "View charts" panel of the group leader and the owning instructor (names and percentages,
 * day counts). Fetched only while the panel is mounted, so a report page never pays for it.
 */
export function useChartDataQuery(projectId: number, enabled = true) {
  const { token, user } = useAuth();
  return useQuery({
    queryKey: ["group", user?.id ?? null, "chart-data", projectId] as const,
    enabled: enabled && !!token && !!user,
    retry: false,
    queryFn: async () => {
      const res = await fetch(`/api/groups/${projectId}/chart-data`, { headers: { Authorization: `Bearer ${token}` } });
      const json = (await res.json()) as ChartDataDto & { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Could not load the charts.");
      return json as ChartDataDto;
    },
  });
}

/**
 * "My charts" data of a plain group member: the member's OWN numbers only (the server never sends teammates'). Fetched only while the panel is mounted.
 */
export function useMyChartDataQuery(projectId: number, enabled = true) {
  const { token, user } = useAuth();
  return useQuery({
    queryKey: ["group", user?.id ?? null, "chart-data-me", projectId] as const,
    enabled: enabled && !!token && !!user,
    retry: false,
    queryFn: async () => {
      const res = await fetch(`/api/groups/${projectId}/chart-data/me`, { headers: { Authorization: `Bearer ${token}` } });
      const json = (await res.json()) as MemberChartDataDto & { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Could not load the charts.");
      return json as MemberChartDataDto;
    },
  });
}

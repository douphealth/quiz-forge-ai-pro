import { useCallback } from "react";
import { useAuthStore } from "@/stores/authStore";
import { toast } from "@/hooks/use-toast";
import { errorText } from "@/lib/utils";

export function useAuth() {
  const user = useAuthStore((s) => s.user);
  const loading = useAuthStore((s) => s.loading);

  const signOut = useCallback(async () => {
    try {
      await useAuthStore.getState().signOut();
    } catch (err) {
      toast({ title: "You are still signed in", description: errorText(err), variant: "destructive" });
    }
  }, []);

  return { user, loading, signOut };
}

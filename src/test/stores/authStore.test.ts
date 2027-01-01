import { describe, it, expect, vi, beforeEach } from "vitest";
import { api, ApiError } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { useAuthStore } from "@/stores/authStore";
import type { ApiUser } from "@/shared/api";

const user = (id: string): ApiUser => ({ id, email: `${id}@example.com`, created_at: "", user_metadata: { full_name: id } });
const input = { email: "ada@example.com", password: "a-long-password" };

describe("authStore", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.setState({ user: null, loading: true });
  });

  it("learns from the server who is signed in", async () => {
    vi.spyOn(api, "me").mockResolvedValue({ user: user("ada") });
    await useAuthStore.getState().refresh();
    expect(useAuthStore.getState()).toMatchObject({ user: { id: "ada" }, loading: false });
  });

  it("stops waiting when the server does not answer", async () => {
    vi.spyOn(api, "me").mockRejectedValue(new ApiError("no"));
    await useAuthStore.getState().refresh();
    expect(useAuthStore.getState()).toMatchObject({ user: null, loading: false });
  });

  it("does not let a late answer undo a sign-in", async () => {
    let reply: (v: { user: null }) => void;
    vi.spyOn(api, "me").mockReturnValue(new Promise((resolve) => (reply = resolve)));
    vi.spyOn(api, "signIn").mockResolvedValue({ user: user("ada") });
    const asking = useAuthStore.getState().refresh();
    await useAuthStore.getState().signIn(input);
    reply!({ user: null });
    await asking;
    expect(useAuthStore.getState().user?.id).toBe("ada");
  });

  it("signs up, signs in at once and hands out the recovery code", async () => {
    vi.spyOn(api, "signUp").mockResolvedValue({ user: user("ada"), recovery_code: "AAAAA-BBBBB-CCCCC-DDDDD" });
    await expect(useAuthStore.getState().signUp({ ...input, full_name: "Ada" })).resolves.toBe("AAAAA-BBBBB-CCCCC-DDDDD");
    expect(useAuthStore.getState().user?.id).toBe("ada");
  });

  it("stays signed out when the password is wrong", async () => {
    vi.spyOn(api, "signIn").mockRejectedValue(new ApiError("Wrong", 401));
    await expect(useAuthStore.getState().signIn(input)).rejects.toThrow("Wrong");
    expect(useAuthStore.getState().user).toBeNull();
  });

  it("forgets what was loaded for the last user", async () => {
    useAuthStore.setState({ user: user("ada"), loading: false });
    queryClient.setQueryData(["quizzes"], ["of Ada"]);
    vi.spyOn(api, "signOut").mockResolvedValue({ ok: true });
    await useAuthStore.getState().signOut();
    expect(useAuthStore.getState().user).toBeNull();
    expect(queryClient.getQueryData(["quizzes"])).toBeUndefined();
  });
});

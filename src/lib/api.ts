/** The one way from the browser to our own server. What goes back and forth is described in src/shared/api.ts. */

import type {
  Activity, AiLog, Allowance, Analytics, ApiQuestion, ApiQuiz, ApiUser, ArticleReply, Attempt, AttemptInput, AttemptReply,
  Connection, GenerateBody, GenerateReply, NewQuiz, QuestionInput, QuizSummary, SignedIn,
} from "@/shared/api";
import type { SitePost } from "@/shared/article";

export class ApiError extends Error {
  /** HTTP status; missing when the server was not reached at all. */
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let resp: Response;
  try {
    resp = await fetch(`/api${path}`, {
      method,
      credentials: "same-origin",
      ...(body !== undefined && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError("The server cannot be reached. Check your internet connection and try again.");
  }
  const data = await resp.json().catch(() => null);
  if (!resp.ok || !data) {
    throw new ApiError(data?.error || "The server gave no usable answer. Please try again in a moment.", resp.status);
  }
  return data as T;
}

type Ok = { ok: true };
export type QuizChanges = Partial<Pick<ApiQuiz, "title" | "description" | "status" | "config">>;

const at = encodeURIComponent;

export const api = {
  me: () => request<{ user: ApiUser | null }>("GET", "/auth/me"),
  signUp: (body: { email: string; password: string; full_name: string }) => request<SignedIn>("POST", "/auth/signup", body),
  signIn: (body: { email: string; password: string }) => request<SignedIn>("POST", "/auth/login", body),
  recover: (body: { email: string; code: string; new_password: string }) => request<SignedIn>("POST", "/auth/recover", body),
  signOut: () => request<Ok>("POST", "/auth/logout"),
  changePassword: (body: { current_password: string; new_password: string }) => request<Ok>("POST", "/auth/password", body),
  newRecoveryCode: (password: string) => request<{ recovery_code: string }>("POST", "/auth/recovery-code", { password }),
  deleteAccount: (password: string) => request<Ok>("DELETE", "/auth/account", { password }),

  article: (url: string) => request<ArticleReply>("POST", "/article", { url }),
  allowance: () => request<Allowance>("GET", "/generate"),
  generate: (body: GenerateBody) => request<GenerateReply>("POST", "/generate", body),

  quizzes: () => request<{ quizzes: QuizSummary[] }>("GET", "/quizzes"),
  quiz: (idOrSlug: string) => request<{ quiz: ApiQuiz; owner: boolean }>("GET", `/quizzes/${at(idOrSlug)}`),
  createQuiz: (body: NewQuiz) => request<{ quiz: ApiQuiz }>("POST", "/quizzes", body),
  updateQuiz: (id: string, body: QuizChanges) => request<{ quiz: ApiQuiz }>("PATCH", `/quizzes/${at(id)}`, body),
  deleteQuiz: (id: string) => request<Ok>("DELETE", `/quizzes/${at(id)}`),

  addQuestion: (quizId: string, body: QuestionInput) =>
    request<{ question: ApiQuestion }>("POST", `/quizzes/${at(quizId)}/questions`, body),
  updateQuestion: (id: string, body: Partial<QuestionInput>) =>
    request<{ question: ApiQuestion }>("PATCH", `/questions/${at(id)}`, body),
  deleteQuestion: (id: string) => request<Ok>("DELETE", `/questions/${at(id)}`),

  attempts: (quizId: string) => request<{ attempts: Attempt[] }>("GET", `/quizzes/${at(quizId)}/attempts`),
  sendAttempt: (quizId: string, body: AttemptInput) => request<AttemptReply>("POST", `/quizzes/${at(quizId)}/attempts`, body),

  connections: () => request<{ connections: Connection[] }>("GET", "/connections"),
  addConnection: (body: { site_name: string; site_url: string }) => request<{ connection: Connection }>("POST", "/connections", body),
  testConnection: (site_url: string) => request<Ok & { posts: number }>("POST", "/connections/test", { site_url }),
  sitePosts: (id: string) => request<{ posts: SitePost[] }>("GET", `/connections/${at(id)}/content`),
  deleteConnection: (id: string) => request<Ok>("DELETE", `/connections/${at(id)}`),

  analytics: () => request<Analytics>("GET", "/analytics"),
  aiUsage: () => request<{ logs: AiLog[] }>("GET", "/ai-usage"),
  activity: () => request<{ activity: Activity[] }>("GET", "/activity"),
};

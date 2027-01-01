/**
 * What the browser and the server say to each other under /api.
 *
 * Everything is JSON. Errors are { error: "sentence for the user" } with a fitting status:
 * 400 wrong input, 401 not signed in, 404 not there (or not yours), 409 taken, 413 too big, 429 limit reached, 503 AI busy.
 * The session is an HttpOnly cookie, so the browser code never sees it.
 */

import type { DraftQuestion, DraftQuiz, QuestionType } from "./quiz";

export interface ApiUser {
  id: string;
  email: string;
  created_at: string;
  user_metadata: { full_name: string };
}

/* POST /auth/signup {email,password,full_name}            → SignedIn (with recovery_code, shown once)
 * POST /auth/login {email,password}                       → SignedIn
 * POST /auth/recover {email,code,new_password}            → SignedIn (with a new recovery_code)
 * GET  /auth/me                                           → { user: ApiUser | null }
 * POST /auth/logout                                       → { ok: true }
 * POST /auth/password {current_password,new_password}     → { ok: true }  (signs out every other device)
 * POST /auth/recovery-code {password}                     → { recovery_code }
 * DELETE /auth/account {password}                         → { ok: true }  (removes all data of the account) */
export interface SignedIn {
  user: ApiUser;
  recovery_code?: string;
}

/* POST /article {url} → ArticleReply */
export interface ArticleReply {
  title: string;
  content: string;
}

/* GET  /generate                → Allowance
 * POST /generate GenerateBody   → GenerateReply */
export interface GenerateBody {
  title: string;
  content: string;
  count: number;
  difficulty: string;
  types: QuestionType[];
  language: string;
  topics: string[];
}
export interface Allowance {
  /** Free quizzes left today for this visitor or account. */
  remaining: number;
  limit: number;
  /** False when everybody together has used up today's free AI. */
  available: boolean;
  /** The most questions the free AI writes at a time. */
  max_questions: number;
  resets_at: string;
}
export interface GenerateReply extends DraftQuiz {
  allowance: Allowance;
}

export interface ApiQuestion extends Omit<DraftQuestion, "bloom_level"> {
  id: string;
  order_index: number;
  bloom_taxonomy_level: string | null;
}

export interface QuizConfig {
  show_correct_answers?: boolean;
  show_explanations?: boolean;
  shuffle_questions?: boolean;
  shuffle_answers?: boolean;
  time_limit_minutes?: number | null;
  passing_score?: number | null;
  max_attempts?: number | null;
  [key: string]: unknown;
}

export interface QuizSummary {
  id: string;
  title: string;
  description: string | null;
  /** Set when the quiz is published for the first time; stays the same afterwards. */
  slug: string | null;
  status: "draft" | "published";
  config: QuizConfig;
  ai_model: string | null;
  source_url: string | null;
  created_at: string;
  updated_at: string;
  question_count: number;
  attempt_count: number;
}
export interface ApiQuiz extends Omit<QuizSummary, "question_count" | "attempt_count"> {
  questions: ApiQuestion[];
}

/* GET    /quizzes                       → { quizzes: QuizSummary[] }
 * POST   /quizzes NewQuiz               → { quiz: ApiQuiz }
 * GET    /quizzes/:idOrSlug             → { quiz: ApiQuiz, owner: boolean }  (drafts: only for their owner)
 * PATCH  /quizzes/:id {title?,description?,status?,config?} → { quiz: ApiQuiz }
 * DELETE /quizzes/:id                   → { ok: true }
 * POST   /quizzes/:id/questions QuestionInput → { question: ApiQuestion }
 * PATCH  /questions/:id Partial<QuestionInput> → { question: ApiQuestion }
 * DELETE /questions/:id                 → { ok: true } */
export type QuestionInput = Omit<DraftQuestion, "bloom_level"> & { bloom_level?: string | null };
export interface NewQuiz {
  title: string;
  description?: string;
  status?: "draft" | "published";
  config?: QuizConfig;
  ai_model?: string;
  source_url?: string;
  questions: QuestionInput[];
  /** What the AI needed for it, for the usage page. */
  usage?: { prompt_tokens: number; completion_tokens: number; cost_estimate_usd?: number };
}

/* POST /quizzes/:id/attempts AttemptInput → AttemptReply   (anybody, published quizzes; the owner also on drafts)
 * GET  /quizzes/:id/attempts              → { attempts: Attempt[] }   (owner) */
export interface AttemptInput {
  /** By question id. For choices the index in the question's own, unshuffled order, as text. */
  answers: Record<string, string>;
  time_spent_seconds?: number;
}
export interface AttemptReply {
  earned: number;
  total: number;
  correct: number;
  percent: number;
}
export interface Attempt extends AttemptReply {
  id: string;
  completed_at: string;
  time_spent_seconds: number | null;
}

/* GET    /connections                    → { connections: Connection[] }
 * POST   /connections {site_name,site_url} → { connection: Connection }  (refused if the site does not offer its posts)
 * POST   /connections/test {site_url}    → { ok: true, posts: number }   (an error says what is wrong)
 * GET    /connections/:id/content        → { posts: SitePost[] }          (read live; see article.ts)
 * DELETE /connections/:id                → { ok: true } */
export interface Connection {
  id: string;
  site_name: string;
  site_url: string;
  is_active: boolean;
  last_sync_at: string | null;
  created_at: string;
}

/* GET /analytics → Analytics, GET /ai-usage → { logs: AiLog[] }, GET /activity → { activity: Activity[] } */
export interface Analytics {
  totalQuizzes: number;
  totalQuestions: number;
  totalAttempts: number;
  totalConnections: number;
  avgScore: number;
  chartData: Array<{ date: string; attempts: number; avgScore: number }>;
  distribution: Array<{ range: string; count: number }>;
}
export interface AiLog {
  id: string;
  model: string;
  created_at: string;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  cost_estimate_usd: number;
}
export interface Activity {
  id: string;
  /** "quiz_created" | "quiz_published" | "quiz_deleted" | "site_connected" */
  action: string;
  details: { title?: string };
  created_at: string;
}

import { z } from "zod";
import { PASSWORD_MAX, PASSWORD_MIN } from "./password";

export const connectionFormSchema = z.object({
  site_url: z.string().url("Please enter a valid URL"),
  site_name: z.string().min(1, "Site name is required").max(80, "The site name can have up to 80 characters"),
});

export const quizConfigSchema = z.object({
  num_questions: z.number().min(3, "Minimum 3 questions").max(50, "Maximum 50 questions"),
  difficulty: z.enum(["easy", "medium", "hard", "mixed"]),
  question_types: z.array(z.string()).min(1, "Select at least one question type"),
  language: z.string().min(1, "Language is required").default("English"),
});

const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `Password must be at least ${PASSWORD_MIN} characters`)
  .max(PASSWORD_MAX, `Password can have up to ${PASSWORD_MAX} characters`);

export const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: passwordSchema,
});

export const signupSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: passwordSchema,
  confirm_password: z.string(),
  full_name: z.string().min(1, "Full name is required").max(80),
}).refine((data) => data.password === data.confirm_password, {
  message: "Passwords don't match",
  path: ["confirm_password"],
});

export const quizSettingsSchema = z.object({
  time_limit_minutes: z.number().int().min(1, "The time limit is at least 1 minute").max(180, "The time limit is at most 180 minutes").nullable().optional(),
  shuffle_questions: z.boolean().default(true),
  shuffle_answers: z.boolean().default(true),
  show_correct_answers: z.boolean().default(true),
  show_explanations: z.boolean().default(true),
  passing_score: z.number().min(0).max(100).default(70),
  max_attempts: z.number().int().min(1, "At least 1 attempt").max(100, "At most 100 attempts").nullable().optional(),
});

export type ConnectionFormValues = z.infer<typeof connectionFormSchema>;
export type QuizConfigValues = z.infer<typeof quizConfigSchema>;
export type LoginValues = z.infer<typeof loginSchema>;
export type SignupValues = z.infer<typeof signupSchema>;
export type QuizSettingsValues = z.infer<typeof quizSettingsSchema>;

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const LOVABLE_MODELS = new Set([
  "google/gemini-2.5-pro",
  "google/gemini-2.5-flash",
  "google/gemini-2.5-flash-lite",
  "google/gemini-3-flash-preview",
  "google/gemini-3-pro-image-preview",
  "google/gemini-3.1-pro-preview",
  "google/gemini-3.1-flash-image-preview",
  "openai/gpt-5",
  "openai/gpt-5-mini",
  "openai/gpt-5-nano",
  "openai/gpt-5.2",
]);

/** Strip HTML to plain text — safe, no catastrophic backtracking */
function extractTextContent(raw: string): string {
  // Hard cap raw input to prevent any regex issues
  let s = raw.length > 40000 ? raw.slice(0, 40000) : raw;
  // Remove style blocks
  s = s.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "");
  // Remove script blocks
  s = s.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "");
  // Strip ALL remaining HTML tags
  s = s.replace(/<[^>]+>/g, " ");
  // Decode common entities
  s = s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ");
  // Collapse whitespace
  s = s.replace(/\s+/g, " ").trim();
  return s;
}

function resolveProvider(
  requestedProvider: string | undefined,
  requestedModel: string | undefined,
  userApiKey: string | undefined,
): { provider: "lovable" | "openrouter"; model: string; warning: string | null } {
  const model = typeof requestedModel === "string" ? requestedModel.trim() : "";
  if (requestedProvider === "openrouter" && userApiKey) {
    return { provider: "openrouter", model: model || "google/gemini-2.5-flash", warning: null };
  }
  if (model && LOVABLE_MODELS.has(model)) {
    return { provider: "lovable", model, warning: null };
  }
  if (model && !LOVABLE_MODELS.has(model)) {
    const orKey = userApiKey || Deno.env.get("OPENROUTER_API_KEY");
    if (orKey) return { provider: "openrouter", model, warning: null };
    return { provider: "lovable", model: "google/gemini-2.5-flash", warning: `Model "${model}" unavailable without OpenRouter key. Using Gemini 2.5 Flash.` };
  }
  return { provider: "lovable", model: "google/gemini-2.5-flash", warning: null };
}

function getConfig(provider: "lovable" | "openrouter", userApiKey?: string) {
  if (provider === "openrouter") {
    const key = userApiKey || Deno.env.get("OPENROUTER_API_KEY");
    if (!key) throw new Error("No OpenRouter API key configured.");
    return {
      url: "https://openrouter.ai/api/v1/chat/completions",
      apiKey: key,
      headers: { "HTTP-Referer": "https://quizforge-ai.lovable.app", "X-Title": "QuizForge AI" },
    };
  }
  const key = Deno.env.get("LOVABLE_API_KEY");
  if (!key) throw new Error("LOVABLE_API_KEY is not configured.");
  return { url: "https://ai.gateway.lovable.dev/v1/chat/completions", apiKey: key, headers: {} };
}

/** Build the enterprise-grade quiz prompt */
function buildPrompt(title: string, articleText: string, count: number, diff: string, types: string, lang: string, topics: string): string {
  return `You are QuizForge AI — a world-class educational assessment designer. Create a professional, enterprise-grade quiz that tests deep understanding, not just memorization.

CONTENT SOURCE: "${title}"

SPECIFICATIONS:
- Questions: ${count}
- Difficulty: ${diff}
- Question Types: ${types}
- Language: ${lang}
${topics ? `- Focus Areas: ${topics}` : ""}

QUALITY REQUIREMENTS:
1. **Bloom's Taxonomy**: Distribute questions across cognitive levels:
   - 20% Remember/Understand (recall, identify, describe)
   - 40% Apply/Analyze (solve scenarios, compare, classify)
   - 40% Evaluate/Create (judge, justify, design, critique)

2. **Question Design**:
   - Write scenario-based questions that present real-world contexts
   - Each question must test ONE clear concept
   - Avoid trivial or overly obvious questions
   - Use precise, unambiguous language
   - For multiple_choice: create 4 options where wrong answers reflect common misconceptions
   - For true_false: include nuanced statements that require careful reading
   - For fill_blank: test key terminology or critical concepts

3. **Answer Options** (for multiple choice):
   - All options must be plausible and similar in length/complexity
   - Wrong answers should represent common mistakes or partial understanding
   - Avoid "all of the above" or "none of the above"
   - Randomize correct answer position (don't always use option A)

4. **Explanations** (CRITICAL — make these genuinely helpful):
   - Start with WHY the correct answer is right
   - Explain why each wrong option is incorrect
   - Include a "💡 Key Insight:" with a memorable takeaway
   - Reference the source material when relevant
   - Keep explanations 2-4 sentences, educational and encouraging

5. **Difficulty Calibration**:
   - Easy (1pt): Direct recall, basic definitions → bloom_level: "remember"
   - Medium (2pts): Application, comparison, analysis → bloom_level: "apply" or "analyze"
   - Hard (3pts): Evaluation, synthesis, novel scenarios → bloom_level: "evaluate" or "create"

Return ONLY valid JSON (no markdown fences, no extra text):
{
  "title": "engaging quiz title",
  "description": "1-2 sentence description of what this quiz covers",
  "questions": [
    {
      "question_text": "the question",
      "question_type": "multiple_choice",
      "options": ["A", "B", "C", "D"],
      "correct_answer": "0",
      "explanation": "detailed explanation with 💡 Key Insight",
      "difficulty": "medium",
      "points": 2,
      "bloom_level": "apply"
    }
  ]
}

Rules: correct_answer = 0-based index as string. true_false: options=["True","False"]. fill_blank: options=[], correct_answer=answer text.

ARTICLE CONTENT:
${articleText}`;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const rawContent = body.content;
    const title = body.title || "Untitled";
    const userKey = typeof body.openrouter_api_key === "string" ? body.openrouter_api_key.trim() : undefined;
    const jobId = body.job_id;

    if (!rawContent) {
      return new Response(JSON.stringify({ error: "Content is required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Strip HTML/CSS — safe regexes only
    const cleanText = extractTextContent(rawContent);
    if (cleanText.length < 50) {
      return new Response(JSON.stringify({ error: "Could not extract meaningful text. The page may be mostly styling/code." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const resolved = resolveProvider(body.provider, body.model, userKey);
    const config = getConfig(resolved.provider, userKey);

    const count = body.numQuestions || 10;
    const diff = body.difficulty || "mixed";
    const lang = body.language || "English";
    const types = body.questionTypes?.length ? body.questionTypes.join(", ") : "multiple_choice";
    const topics = body.focusTopics?.length ? body.focusTopics.join(", ") : "";

    // Truncate to 8000 chars for quality balance
    const articleText = cleanText.slice(0, 8000);

    console.log(`[gemini-analyze] provider=${resolved.provider} model=${resolved.model} text=${articleText.length}chars job=${jobId || "inline"}`);

    const prompt = buildPrompt(title, articleText, count, diff, types, lang, topics);

    const payload = {
      model: resolved.model,
      messages: [
        { role: "system", content: "You are QuizForge AI — an expert educational assessment designer. Return ONLY valid JSON, no markdown." },
        { role: "user", content: prompt },
      ],
      temperature: 0.7,
      max_tokens: 4096,
    };

    // If we have a job_id, use EdgeRuntime.waitUntil for background processing
    if (jobId) {
      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

      const processInBackground = async () => {
        const supabase = createClient(supabaseUrl, supabaseKey);
        try {
          await supabase.from("generation_jobs").update({ progress: 20 }).eq("id", jobId);

          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 90_000);

          let response: Response;
          try {
            response = await fetch(config.url, {
              method: "POST",
              headers: {
                "Authorization": `Bearer ${config.apiKey}`,
                "Content-Type": "application/json",
                ...config.headers,
              },
              body: JSON.stringify(payload),
              signal: controller.signal,
            });
          } catch (fetchErr: any) {
            clearTimeout(timeoutId);
            throw new Error(fetchErr.name === "AbortError" ? "AI timed out. Try a faster model." : fetchErr.message);
          }
          clearTimeout(timeoutId);

          await supabase.from("generation_jobs").update({ progress: 60 }).eq("id", jobId);

          if (response.status === 429) throw new Error("Rate limited. Wait a moment and try again.");
          if (response.status === 402) throw new Error("Credits exhausted. Please add funds.");
          if (!response.ok) {
            const errText = await response.text();
            console.error(`[gemini-analyze] error ${response.status}:`, errText);
            let msg = `AI error (${response.status})`;
            try { const j = JSON.parse(errText); msg = j?.error?.message || j?.error || msg; } catch {}
            throw new Error(String(msg));
          }

          const data = await response.json();
          const text = data.choices?.[0]?.message?.content;
          if (!text) throw new Error("No response from AI model");

          await supabase.from("generation_jobs").update({ progress: 80 }).eq("id", jobId);

          // Extract JSON
          const firstBrace = text.indexOf("{");
          const lastBrace = text.lastIndexOf("}");
          if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
            throw new Error("AI returned invalid format. Please try again.");
          }

          let quizData: any;
          try {
            quizData = JSON.parse(text.substring(firstBrace, lastBrace + 1));
          } catch {
            throw new Error("AI returned malformed JSON. Please try again.");
          }

          if (!quizData.questions || !Array.isArray(quizData.questions) || quizData.questions.length === 0) {
            throw new Error("AI returned empty quiz. Please try again.");
          }

          // Validate questions
          const questions = quizData.questions.map((q: any) => {
            const opts = Array.isArray(q.options) ? q.options : [];
            let ca = String(q.correct_answer ?? "0");
            if (q.question_type !== "fill_blank") {
              const idx = parseInt(ca, 10);
              if (isNaN(idx) || idx < 0 || idx >= opts.length) ca = "0";
            }
            const d = ["easy", "medium", "hard"].includes(q.difficulty) ? q.difficulty : "medium";
            return {
              question_text: String(q.question_text || "").trim(),
              question_type: q.question_type || "multiple_choice",
              options: opts,
              correct_answer: ca,
              explanation: String(q.explanation || "No explanation provided.").trim(),
              difficulty: d,
              points: d === "easy" ? 1 : d === "hard" ? 3 : 2,
              bloom_level: q.bloom_level || null,
            };
          });

          quizData.questions = questions;

          const result = {
            ...quizData,
            usage: data.usage || {},
            provider: resolved.provider,
            model: resolved.model,
            warning: resolved.warning,
          };

          await supabase.from("generation_jobs").update({
            status: "completed",
            progress: 100,
            result,
          }).eq("id", jobId);

        } catch (err: any) {
          console.error("[gemini-analyze] background error:", err.message);
          const supabase = createClient(supabaseUrl, supabaseKey);
          await supabase.from("generation_jobs").update({
            status: "failed",
            error: err.message,
          }).eq("id", jobId);
        }
      };

      // Use EdgeRuntime.waitUntil for background processing
      (globalThis as any).EdgeRuntime?.waitUntil?.(processInBackground());

      return new Response(JSON.stringify({ job_id: jobId, status: "processing" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Synchronous mode (fallback for simpler requests)
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 55_000);

    let response: Response;
    try {
      response = await fetch(config.url, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${config.apiKey}`,
          "Content-Type": "application/json",
          ...config.headers,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    } catch (fetchErr: any) {
      clearTimeout(timeoutId);
      if (fetchErr.name === "AbortError") {
        return new Response(JSON.stringify({ error: "AI timed out. Try a faster model." }), {
          status: 504, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      throw fetchErr;
    }
    clearTimeout(timeoutId);

    if (response.status === 429) {
      return new Response(JSON.stringify({ error: "Rate limited. Wait a moment and try again." }), {
        status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (response.status === 402) {
      return new Response(JSON.stringify({ error: "Credits exhausted. Please add funds." }), {
        status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!response.ok) {
      const errText = await response.text();
      console.error(`[gemini-analyze] error ${response.status}:`, errText);
      let msg = `AI error (${response.status})`;
      try { const j = JSON.parse(errText); msg = j?.error?.message || j?.error || msg; } catch {}
      return new Response(JSON.stringify({ error: String(msg), warning: resolved.warning }), {
        status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = await response.json();
    const text = data.choices?.[0]?.message?.content;
    if (!text) throw new Error("No response from AI model");

    const firstBrace = text.indexOf("{");
    const lastBrace = text.lastIndexOf("}");
    if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
      throw new Error("AI returned invalid format. Please try again.");
    }

    let quizData: any;
    try {
      quizData = JSON.parse(text.substring(firstBrace, lastBrace + 1));
    } catch {
      throw new Error("AI returned malformed JSON. Please try again.");
    }

    if (!quizData.questions || !Array.isArray(quizData.questions) || quizData.questions.length === 0) {
      throw new Error("AI returned empty quiz. Please try again.");
    }

    const questions = quizData.questions.map((q: any) => {
      const opts = Array.isArray(q.options) ? q.options : [];
      let ca = String(q.correct_answer ?? "0");
      if (q.question_type !== "fill_blank") {
        const idx = parseInt(ca, 10);
        if (isNaN(idx) || idx < 0 || idx >= opts.length) ca = "0";
      }
      const d = ["easy", "medium", "hard"].includes(q.difficulty) ? q.difficulty : "medium";
      return {
        question_text: String(q.question_text || "").trim(),
        question_type: q.question_type || "multiple_choice",
        options: opts,
        correct_answer: ca,
        explanation: String(q.explanation || "No explanation provided.").trim(),
        difficulty: d,
        points: d === "easy" ? 1 : d === "hard" ? 3 : 2,
        bloom_level: q.bloom_level || null,
      };
    });

    quizData.questions = questions;

    return new Response(JSON.stringify({
      ...quizData,
      usage: data.usage || {},
      provider: resolved.provider,
      model: resolved.model,
      warning: resolved.warning,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    console.error("[gemini-analyze] error:", err.message);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

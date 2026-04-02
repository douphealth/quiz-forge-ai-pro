import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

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

/** Strip CSS, style tags, script tags, and HTML markup — keep only text */
function extractTextContent(raw: string): string {
  let s = raw;
  // Remove <style>...</style> blocks
  s = s.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "");
  // Remove <script>...</script> blocks
  s = s.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "");
  // Remove inline CSS blocks (bare CSS rules like .class{...})
  s = s.replace(/[.#@][a-zA-Z_][\w\-.*,\s:#>\[\]=~^|()]*\{[^}]*\}/g, "");
  // Remove CSS custom properties blocks
  s = s.replace(/:root\s*\{[^}]*\}/g, "");
  // Remove remaining HTML tags but keep text
  s = s.replace(/<[^>]+>/g, " ");
  // Decode common HTML entities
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

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const rawContent = body.content;
    const title = body.title || "Untitled";
    const userKey = typeof body.openrouter_api_key === "string" ? body.openrouter_api_key.trim() : undefined;

    if (!rawContent) {
      return new Response(JSON.stringify({ error: "Content is required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // CRITICAL: Strip CSS/HTML to extract only article text — prevents CPU overload
    const cleanText = extractTextContent(rawContent);
    if (cleanText.length < 50) {
      return new Response(JSON.stringify({ error: "Could not extract meaningful text from the content. The page may be mostly styling/code." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const resolved = resolveProvider(body.provider, body.model, userKey);
    const config = getConfig(resolved.provider, userKey);

    const count = body.numQuestions || 10;
    const diff = body.difficulty || "mixed";
    const lang = body.language || "English";
    const types = body.questionTypes?.length ? body.questionTypes.join(", ") : "multiple_choice";
    const topics = body.focusTopics?.length ? `Focus on: ${body.focusTopics.join(", ")}.` : "";

    console.log(`[gemini-analyze] provider=${resolved.provider} model=${resolved.model} text=${cleanText.length}chars`);

    // Truncate to 6000 chars max to stay well within CPU budget
    const articleText = cleanText.slice(0, 6000);

    const payload = {
      model: resolved.model,
      messages: [
        {
          role: "system",
          content: `You are QuizForge AI — an expert quiz generator. Return ONLY valid JSON, no markdown fences. Create high-quality educational questions with detailed explanations.`,
        },
        {
          role: "user",
          content: `Create a quiz from: "${title}"

SPECS: ${count} questions | Difficulty: ${diff} | Types: ${types} | Language: ${lang}
${topics}

Return JSON: {"title":"...","description":"...","questions":[{"question_text":"...","question_type":"multiple_choice","options":["A","B","C","D"],"correct_answer":"0","explanation":"...","difficulty":"medium","points":2,"bloom_level":"apply"}]}

Rules: correct_answer = 0-based index as string. true_false: options=["True","False"]. fill_blank: options=[], correct_answer=answer text. Points: easy=1, medium=2, hard=3.

ARTICLE:
${articleText}`,
        },
      ],
      temperature: 0.7,
      max_tokens: 4096,
    };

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

    // Extract JSON — simple indexOf approach (no regex, minimal CPU)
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

    // Minimal validation — no heavy loops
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

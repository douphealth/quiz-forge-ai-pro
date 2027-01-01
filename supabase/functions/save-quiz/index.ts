import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { title, description, questions, source_urls, model, connection_id } = await req.json();

    if (!title || !Array.isArray(questions) || questions.length === 0) {
      return new Response(JSON.stringify({ error: "title and questions are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Who saves is read from the session token only. This function writes with the service
    // role, which skips the row rules, so a created_by or org_id in the request body would let
    // anybody write into somebody else's account. Both are ignored if they are sent.
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: session } = token ? await supabase.auth.getUser(token) : { data: null };
    const user = session?.user;
    if (!user) {
      return new Response(JSON.stringify({ error: "Authentication required. Please log in to save quizzes." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("org_id")
      .eq("id", user.id)
      .single();
    const orgId = profile?.org_id;
    if (!orgId) {
      return new Response(JSON.stringify({ error: "No organization found for your account." }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // A WordPress connection may be named only when it belongs to the same organization.
    let connectionId: string | null = null;
    if (connection_id) {
      const { data: connection } = await supabase
        .from("wp_connections")
        .select("id")
        .eq("id", connection_id)
        .eq("org_id", orgId)
        .maybeSingle();
      connectionId = connection?.id ?? null;
    }

    // 1. Create the quiz  
    const { data: quiz, error: quizError } = await supabase
      .from("quizzes")
      .insert({
        title,
        description: description || null,
        source_urls: source_urls || [],
        created_by: user.id,
        org_id: orgId,
        ai_model: model || null,
        connection_id: connectionId,
        status: "draft",
        visibility: "private",
      })
      .select()
      .single();

    if (quizError) throw quizError;

    // 2. Insert questions
    const questionRows = questions.map((q: Record<string, unknown>, i: number) => ({
      quiz_id: quiz.id,
      question_text: q.question_text || q.question,
      question_type: q.question_type || "multiple_choice",
      options: q.options || [],
      correct_answer: String(q.correct_answer ?? q.correctAnswer ?? "0"),
      explanation: q.explanation || null,
      difficulty: q.difficulty || "medium",
      points: q.points || 1,
      order_index: i,
    }));

    const { error: qError } = await supabase.from("questions").insert(questionRows);
    if (qError) throw qError;

    return new Response(JSON.stringify({ id: quiz.id, title: quiz.title, questionCount: questionRows.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

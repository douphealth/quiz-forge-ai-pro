import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Only public web pages are fetched. Without this check anybody could make this server open
 * addresses inside the hosting network (localhost, 10.x, 169.254.169.254 and so on).
 */
function publicUrl(raw: string, base?: string): URL {
  let u: URL;
  try { u = new URL(raw, base); } catch { throw new Error("This is not a valid web address"); }
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  const v4 = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/)?.slice(1).map(Number);
  const reserved = v4 && (v4[0] === 0 || v4[0] === 10 || v4[0] === 127 || v4[0] >= 224 ||
    (v4[0] === 100 && v4[1] >= 64 && v4[1] <= 127) || (v4[0] === 169 && v4[1] === 254) ||
    (v4[0] === 172 && v4[1] >= 16 && v4[1] <= 31) || (v4[0] === 192 && v4[1] === 168) ||
    (v4[0] === 192 && v4[1] === 0) || (v4[0] === 198 && (v4[1] === 18 || v4[1] === 19)));
  const named = !v4 && (!host.includes(".") || host.includes(":") ||
    /(^|\.)(localhost|local|internal|intranet|lan|home|corp|arpa)$/.test(host));
  if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.port || reserved || named) {
    throw new Error("Only public web addresses can be read");
  }
  return u;
}

const MAX_BYTES = 3_000_000;

/** fetch() that checks the address again at every redirect, gives up after 15 seconds and reads at most 3 MB. */
async function fetchPublic(raw: string): Promise<{ ok: boolean; status: number; text: string }> {
  let u = publicUrl(raw);
  const signal = AbortSignal.timeout(15_000);
  for (let hop = 0; hop < 6; hop++) {
    const resp = await fetch(u.href, {
      redirect: "manual",
      signal,
      headers: { "User-Agent": "QuizForgeAI/2.0 (content fetcher)" },
    });
    const next = resp.status >= 300 && resp.status < 400 ? resp.headers.get("location") : null;
    if (next) {
      await resp.body?.cancel();
      u = publicUrl(next, u.href);
      continue;
    }
    const reader = resp.body?.getReader();
    const decoder = new TextDecoder();
    let text = "";
    let size = 0;
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      text += decoder.decode(value, { stream: true });
      if (size >= MAX_BYTES) { await reader.cancel(); break; }
    }
    return { ok: resp.ok, status: resp.status, text: text + decoder.decode() };
  }
  throw new Error("The address redirects too many times");
}

async function tryWpRestApi(origin: string, slug: string): Promise<{ title: string; content: string } | null> {
  // Try posts, then pages
  for (const type of ["posts", "pages"]) {
    try {
      const apiUrl = `${origin}/wp-json/wp/v2/${type}?slug=${encodeURIComponent(decodeURIComponent(slug))}&_fields=title,content`;
      const resp = await fetchPublic(apiUrl);
      if (!resp.ok) continue;
      const items = JSON.parse(resp.text);
      if (items?.length > 0) {
        return {
          title: stripHtml(items[0].title.rendered),
          content: stripHtml(items[0].content.rendered),
        };
      }
    } catch { /* try next type */ }
  }
  return null;
}

async function fetchAsHtml(url: string): Promise<{ title: string; content: string }> {
  const resp = await fetchPublic(url);
  if (!resp.ok) throw new Error(`Failed to fetch URL (${resp.status})`);
  const html = resp.text;

  // Extract title
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripHtml(titleMatch[1]) : "Untitled";

  // Try to extract main content from <article> or <main>, fallback to <body>
  let contentHtml = "";
  const articleMatch = html.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
  const mainMatch = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
  const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);

  if (articleMatch) {
    contentHtml = articleMatch[1];
  } else if (mainMatch) {
    contentHtml = mainMatch[1];
  } else if (bodyMatch) {
    contentHtml = bodyMatch[1];
  } else {
    contentHtml = html;
  }

  // Remove script/style tags before stripping
  contentHtml = contentHtml
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<nav[\s\S]*?<\/nav>/gi, "")
    .replace(/<footer[\s\S]*?<\/footer>/gi, "")
    .replace(/<header[\s\S]*?<\/header>/gi, "");

  const content = stripHtml(contentHtml);
  if (!content || content.length < 50) {
    throw new Error("Could not extract meaningful content from the page");
  }

  return { title, content };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { url } = await req.json();
    if (!url) {
      return new Response(JSON.stringify({ error: "URL is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let urlObj: URL;
    try {
      urlObj = publicUrl(String(url).trim());
    } catch (e) {
      return new Response(JSON.stringify({ error: e.message }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const origin = urlObj.origin;
    // Extract the last non-empty path segment as slug
    const pathSegments = urlObj.pathname.split("/").filter(Boolean);
    const slug = pathSegments[pathSegments.length - 1] || "";

    let result: { title: string; content: string } | null = null;

    // Strategy 1: Try WP REST API with slug (posts + pages)
    if (slug) {
      result = await tryWpRestApi(origin, slug);
    }

    // Strategy 2: Try additional slug variants (handle trailing index, numeric suffixes)
    if (!result && pathSegments.length > 1) {
      const altSlug = pathSegments[pathSegments.length - 2];
      if (altSlug && altSlug !== slug) {
        result = await tryWpRestApi(origin, altSlug);
      }
    }

    // Strategy 3: Direct HTML fetch + content extraction (works for any website)
    if (!result) {
      console.log("[wordpress-proxy] WP REST API failed, falling back to HTML extraction");
      result = await fetchAsHtml(urlObj.href);
    }

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[wordpress-proxy] error:", err.message);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

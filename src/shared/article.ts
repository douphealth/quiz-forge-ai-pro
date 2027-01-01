/** Reads the text of a public web page. Used by the server only; kept apart from it so that it can be tested. */

import { QuizError } from "./quiz";

export interface Article {
  title: string;
  content: string;
}

/**
 * Only public web pages are read. Without this check anybody could make the server open
 * addresses inside a hosting network (localhost, 10.x, 169.254.169.254 and so on).
 */
export function publicUrl(raw: string, base?: string): URL {
  let u: URL;
  try {
    u = new URL(raw, base);
  } catch {
    throw new QuizError("This is not a valid web address");
  }
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  const v4 = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/)?.slice(1).map(Number);
  const reserved = v4 && (v4[0] === 0 || v4[0] === 10 || v4[0] === 127 || v4[0] >= 224 ||
    (v4[0] === 100 && v4[1] >= 64 && v4[1] <= 127) || (v4[0] === 169 && v4[1] === 254) ||
    (v4[0] === 172 && v4[1] >= 16 && v4[1] <= 31) || (v4[0] === 192 && v4[1] === 168) ||
    (v4[0] === 192 && v4[1] === 0) || (v4[0] === 198 && (v4[1] === 18 || v4[1] === 19)));
  const named = !v4 && (!host.includes(".") || host.includes(":") ||
    /(^|\.)(localhost|local|internal|intranet|lan|home|corp|arpa)$/.test(host));
  if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.port || reserved || named) {
    throw new QuizError("Only public web addresses can be read");
  }
  return u;
}

const MAX_BYTES = 3_000_000;

/** fetch() that checks the address again at every redirect, gives up after 15 seconds and reads at most 3 MB. */
export async function fetchPublic(raw: string): Promise<{ ok: boolean; status: number; type: string; text: string }> {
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
      if (size >= MAX_BYTES) {
        await reader.cancel();
        break;
      }
    }
    return { ok: resp.ok, status: resp.status, type: resp.headers.get("content-type") || "", text: text + decoder.decode() };
  }
  throw new QuizError("The address redirects too many times");
}

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", mdash: "—", ndash: "–",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", bull: "•", middot: "·", deg: "°", times: "×", frac12: "½",
  euro: "€", pound: "£", copy: "©", reg: "®", trade: "™", eacute: "é", egrave: "è", agrave: "à", ccedil: "ç",
  ouml: "ö", uuml: "ü", auml: "ä", szlig: "ß", ntilde: "ñ", shy: "", zwj: "", zwnj: "",
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z][a-z0-9]{1,9});/gi, (all, e: string) => {
    if (e[0] !== "#") return ENTITIES[e] ?? ENTITIES[e.toLowerCase()] ?? all;
    const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return n > 31 && n < 0x110000 && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : " ";
  });
}

const SKIP = new Set(["script", "style", "noscript", "template", "svg", "iframe", "form", "nav", "footer", "header", "aside", "button", "select", "figure"]);
const BREAKS = /^\/?(p|br|h[1-6]|li|ul|ol|tr|table|div|section|article|blockquote|dd|dt|hr)$/;

/** Visible text with one line per paragraph. One pass over the page, so that a broken page cannot make it slow. */
export function htmlToText(html: string): string {
  const low = html.toLowerCase();
  const out: string[] = [];
  const unclosed = new Set<string>();
  let at = 0;
  while (at < html.length) {
    const open = html.indexOf("<", at);
    if (open < 0) {
      out.push(html.slice(at));
      break;
    }
    out.push(html.slice(at, open));
    if (low.startsWith("<!--", open)) {
      const end = low.indexOf("-->", open);
      if (end < 0) break;
      at = end + 3;
      continue;
    }
    const close = html.indexOf(">", open);
    if (close < 0) break;
    const name = low.slice(open + 1, close).match(/^\/?[a-z][a-z0-9]*/)?.[0] || "";
    at = close + 1;
    if (SKIP.has(name) && !unclosed.has(name)) {
      const end = low.indexOf(`</${name}`, at);
      const after = end < 0 ? -1 : html.indexOf(">", end);
      if (after < 0) unclosed.add(name);
      else at = after + 1;
      out.push("\n");
    } else out.push(BREAKS.test(name) ? "\n" : name ? "" : "<");
  }
  return decodeEntities(out.join(""))
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

/** The pieces of a page inside one kind of tag, as text, longest first. */
function inside(html: string, tag: string): string[] {
  const low = html.toLowerCase();
  const found: string[] = [];
  let at = 0;
  for (let n = 0; n < 60; n++) {
    const open = low.indexOf(`<${tag}`, at);
    if (open < 0) break;
    const end = low.indexOf(`</${tag}`, open);
    const stop = end < 0 ? html.length : end;
    const start = html.indexOf(">", open) + 1;
    if (!start) break;
    found.push(htmlToText(html.slice(start, stop)));
    at = Math.max(stop, start) + 1;
  }
  return found.sort((a, b) => b.length - a.length);
}

export function pageToArticle(html: string): Article {
  const head = html.match(/<title[^>]{0,500}>([^<]{1,500})/i)?.[1] || "";
  const content = [inside(html, "article")[0], inside(html, "main")[0], inside(html, "body")[0], htmlToText(html)]
    .find((t) => t && t.length >= 300) || htmlToText(html);
  return { title: decodeEntities(head).replace(/\s+/g, " ").trim() || "Untitled", content };
}

/** WordPress gives the clean text of a post over its own public API, without menus and shop boxes around it. */
async function fromWordPress(origin: string, slug: string, type: "posts" | "pages"): Promise<Article | null> {
  try {
    const name = encodeURIComponent(decodeURIComponent(slug));
    const resp = await fetchPublic(`${origin}/wp-json/wp/v2/${type}?slug=${name}&_fields=title,content`);
    const item = resp.ok ? JSON.parse(resp.text)?.[0] : null;
    if (!item) return null;
    const content = htmlToText(String(item.content?.rendered || ""));
    return content.length >= 300 ? { title: htmlToText(String(item.title?.rendered || "")).replace(/\n/g, " ") || "Untitled", content } : null;
  } catch {
    return null;
  }
}

export async function readArticle(raw: string): Promise<Article> {
  const url = publicUrl(raw.trim());
  const slug = url.pathname.split("/").filter(Boolean).pop() || "";
  // All three at the same time: the page itself is the answer for every site that is not WordPress.
  const page = fetchPublic(url.href).then((r) => ({ r }), (e) => ({ e }));
  const [post, wpPage] = slug
    ? await Promise.all([fromWordPress(url.origin, slug, "posts"), fromWordPress(url.origin, slug, "pages")])
    : [null, null];
  if (post || wpPage) return (post || wpPage)!;

  const got = await page;
  if ("e" in got) {
    if (got.e instanceof QuizError) throw got.e;
    throw new QuizError("This page did not answer. Check the address and try again.");
  }
  if (!got.r.ok) throw new QuizError(`This page cannot be read: it answered with error ${got.r.status}.`);
  if (got.r.type && !/html|xml|text\/plain/i.test(got.r.type)) throw new QuizError("This address is not a web page with text.");
  const article = pageToArticle(got.r.text);
  if (article.content.length < 50) throw new QuizError("No readable text was found on this page. You can paste the text instead.");
  return article;
}

export interface SitePost {
  id: string;
  title: string;
  excerpt: string;
  url: string;
  post_type: string;
  wp_published_at: string | null;
}

/** The newest posts of a WordPress site, read live, so that there is no copy that can grow old. */
export async function listPosts(siteUrl: string): Promise<SitePost[]> {
  const origin = publicUrl(siteUrl).origin;
  const resp = await fetchPublic(`${origin}/wp-json/wp/v2/posts?per_page=50&_fields=id,link,title,excerpt,date_gmt,type`);
  let items: any;
  try {
    items = resp.ok ? JSON.parse(resp.text) : null;
  } catch {
    items = null;
  }
  if (!Array.isArray(items)) throw new QuizError("This site does not offer its posts over the WordPress REST API.");
  return items.map((p: any) => ({
    id: String(p.id),
    title: htmlToText(String(p.title?.rendered || "")) || "Untitled",
    excerpt: htmlToText(String(p.excerpt?.rendered || "")).replace(/\n/g, " ").slice(0, 300),
    url: String(p.link || ""),
    post_type: String(p.type || "post"),
    wp_published_at: p.date_gmt ? `${p.date_gmt}Z` : null,
  }));
}
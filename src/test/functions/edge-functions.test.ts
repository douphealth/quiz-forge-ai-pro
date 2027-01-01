// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

type Handler = (req: Request) => Promise<Response>;
type Row = Record<string, unknown>;

/** Loads an edge function as it is in the repository, with stand-ins for its two Deno imports. */
function load(name: string, createClient: unknown = () => ({})): Handler {
  const source = readFileSync(resolve(__dirname, `../../../supabase/functions/${name}/index.ts`), "utf8");
  const js = ts.transpile(source.replace(/^import .*$/gm, ""), { target: ts.ScriptTarget.ES2022 });
  let handler: Handler | undefined;
  new Function("serve", "createClient", "Deno", js)((h: Handler) => { handler = h; }, createClient, { env: { get: () => "x" } });
  return handler!;
}

const post = (body: unknown, token?: string) =>
  new Request("https://fn.example/", {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });

describe("save-quiz", () => {
  const quiz = { title: "T", questions: [{ question_text: "Q", options: ["A", "B"], correct_answer: "0" }] };
  function backend() {
    const inserted: Record<string, unknown> = {};
    const rows: Record<string, Row | null> = { profiles: { org_id: "org-of-ann" }, wp_connections: null };
    const client = {
      auth: { getUser: async (t: string) => ({ data: { user: t === "ann" ? { id: "ann" } : null } }) },
      from: (table: string) => {
        const q: Record<string, (...a: unknown[]) => unknown> = {
          select: () => q, eq: () => q,
          single: async () => ({ data: table === "quizzes" ? { id: "quiz-1", title: "T" } : rows[table], error: null }),
          maybeSingle: async () => ({ data: rows[table], error: null }),
          insert: (v: unknown) => { inserted[table] = v; return table === "quizzes" ? q : Promise.resolve({ error: null }); },
        };
        return q;
      },
    };
    return { inserted, run: load("save-quiz", () => client) };
  }

  it("refuses a caller without a session, even one who names an account", async () => {
    const { run, inserted } = backend();
    const r = await run(post({ ...quiz, created_by: "ann", org_id: "org-of-ann" }, "public-key"));
    expect(r.status).toBe(401);
    expect(inserted).toEqual({});
  });

  it("saves under the signed-in person, whatever the body says", async () => {
    const { run, inserted } = backend();
    const r = await run(post({ ...quiz, created_by: "bob", org_id: "org-of-bob", connection_id: "not-mine" }, "ann"));
    expect(r.status).toBe(200);
    expect(inserted.quizzes).toMatchObject({ created_by: "ann", org_id: "org-of-ann", connection_id: null });
    expect(inserted.questions).toHaveLength(1);
  });

  it("asks for a title and questions first", async () => {
    expect((await backend().run(post({}))).status).toBe(400);
  });
});

describe("wordpress-proxy", () => {
  const run = load("wordpress-proxy");
  const page = `<title>Hello</title><article>${"A real paragraph about gardens. ".repeat(5)}</article>`;

  it.each([
    "http://localhost/x", "http://127.0.0.1/", "http://2130706433/", "http://10.0.0.5/", "http://192.168.1.1/", "http://172.20.0.1/",
    "http://169.254.169.254/latest/meta-data/", "http://[::1]/", "http://db.internal/", "http://kong:8000/", "https://example.com:8443/",
    "file:///etc/passwd", "https://user:pw@example.com/", "not a url",
  ])("does not open %s", async (url) => {
    const fetched = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(page));
    const r = await run(post({ url }));
    expect(r.status).toBe(400);
    expect(fetched).not.toHaveBeenCalled();
    fetched.mockRestore();
  });

  it("does not follow a redirect into the private network", async () => {
    const fetched = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      new Response(null, { status: 302, headers: { location: "http://169.254.169.254/" } }));
    const r = await run(post({ url: "https://example.com/a-post/" }));
    expect(r.status).toBe(500);
    expect(fetched.mock.calls.every(([u]) => String(u).startsWith("https://example.com/"))).toBe(true);
    fetched.mockRestore();
  });

  it("reads a public page, also behind a redirect", async () => {
    const fetched = vi.spyOn(globalThis, "fetch").mockImplementation(async (u) => {
      const url = String(u);
      if (url.includes("/wp-json/")) return new Response("[]");
      return url.startsWith("https://example.com/") ? new Response(null, { status: 301, headers: { location: "https://www.example.com/a-post/" } }) : new Response(page);
    });
    const r = await run(post({ url: "https://example.com/a-post/" }));
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ title: "Hello" });
    fetched.mockRestore();
  });
});

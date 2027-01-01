import { sameHash } from "./secrets";

/**
 * Lets only calls of our own website through (functions/api) and turns them back into what the visitor sent:
 * the address that the browser shows, and the visitor's own address, which the limits need.
 */
export function fromPage(request: Request, key: string | undefined): Request | Response {
  if (!key) return Response.json({ error: "The server is not set up yet: its PAGE_KEY is missing." }, { status: 503 });
  if (!sameHash(key, request.headers.get("x-page-key") || "")) {
    return Response.json({ error: "Please use the website." }, { status: 403 });
  }
  const url = new URL(request.url);
  const origin = request.headers.get("x-page-origin") || url.origin;
  const call = new Request(new URL(url.pathname + url.search, origin), request);
  call.headers.set("cf-connecting-ip", request.headers.get("x-visitor") || "");
  for (const name of ["x-page-key", "x-page-origin", "x-visitor"]) call.headers.delete(name);
  return call;
}

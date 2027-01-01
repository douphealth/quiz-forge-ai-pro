/**
 * Hands everything under /api to the quizforge-api Worker, so that the page and its data share one address.
 * The Worker is reached over the web; the shared key proves that the call and the visitor's address come from here.
 */
export const onRequest: PagesFunction<{ API_URL: string; PAGE_KEY: string }> = async ({ request, env }) => {
  const url = new URL(request.url);
  const call = new Request(env.API_URL + url.pathname + url.search, request);
  call.headers.set("x-page-key", env.PAGE_KEY || "");
  call.headers.set("x-page-origin", url.origin);
  call.headers.set("x-visitor", request.headers.get("cf-connecting-ip") || "");
  try {
    return await fetch(call);
  } catch {
    return Response.json({ error: "The server did not answer. Please try again in a moment." }, { status: 503 });
  }
};

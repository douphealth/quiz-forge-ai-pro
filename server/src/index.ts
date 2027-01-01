import { DurableObject } from "cloudflare:workers";
import { App } from "./app";
import { fromPage } from "./gate";

interface Env {
  APP: DurableObjectNamespace<QuizForge>;
  AI: { run(model: string, input: unknown): Promise<any> };
  PAGE_KEY?: string;
}

/** The one place that holds the data. A plain Worker has too little processing time for passwords and long pages. */
export class QuizForge extends DurableObject<Env> {
  private app = new App({
    sql: this.ctx.storage.sql,
    tx: (fn) => this.ctx.storage.transactionSync(fn),
    runModel: (model, input) => this.env.AI.run(model, input),
    now: () => Date.now(),
  });

  fetch(request: Request) {
    return this.app.fetch(request);
  }
}

export default {
  fetch(request, env) {
    const call = fromPage(request, env.PAGE_KEY);
    return call instanceof Response ? call : env.APP.getByName("main").fetch(call);
  },
} satisfies ExportedHandler<Env>;

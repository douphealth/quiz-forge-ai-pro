export type Row = Record<string, any>;

/** What the server needs from the platform. The tests give it an ordinary SQLite and a pretended AI. */
export interface Deps {
  sql: { exec(query: string, ...values: any[]): { toArray(): Row[] } };
  tx<T>(work: () => T): T;
  runModel(model: string, input: unknown): Promise<any>;
  now(): number;
}

/** An error whose text is meant for the user. */
export class Refuse extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

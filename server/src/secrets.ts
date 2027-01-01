/** Passwords, recovery codes and session keys. Only what can be checked is stored, never what could be used. */

const text = new TextEncoder();
const ROUNDS = 3;
const ITERATIONS = 100_000; // the most the platform allows in one call, hence several rounds

const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const unhex = (s: string) => Uint8Array.from(s.match(/../g) || [], (h) => parseInt(h, 16));
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));

export const sha256 = async (s: string) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", text.encode(s))));
export const newToken = () => hex(random(32));

/** Compares in the same time wherever the first difference is. */
export function sameHash(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1));
  return diff === 0;
}

async function derive(password: string, salt: Uint8Array, rounds: number, iterations: number): Promise<string> {
  let secret = text.encode(password.normalize("NFKC"));
  for (let i = 0; i < rounds; i++) {
    const key = await crypto.subtle.importKey("raw", secret, "PBKDF2", false, ["deriveBits"]);
    secret = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256));
  }
  return hex(secret);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = random(16);
  return [ROUNDS, ITERATIONS, hex(salt), await derive(password, salt, ROUNDS, ITERATIONS)].join("$");
}

/** Without a stored password it takes just as long, so that nobody can measure which accounts exist. */
export async function checkPassword(password: string, stored: string | null): Promise<boolean> {
  const [rounds, iterations, salt, hash] = (stored || `${ROUNDS}$${ITERATIONS}$${"00".repeat(16)}$`).split("$");
  return sameHash(await derive(password, unhex(salt), Number(rounds), Number(iterations)), hash);
}

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 signs, without I, O, 0 and 1

/** 100 bits of chance: cannot be guessed, so a plain hash of it is enough. */
export const newRecoveryCode = () =>
  [...random(20)].map((b) => LETTERS[b % 32]).join("").replace(/(.{5})(?=.)/g, "$1-");
export const hashRecoveryCode = (code: string) => sha256(`recovery:${code.toUpperCase().replace(/[^A-Z0-9]/g, "")}`);

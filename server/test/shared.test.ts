// @vitest-environment node
import { describe, expect, it } from "vitest";
import { decodeEntities, htmlToText, pageToArticle } from "../../src/shared/article";
import { fileName, quizToEmbed, quizToHtml } from "../../src/shared/export-html";
import {
  condense, generateQuiz, isCorrect, parseQuiz, passedCheck, score, withShuffledOptions, type DraftQuestion, type Message,
} from "../../src/shared/quiz";

const typed = (correct_answer: string, options: string[] = []) => ({ question_type: "short_answer", correct_answer, options });

describe("marking", () => {
  it.each([
    ["Hyperkeratosis", "hyperkeratosis"], ["hyperkeratosis", "hyperkeratosys"], ["hyperkeratosis", "hyperkeratsois"],
    ["the Montreal Protocol", "montreal protocol."], ["27 percent", "27%"], ["$8,000", "8000"], ["3.42", "3,42"],
    ["11, 22 or 33", "22 33 11"], ["above 104°F", "104"], ["grey-brown", "Grey brown"], ["Αθηνά", "αθηνα"], ["sun and wind", "Wind, sun"],
  ])("takes for %s the answer %s", (right, given) => expect(isCorrect(typed(right), given)).toBe(true));

  it.each([["1996", "1997"], ["above 104°F", "below 104"], ["cat", "car"], ["zinc oxide", "zinc"], ["hyperkeratosis", ""], ["13", "1"], ["sun and wind", "sun"]])(
    "does not take for %s the answer %s", (right, given) => expect(isCorrect(typed(right), given)).toBe(false));

  it("accepts the other spellings and counts points", () => {
    const qs = [
      { ...typed("Athena", ["Pallas"]), points: 3 },
      { question_type: "true_false", options: ["True", "False"], correct_answer: "1", points: 1 },
    ];
    expect(score(qs, ["pallas", 1])).toEqual({ earned: 4, total: 4, correct: 2, percent: 100 });
    expect(score(qs, [null, "1"]).percent).toBe(25);
    expect(score([], [])).toEqual({ earned: 0, total: 0, correct: 0, percent: 0 });
  });

  it("keeps the right choice marked when choices are shuffled", () => {
    for (let i = 0; i < 30; i++) {
      const q = withShuffledOptions({ question_type: "multiple_choice", options: ["a", "b", "c", "d"], correct_answer: "2" });
      expect(q.options![Number(q.correct_answer)]).toBe("c");
    }
  });
});

const raw = (over: object = {}) => ({
  question_text: "True or false: which one is red, then?", question_type: "multiple_choice",
  options: ["A) Blood", "B) Grass", "C) Sky", "D) Snow"], answer: "Blood",
  explanation: "The text states that blood is red. Grass is not.", difficulty: "hard", ...over,
});
const sheet = (...questions: object[]) => JSON.stringify({ title: 'A "B"', questions });

describe("reading the AI's answer", () => {
  it("cleans questions up and finds the right choice by its text", () => {
    const { questions: [q] } = parseQuiz("Sure!\n```json\n" + sheet(raw()) + "\n```");
    expect(q).toMatchObject({ question_text: "Which one is red, then?", explanation: "Blood is red. Grass is not.", points: 3 });
    expect(q.options[Number(q.correct_answer)]).toBe("Blood");
  });

  it("saves the complete questions of an answer that was cut off", () => {
    const text = sheet(raw(), raw({ question_text: "Second { question }?" }), raw());
    const quiz = parseQuiz(text.slice(0, text.length - 60));
    expect(quiz.title).toBe('A "B"');
    expect(quiz.questions).toHaveLength(2);
  });

  it.each([
    { answer: "Fire" }, { options: ["Blood", "blood"] }, { options: [] }, { question_type: "true_false", answer: "maybe" },
    { question_type: "fill_blank", answer: "red" }, { question_text: "Why?" },
  ])("drops a question that cannot be marked: %j", (over) => expect(parseQuiz(sheet(raw(over))).questions).toHaveLength(0));

  it("keeps only what the check agrees with, and everything if the check is unreadable", () => {
    const qs = parseQuiz(sheet(raw(), raw({ answer: "Grass" }), raw({ question_type: "true_false", answer: "True" }))).questions;
    const check = { checks: [{ n: 1, right: ["Blood"] }, { n: 2, right: ["Blood"] }, { n: 3, right: ["True", "False"] }] };
    expect(passedCheck(JSON.stringify(check), qs)).toEqual([qs[0]]);
    expect(passedCheck("sorry", qs)).toEqual(qs);
    expect(passedCheck('{"checks":[]}', qs)).toEqual(qs);
  });
});

describe("asking the AI", () => {
  const request = {
    title: "A", content: "Some sentence about colours.\n".repeat(900), count: 18, difficulty: "mixed",
    types: ["multiple_choice" as const], language: "English", topics: [],
  };
  let n = 0;
  const write = async (m: Message[]) => {
    const wanted = Number(m[1].content.match(/exactly (\d+)/)?.[1]);
    return {
      text: sheet(...Array.from({ length: wanted }, () => raw({ question_text: `Question number ${++n}?` }))),
      usage: { prompt_tokens: 1, completion_tokens: 2 },
    };
  };
  const unreadable = async () => ({ text: "?" });

  it("splits a big quiz, each part with its own piece of the article", async () => {
    let calls = 0;
    const quiz = await generateQuiz((m) => (calls++, write(m)), request, unreadable);
    expect(quiz.questions).toHaveLength(18);
    expect(calls).toBe(3);
    expect(quiz.usage).toEqual({ prompt_tokens: 3, completion_tokens: 6 });
  });

  it("goes on with the parts that answered, and asks once more for the rest", async () => {
    let calls = 0;
    const quiz = await generateQuiz(async (m) => {
      if (++calls === 2) throw new Error("busy");
      return write(m);
    }, request, unreadable);
    expect(quiz.questions).toHaveLength(18);
    expect(calls).toBe(4);
  });

  it("passes the AI's own error on when nothing answered", async () => {
    const busy = async () => {
      throw new Error("busy");
    };
    await expect(generateQuiz(busy, request)).rejects.toThrow("busy");
  });

  it("takes from every part of a long article", () => {
    const text = Array.from({ length: 200 }, (_, i) => `Paragraph ${i} ${"x".repeat(200)}`).join("\n");
    const short = condense(text, 8000);
    expect(short.length).toBeLessThanOrEqual(8000);
    for (const i of [1, 9, 19]) expect(short).toMatch(new RegExp(`Paragraph ${i}\\d `));
  });
});

describe("reading pages", () => {
  it("leaves out menus, scripts and comments and decodes signs", () => {
    const html = `<html><head><title>Tom &amp; Jerry &#8211; caf&eacute;</title><style>p{}</style></head><body><nav>Menu</nav><header>Top</header>
      <article><h1>Title</h1><p>One &lt;two&gt; <b>three</b></p><script>if(a<b)alert("</p>")</script><!-- hidden <p> -->
      <p>${"Real text. ".repeat(40)}</p></article><footer>End</footer></body></html>`;
    const a = pageToArticle(html);
    expect(a.title).toBe("Tom & Jerry – café");
    expect(a.content.split("\n").slice(0, 2)).toEqual(["Title", "One <two> three"]);
    expect(a.content).not.toMatch(/Menu|Top|End|alert|hidden/);
  });

  it("stays quick and sane with broken pages", () => {
    const start = Date.now();
    for (const bad of ["<script>", "<", "<!--", "<p>", "<article", "<article>", "</nav><nav>"]) {
      pageToArticle(bad.repeat(Math.floor(1_000_000 / bad.length)));
    }
    expect(Date.now() - start).toBeLessThan(15_000);
    expect(htmlToText("a < b and <nav>never closed")).toContain("never closed");
    expect(decodeEntities("&#x1F600;&#0;&unknown;&NBSP;x")).toBe("😀 &unknown; x");
  });
});

describe("export", () => {
  const [question] = parseQuiz(sheet(raw())).questions;
  const quiz = {
    title: '</title><script>alert("x")</script>',
    questions: [{ ...question, question_text: "</script><img src=x onerror=alert(1)>" } as DraftQuestion],
  };

  it("cannot be broken out of by its own texts", () => {
    const html = quizToHtml(quiz);
    expect(html).not.toContain("</script><img");
    expect(html).not.toContain("<script>alert");
    expect(html.match(/<\/script>/g)).toHaveLength(1);
    expect(quizToEmbed(quiz).match(/</g)).toHaveLength(2);
  });

  it("holds a script that can run, and gets a sensible name", () => {
    const script = quizToHtml(quiz).match(/<script>([\s\S]*)<\/script>/)![1];
    expect(() => new Function(script)).not.toThrow();
    expect(fileName("Ελιά & Λάδι")).toBe("quiz.html");
    expect(fileName("Dry Nose: normal?")).toBe("dry-nose-normal.html");
  });
});

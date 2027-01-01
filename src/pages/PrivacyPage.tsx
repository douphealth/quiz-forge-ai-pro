import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const SECTIONS: { title: string; points: string[] }[] = [
  {
    title: "With an account",
    points: [
      "We store your name, your e-mail address, and a hash of your password and of your recovery code. We cannot read either of them.",
      "We store your quizzes, the addresses of the sites you connect, and a list of what you did here: quizzes created, published or deleted, sites connected, and how much AI each quiz needed.",
      "When somebody takes one of your quizzes, we store the result and the time it took, without a name.",
      "We send no e-mails.",
    ],
  },
  {
    title: "Articles and AI",
    points: [
      "The text of an article is sent to the AI that writes the quiz. We keep the quiz and the address of the article, not the text.",
      "The free AI is Cloudflare Workers AI.",
      "With your own key, the text goes straight from your browser to OpenRouter, which passes it on to the model you chose. Your key is kept in your browser and is never sent to us.",
    ],
  },
  {
    title: "Cookies and your browser",
    points: [
      "One cookie keeps you signed in. There is no tracking and no advertising.",
      "Your browser also keeps your OpenRouter key if you enter one, your choice of light or dark, how often you took a quiz, and a quiz you have not saved yet until you close the tab.",
      "The typefaces of this site come from Google Fonts, so Google sees your network address when a page loads.",
    ],
  },
  {
    title: "Protection against misuse",
    points: [
      "To limit how often the service can be used, we keep a salted hash of your network address, and of the e-mail address used to sign in, for up to a day. The network address itself is not stored.",
    ],
  },
  {
    title: "Where it is, and how to delete it",
    points: [
      "Our server and its database run on Cloudflare.",
      "\"Delete my account\" in the settings removes your account and everything in it at once.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="border-b border-border px-4 sm:px-6 py-3 bg-background/80 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-3xl mx-auto">
          <Link to="/" className="font-display text-lg sm:text-xl font-bold tracking-tight text-foreground">
            QuizForge<span className="text-primary">AI</span>
          </Link>
        </div>
      </header>
      <main className="flex-1 max-w-3xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-12">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="space-y-6">
          <div className="space-y-2">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">Privacy</h1>
            <p className="text-sm sm:text-base text-muted-foreground">What QuizForge AI stores, where it goes, and how you remove it.</p>
          </div>
          {SECTIONS.map(({ title, points }) => (
            <Card key={title} className="border-border/50">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg">{title}</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="list-disc pl-5 space-y-2 text-sm text-muted-foreground leading-relaxed">
                  {points.map((point) => <li key={point}>{point}</li>)}
                </ul>
              </CardContent>
            </Card>
          ))}
        </motion.div>
      </main>
    </div>
  );
}

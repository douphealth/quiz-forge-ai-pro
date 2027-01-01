import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Zap, BookOpen, Brain, Loader2, Settings2, Key, Eye, EyeOff, Sparkles, Shield, Globe, CheckCircle2 } from "lucide-react";
import { FreeAllowance } from "@/components/quiz-generator/FreeAllowance";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { useOpenRouterKey } from "@/hooks/useOpenRouterKey";
import { useAllowance, useGenerateQuiz } from "@/hooks/useQuizGeneration";
import { useCreateQuiz } from "@/hooks/useQuizzes";
import { api } from "@/lib/api";
import { OPENROUTER_MODELS } from "@/lib/openrouter";
import { keepPreview } from "@/lib/quizSession";
import { errorText, withScheme } from "@/lib/utils";
import type { NewQuiz } from "@/shared/api";
import { useAuthStore } from "@/stores/authStore";
import heroIllustration from "@/assets/hero-illustration.webp";

type Provider = "free" | "openrouter" | "gemini" | "claude";

const modelsOf = (maker: string) => OPENROUTER_MODELS.filter((m) => m.value.startsWith(`${maker}/`));

const PRESET_MODELS: Record<Provider, { label: string; models: { value: string; label: string }[] }> = {
  free: { label: "Free AI", models: [] },
  openrouter: { label: "OpenRouter", models: [...OPENROUTER_MODELS, { value: "custom", label: "Custom model..." }] },
  gemini: { label: "Google Gemini", models: modelsOf("google") },
  claude: { label: "Anthropic Claude", models: modelsOf("anthropic") },
};

const Index = () => {
  const [url, setUrl] = useState("");
  const [stage, setStage] = useState<"reading" | "writing" | null>(null);
  const [provider, setProvider] = useState<Provider>("free");
  const [selectedModel, setSelectedModel] = useState(OPENROUTER_MODELS[0].value);
  const [customModel, setCustomModel] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [apiKey, setApiKey] = useOpenRouterKey();
  const [showApiKey, setShowApiKey] = useState(false);
  const navigate = useNavigate();
  const { user } = useAuth();
  const generateQuiz = useGenerateQuiz();
  const createQuiz = useCreateQuiz();

  const loading = stage !== null;
  const free = provider === "free";
  const { data: allowance } = useAllowance(showSettings && free);
  const effectiveModel = selectedModel === "custom" ? customModel : selectedModel;

  const handleProviderChange = (p: Provider) => {
    setProvider(p);
    setSelectedModel((PRESET_MODELS[p].models[0] ?? OPENROUTER_MODELS[0]).value);
    setCustomModel("");
  };

  /** Into the account of somebody who is signed in. Otherwise, or if that fails, it stays in this tab as a preview. */
  const keepQuiz = async (quiz: NewQuiz): Promise<string> => {
    if (!useAuthStore.getState().user) return keepPreview(quiz);
    try {
      return (await createQuiz.mutateAsync(quiz)).id;
    } catch {
      return keepPreview(quiz);
    }
  };

  const handleGenerate = async () => {
    if (!url.trim()) {
      toast({ title: "Please enter a WordPress URL", variant: "destructive" });
      return;
    }
    if (!free && !effectiveModel.trim()) {
      toast({ title: "Please select or enter a model", variant: "destructive" });
      return;
    }
    if (!free && !apiKey.trim()) {
      setShowSettings(true);
      toast({ title: "This model needs your OpenRouter key", description: "Enter your key, or choose the Free AI.", variant: "destructive" });
      return;
    }

    const source_url = withScheme(url);
    setStage("reading");
    try {
      const { title, content } = await api.article(source_url);
      setStage("writing");
      const quiz = await generateQuiz.mutateAsync({
        provider: free ? "free" : "openrouter",
        model: effectiveModel,
        title,
        content,
        count: 10,
        difficulty: "medium",
        types: ["multiple_choice"],
        language: "English",
        topics: [],
        source_url,
      });
      navigate(`/quiz/${await keepQuiz(quiz)}`);
    } catch (err) {
      toast({ title: "Failed to generate quiz", description: errorText(err), variant: "destructive", duration: 15000 });
    } finally {
      setStage(null);
    }
  };

  const features = [
    { icon: BookOpen, title: "Paste a URL", desc: "Drop any WordPress article link" },
    { icon: Brain, title: "AI Analyzes", desc: "Free AI writes the questions and checks the answers" },
    { icon: Zap, title: "Quiz Ready", desc: "Take it, edit it, embed it on your site" },
  ];

  const trustPoints = [
    "Every answer checked a second time by AI",
    "Bloom's Taxonomy aligned",
    "Detailed explanations for every question",
    "Export as HTML for any website",
  ];

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Header */}
      <header className="border-b border-border px-4 sm:px-6 py-3 bg-background/80 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-foreground">
            QuizForge<span className="text-primary">AI</span>
          </h1>
          <div className="flex items-center gap-2">
            {user ? (
              <Button variant="default" size="sm" onClick={() => navigate("/dashboard")} className="text-xs sm:text-sm">
                Dashboard
              </Button>
            ) : (
              <>
                <Button variant="ghost" size="sm" onClick={() => navigate("/auth/login")} className="text-xs sm:text-sm">
                  Sign in
                </Button>
                <Button variant="default" size="sm" onClick={() => navigate("/auth/signup")} className="text-xs sm:text-sm">
                  Get Started
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <main className="flex-1 flex flex-col">
        <section className="flex-1 flex items-center px-4 sm:px-6 py-10 sm:py-16 lg:py-20">
          <div className="max-w-6xl mx-auto w-full grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-16 items-center">
            {/* Left: Content */}
            <div className="space-y-6 sm:space-y-8 text-center lg:text-left order-2 lg:order-1">
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4 }}
              >
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs sm:text-sm font-medium border border-primary/20">
                  <Sparkles className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                  AI-Powered Quiz Generator
                </span>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.1 }}
                className="space-y-3 sm:space-y-4"
              >
                <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-foreground leading-[1.1]">
                  Turn any article into
                  <br />
                  <span className="bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
                    an interactive quiz
                  </span>
                </h2>
                <p className="text-sm sm:text-base lg:text-lg text-muted-foreground max-w-lg mx-auto lg:mx-0 leading-relaxed">
                  Paste a WordPress URL and get a beautiful embeddable quiz with detailed explanations in under a minute. Free, no account needed.
                </p>
              </motion.div>

              {/* URL Input */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.25 }}
                className="space-y-3 max-w-lg mx-auto lg:mx-0"
              >
                <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
                  <Input
                    aria-label="Article address"
                    placeholder="https://your-site.com/article..."
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && !loading && handleGenerate()}
                    className="h-11 sm:h-12 text-sm sm:text-base flex-1"
                    disabled={loading}
                  />
                  <Button
                    onClick={handleGenerate}
                    disabled={loading}
                    size="lg"
                    className="h-11 sm:h-12 px-5 sm:px-8 gap-2 font-semibold w-full sm:w-auto shrink-0"
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    {loading ? "Generating..." : "Generate Quiz"}
                  </Button>
                </div>

                {loading && (
                  <p className="text-xs sm:text-sm text-muted-foreground" role="status">
                    {stage === "reading"
                      ? "Reading the article..."
                      : `Writing the questions and checking each answer.${free ? " This usually takes 10 to 30 seconds." : ""}`}
                  </p>
                )}

                {/* Model toggle */}
                <button
                  onClick={() => setShowSettings(!showSettings)}
                  aria-expanded={showSettings}
                  className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  <Settings2 className="h-3.5 w-3.5" />
                  <span className="truncate max-w-[250px]">Model: {free ? "Free AI" : effectiveModel || "Select..."}</span>
                </button>

                {/* Settings panel */}
                <AnimatePresence>
                  {showSettings && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="rounded-xl border border-border bg-card p-3 sm:p-4 space-y-3 sm:space-y-4 text-left">
                        <div className="flex gap-1.5 sm:gap-2 flex-wrap">
                          {(Object.keys(PRESET_MODELS) as Provider[]).map((p) => (
                            <Button
                              key={p}
                              variant={provider === p ? "default" : "outline"}
                              size="sm"
                              onClick={() => handleProviderChange(p)}
                              className="text-xs h-8"
                            >
                              {PRESET_MODELS[p].label}
                            </Button>
                          ))}
                        </div>

                        {free ? (
                          <div className="space-y-1">
                            <p className="text-xs text-muted-foreground">Built-in AI — no account and no API key needed.</p>
                            <FreeAllowance allowance={allowance} />
                          </div>
                        ) : (
                          <>
                            <div className="space-y-1.5">
                              <Label htmlFor="homepage-model" className="text-xs sm:text-sm text-foreground">Model</Label>
                              <Select value={selectedModel} onValueChange={setSelectedModel}>
                                <SelectTrigger id="homepage-model" className="h-9 sm:h-10 text-sm">
                                  <SelectValue placeholder="Select a model" />
                                </SelectTrigger>
                                <SelectContent>
                                  {PRESET_MODELS[provider].models.map((m) => (
                                    <SelectItem key={m.value} value={m.value}>
                                      {m.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>

                            <div className="space-y-1.5">
                              <Label htmlFor="homepage-openrouter-key" className="flex items-center gap-1.5 text-xs sm:text-sm text-foreground">
                                <Key className="h-3.5 w-3.5 text-primary" />
                                OpenRouter API Key
                              </Label>
                              <div className="relative">
                                <Input
                                  id="homepage-openrouter-key"
                                  type={showApiKey ? "text" : "password"}
                                  placeholder="sk-or-v1-..."
                                  value={apiKey}
                                  onChange={(e) => setApiKey(e.target.value)}
                                  autoComplete="off"
                                  className="pr-10 font-mono text-xs sm:text-sm h-9 sm:h-10"
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowApiKey((v) => !v)}
                                  aria-label={showApiKey ? "Hide the key" : "Show the key"}
                                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                >
                                  {showApiKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                </button>
                              </div>
                              <p className="text-[10px] sm:text-xs text-muted-foreground">
                                Paste your OpenRouter key to use your own credits. It is kept in this browser and sent only to OpenRouter.
                              </p>
                            </div>

                            {selectedModel === "custom" && (
                              <div className="space-y-1.5">
                                <Label htmlFor="homepage-custom-model" className="text-xs sm:text-sm text-foreground">Custom Model ID</Label>
                                <Input
                                  id="homepage-custom-model"
                                  placeholder="e.g. mistralai/mistral-large-4-0"
                                  value={customModel}
                                  onChange={(e) => setCustomModel(e.target.value)}
                                  className="text-xs sm:text-sm h-9 sm:h-10"
                                />
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>

              {/* Trust points */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.5 }}
                className="space-y-2 max-w-lg mx-auto lg:mx-0"
              >
                {trustPoints.map((point, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs sm:text-sm text-muted-foreground">
                    <CheckCircle2 className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span>{point}</span>
                  </div>
                ))}
              </motion.div>
            </div>

            {/* Right: Hero Illustration */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="order-1 lg:order-2 flex justify-center"
            >
              <img
                src={heroIllustration}
                alt="AI Quiz Generation Illustration"
                width={1024}
                height={768}
                className="w-full max-w-[280px] sm:max-w-[360px] lg:max-w-[480px] h-auto drop-shadow-2xl"
              />
            </motion.div>
          </div>
        </section>

        {/* Feature cards */}
        <section className="px-4 sm:px-6 py-10 sm:py-16 bg-muted/30">
          <div className="max-w-5xl mx-auto">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.5 }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6"
            >
              {features.map((f, i) => (
                <Card key={i} className="border-border/50 bg-card hover:border-primary/20 hover:shadow-lg hover:shadow-primary/5 transition-all group">
                  <CardContent className="p-5 sm:p-6 text-center space-y-3">
                    <div className="mx-auto w-12 h-12 rounded-xl bg-gradient-to-br from-primary/10 to-accent/10 flex items-center justify-center group-hover:from-primary/20 group-hover:to-accent/20 transition-colors">
                      <f.icon className="h-6 w-6 text-primary" />
                    </div>
                    <h3 className="font-display text-base font-semibold">{f.title}</h3>
                    <p className="text-sm text-muted-foreground">{f.desc}</p>
                  </CardContent>
                </Card>
              ))}
            </motion.div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border px-4 sm:px-6 py-4 sm:py-6">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="font-display font-semibold text-foreground">QuizForge<span className="text-primary">AI</span></span>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1"><Shield className="h-3 w-3" /> Secure</span>
            <span className="flex items-center gap-1"><Globe className="h-3 w-3" /> Free AI, or your own model</span>
            <Link to="/privacy" className="hover:text-foreground hover:underline">Privacy</Link>
          </div>
          <span>© {new Date().getFullYear()} QuizForge AI</span>
        </div>
      </footer>
    </div>
  );
};

export default Index;

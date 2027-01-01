import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { X, Sparkles, Globe, Cpu, Key, Eye, EyeOff } from "lucide-react";
import { useQuizGenerationStore, type AIProvider } from "@/stores/quizGenerationStore";
import { useAllowance } from "@/hooks/useQuizGeneration";
import { useOpenRouterKey } from "@/hooks/useOpenRouterKey";
import { OPENROUTER_MODELS } from "@/lib/openrouter";
import type { QuestionType } from "@/shared/quiz";
import { useEffect, useState } from "react";
import { FreeAllowance } from "./FreeAllowance";

const QUESTION_TYPES: { id: QuestionType; label: string }[] = [
  { id: "multiple_choice", label: "Multiple Choice" },
  { id: "true_false", label: "True / False" },
  { id: "fill_blank", label: "Fill in the Blank" },
  { id: "short_answer", label: "Short Answer" },
];

const DIFFICULTIES = [
  { value: "easy", label: "Easy", color: "bg-emerald-500/10 text-emerald-600" },
  { value: "medium", label: "Medium", color: "bg-amber-500/10 text-amber-600" },
  { value: "hard", label: "Hard", color: "bg-rose-500/10 text-rose-600" },
  { value: "mixed", label: "Mixed", color: "bg-primary/10 text-primary" },
] as const;

const PROVIDER_INFO: Record<AIProvider, { label: string; icon: React.ReactNode; description: string }> = {
  free: {
    label: "Free AI",
    icon: <Sparkles className="h-4 w-4" />,
    description: "Built-in AI — no API key needed",
  },
  openrouter: {
    label: "OpenRouter",
    icon: <Globe className="h-4 w-4" />,
    description: "Claude, Gemini, GPT & more with your own key",
  },
};

const MIN_QUESTIONS = 3;
const MAX_QUESTIONS = 50;
/** Used only until the server has said how many the free AI writes at a time. */
const FREE_QUESTIONS = 20;

export function StepConfigureQuiz() {
  const store = useQuizGenerationStore();
  const { data: allowance } = useAllowance();
  const [apiKey, setApiKey] = useOpenRouterKey();
  const [topicInput, setTopicInput] = useState("");
  const [useCustomModel, setUseCustomModel] = useState(() => !OPENROUTER_MODELS.some((m) => m.value === store.model));
  const [showApiKey, setShowApiKey] = useState(false);
  const [lowered, setLowered] = useState(false);

  const { numQuestions, setField } = store;
  const maxQuestions = store.provider === "free" ? allowance?.max_questions ?? FREE_QUESTIONS : MAX_QUESTIONS;

  useEffect(() => {
    if (numQuestions > maxQuestions) {
      setField("numQuestions", maxQuestions);
      setLowered(true);
    }
  }, [numQuestions, maxQuestions, setField]);

  const toggleType = (id: QuestionType) => {
    const current = store.questionTypes;
    store.setField("questionTypes",
      current.includes(id) ? current.filter((t) => t !== id) : [...current, id]
    );
  };

  const addTopic = () => {
    if (topicInput.trim() && !store.focusTopics.includes(topicInput.trim())) {
      store.setField("focusTopics", [...store.focusTopics, topicInput.trim()]);
      setTopicInput("");
    }
  };

  const removeTopic = (t: string) => {
    store.setField("focusTopics", store.focusTopics.filter((x) => x !== t));
  };

  const switchProvider = (provider: AIProvider) => {
    store.setField("provider", provider);
    setLowered(false);
  };

  const switchToCustomModel = (custom: boolean) => {
    setUseCustomModel(custom);
    store.setField("model", custom ? "" : OPENROUTER_MODELS[0].value);
  };

  const canProceed =
    store.questionTypes.length > 0 && (store.provider === "free" || (!!apiKey.trim() && !!store.model.trim()));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-semibold">Configure Quiz</h2>
        <p className="text-sm text-muted-foreground mt-1">Customize how your quiz is generated.</p>
      </div>

      {/* Number of questions */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label>Number of Questions</Label>
          <span className="text-sm font-semibold text-primary">{store.numQuestions}</span>
        </div>
        <Slider
          aria-label="Number of questions"
          value={[store.numQuestions]}
          onValueChange={([v]) => { store.setField("numQuestions", v); setLowered(false); }}
          min={MIN_QUESTIONS}
          max={maxQuestions}
          step={1}
        />
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>{MIN_QUESTIONS}</span><span>{maxQuestions}</span>
        </div>
        {lowered && (
          <p className="text-xs text-muted-foreground" role="status">
            Set to {maxQuestions}: the free AI writes up to {maxQuestions} questions at a time.
          </p>
        )}
      </div>

      {/* Difficulty */}
      <div className="space-y-2">
        <Label>Difficulty</Label>
        <div className="flex gap-2 flex-wrap">
          {DIFFICULTIES.map((d) => (
            <button
              key={d.value}
              onClick={() => store.setField("difficulty", d.value)}
              aria-pressed={store.difficulty === d.value}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all border ${
                store.difficulty === d.value
                  ? `${d.color} border-current`
                  : "bg-muted/50 text-muted-foreground border-transparent hover:bg-muted"
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      {/* Question Types */}
      <div className="space-y-3">
        <Label>Question Types</Label>
        <div className="grid grid-cols-2 gap-2">
          {QUESTION_TYPES.map((qt) => (
            <label key={qt.id} className="flex items-center gap-2 p-3 rounded-lg border border-border hover:bg-muted/50 cursor-pointer transition-colors">
              <Checkbox
                checked={store.questionTypes.includes(qt.id)}
                onCheckedChange={() => toggleType(qt.id)}
              />
              <span className="text-sm">{qt.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* AI Provider & Model Selection */}
      <div className="space-y-3">
        <Label className="flex items-center gap-2">
          <Cpu className="h-4 w-4" />
          AI Provider & Model
        </Label>

        <Tabs value={store.provider} onValueChange={(v) => switchProvider(v as AIProvider)}>
          <TabsList className="grid w-full grid-cols-2">
            {(Object.keys(PROVIDER_INFO) as AIProvider[]).map((key) => (
              <TabsTrigger key={key} value={key} className="gap-2 text-xs sm:text-sm">
                {PROVIDER_INFO[key].icon}
                {PROVIDER_INFO[key].label}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="free" className="space-y-3 mt-3">
            <p className="text-xs text-muted-foreground">{PROVIDER_INFO.free.description}</p>
            <FreeAllowance allowance={allowance} />
          </TabsContent>

          <TabsContent value="openrouter" className="space-y-3 mt-3">
            <p className="text-xs text-muted-foreground">{PROVIDER_INFO.openrouter.description}</p>

            {/* OpenRouter API Key Input */}
            <div className="space-y-1.5 p-3 rounded-lg border border-border bg-muted/30">
              <Label htmlFor="openrouter-key" className="text-xs flex items-center gap-1.5">
                <Key className="h-3.5 w-3.5" />
                OpenRouter API Key
                <span className="text-muted-foreground font-normal">(needed for these models)</span>
              </Label>
              <div className="relative">
                <Input
                  id="openrouter-key"
                  type={showApiKey ? "text" : "password"}
                  placeholder="sk-or-v1-..."
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  autoComplete="off"
                  className="pr-9 font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowApiKey(!showApiKey)}
                  aria-label={showApiKey ? "Hide the key" : "Show the key"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Get your key at{" "}
                <a href="https://openrouter.ai/keys" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                  openrouter.ai/keys
                </a>
                . It is kept in this browser and sent only to OpenRouter.
              </p>
            </div>

            {!useCustomModel ? (
              <div className="space-y-2">
                <Select value={store.model} onValueChange={(v) => store.setField("model", v)}>
                  <SelectTrigger aria-label="Model">
                    <SelectValue placeholder="Select a model" />
                  </SelectTrigger>
                  <SelectContent>
                    {OPENROUTER_MODELS.map((m) => (
                      <SelectItem key={m.value} value={m.value}>
                        <span className="flex items-center gap-2">
                          {m.label}
                          {m.badge && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
                              {m.badge}
                            </span>
                          )}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <button className="text-xs text-primary hover:underline" onClick={() => switchToCustomModel(true)}>
                  Use custom model ID (any OpenRouter model)
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <Input
                  aria-label="Custom model ID"
                  placeholder="e.g. mistralai/mistral-large-4-0"
                  value={store.model}
                  onChange={(e) => store.setField("model", e.target.value)}
                />
                <p className="text-[11px] text-muted-foreground">
                  Enter any model ID from{" "}
                  <a href="https://openrouter.ai/models" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                    openrouter.ai/models
                  </a>
                </p>
                <button className="text-xs text-primary hover:underline" onClick={() => switchToCustomModel(false)}>
                  ← Back to preset models
                </button>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* Language */}
      <div className="space-y-2">
        <Label>Language</Label>
        <Select value={store.language} onValueChange={(v) => store.setField("language", v)}>
          <SelectTrigger aria-label="Language"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="English">English</SelectItem>
            <SelectItem value="Spanish">Spanish</SelectItem>
            <SelectItem value="French">French</SelectItem>
            <SelectItem value="German">German</SelectItem>
            <SelectItem value="Arabic">Arabic</SelectItem>
            <SelectItem value="Chinese">Chinese</SelectItem>
            <SelectItem value="Japanese">Japanese</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Focus Topics */}
      <div className="space-y-2">
        <Label htmlFor="focus-topic">Focus Topics (optional)</Label>
        <div className="flex gap-2">
          <Input
            id="focus-topic"
            placeholder="Add a topic..."
            value={topicInput}
            onChange={(e) => setTopicInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addTopic())}
          />
          <Button variant="secondary" size="sm" onClick={addTopic} disabled={!topicInput.trim()}>Add</Button>
        </div>
        {store.focusTopics.length > 0 && (
          <div className="flex gap-2 flex-wrap">
            {store.focusTopics.map((t) => (
              <Badge key={t} variant="secondary" className="gap-1">
                {t}
                <button onClick={() => removeTopic(t)} aria-label={`Remove ${t}`}><X className="h-3 w-3" /></button>
              </Badge>
            ))}
          </div>
        )}
      </div>

      <div className="flex justify-between">
        <Button variant="outline" onClick={store.prevStep}>Back</Button>
        <Button onClick={store.nextStep} disabled={!canProceed}>Continue</Button>
      </div>
    </div>
  );
}

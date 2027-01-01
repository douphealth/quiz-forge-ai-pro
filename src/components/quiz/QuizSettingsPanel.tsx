import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import { useUpdateQuiz } from "@/hooks/useQuizzes";
import { toast } from "@/hooks/use-toast";
import { quizSettings, type QuizSettings } from "@/lib/quizSession";
import { quizSettingsSchema } from "@/lib/validations";
import type { QuizConfig } from "@/shared/api";
import { Save, Loader2 } from "lucide-react";

interface QuizSettingsPanelProps {
  quizId: string;
  config: QuizConfig;
}

const TOGGLES = [
  { key: "shuffle_questions", label: "Shuffle Questions" },
  { key: "shuffle_answers", label: "Shuffle Answers" },
  { key: "show_correct_answers", label: "Show Correct Answers" },
  { key: "show_explanations", label: "Show Explanations" },
] as const;

export function QuizSettingsPanel({ quizId, config: savedConfig }: QuizSettingsPanelProps) {
  const updateQuiz = useUpdateQuiz();
  const [config, setConfig] = useState(() => quizSettings(savedConfig));

  const handleSave = () => {
    const checked = quizSettingsSchema.safeParse(config);
    if (checked.success === false) {
      toast({ title: "Settings not saved", description: checked.error.issues[0].message, variant: "destructive" });
      return;
    }
    updateQuiz.mutate(
      { id: quizId, config: { ...savedConfig, ...config } },
      { onSuccess: () => toast({ title: "Settings saved" }) },
    );
  };

  const updateField = <K extends keyof QuizSettings>(field: K, value: QuizSettings[K]) => {
    setConfig((prev) => ({ ...prev, [field]: value }));
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Quiz Settings</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Time Limit */}
          <div className="space-y-2">
            <Label htmlFor="time-limit">Time Limit (minutes)</Label>
            <Input
              id="time-limit"
              type="number"
              value={config.time_limit_minutes || ""}
              onChange={(e) => updateField("time_limit_minutes", e.target.value ? Number(e.target.value) : null)}
              placeholder="No limit"
              min={1}
              max={180}
            />
          </div>

          {/* Toggles */}
          <div className="space-y-4">
            {TOGGLES.map(({ key, label }) => (
              <div key={key} className="flex items-center justify-between">
                <Label htmlFor={key}>{label}</Label>
                <Switch
                  id={key}
                  checked={config[key]}
                  onCheckedChange={(v) => updateField(key, v)}
                />
              </div>
            ))}
          </div>

          {/* Passing Score */}
          <div className="space-y-2">
            <Label>Passing Score: {config.passing_score}%</Label>
            <Slider
              aria-label="Passing score in percent"
              value={[config.passing_score]}
              onValueChange={([v]) => updateField("passing_score", v)}
              min={0}
              max={100}
              step={5}
            />
          </div>

          {/* Max Attempts */}
          <div className="space-y-2">
            <Label htmlFor="max-attempts">Max Attempts (per device)</Label>
            <Input
              id="max-attempts"
              type="number"
              value={config.max_attempts || ""}
              onChange={(e) => updateField("max_attempts", e.target.value ? Number(e.target.value) : null)}
              placeholder="Unlimited"
              min={1}
              max={100}
            />
          </div>

          <p className="text-sm text-muted-foreground">
            A published quiz can be opened by anyone with the link, a draft only by you.
          </p>

          <Button onClick={handleSave} disabled={updateQuiz.isPending} className="gap-2">
            {updateQuiz.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Settings
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

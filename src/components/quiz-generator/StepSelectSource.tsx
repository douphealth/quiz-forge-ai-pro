import { useState } from "react";
import { Link } from "react-router-dom";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Globe, ClipboardPaste, Link2, Loader2, CheckCircle2 } from "lucide-react";
import { ContentBrowser } from "@/components/connections/ContentBrowser";
import { useConnections } from "@/hooks/useConnections";
import { useQuizGenerationStore, type QuizGenerationConfig } from "@/stores/quizGenerationStore";
import { api } from "@/lib/api";
import { errorText, withScheme } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";

export function StepSelectSource() {
  const { sourceType, sourceUrl, connectionId, pastedContent, contentTitle, contentBody, setField, nextStep } = useQuizGenerationStore();
  const { connections, isLoading } = useConnections();
  const [fetching, setFetching] = useState(false);

  const fetchArticle = async (address: string) => {
    if (fetching || !address.trim()) return;
    const url = withScheme(address);
    setField("sourceUrl", url);
    setFetching(true);
    try {
      const { title, content } = await api.article(url);
      setField("contentTitle", title);
      setField("contentBody", content);
      toast({ title: "Content fetched!", description: `"${title}" loaded successfully.` });
    } catch (err) {
      toast({ title: "Failed to fetch content", description: errorText(err), variant: "destructive" });
    } finally {
      setFetching(false);
    }
  };

  const canProceed = contentBody.trim().length >= 50;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-semibold">Select Content Source</h2>
        <p className="text-sm text-muted-foreground mt-1">Choose where to get the content for your quiz.</p>
      </div>

      <Tabs value={sourceType} onValueChange={(v) => setField("sourceType", v as QuizGenerationConfig["sourceType"])}>
        <TabsList className="grid grid-cols-3">
          <TabsTrigger value="url" className="gap-2"><Globe className="h-4 w-4" /> URL</TabsTrigger>
          <TabsTrigger value="connection" className="gap-2"><Link2 className="h-4 w-4" /> My sites</TabsTrigger>
          <TabsTrigger value="paste" className="gap-2"><ClipboardPaste className="h-4 w-4" /> Paste</TabsTrigger>
        </TabsList>

        <TabsContent value="url" className="space-y-4 mt-4">
          <div className="space-y-2">
            <Label htmlFor="article-url">WordPress Article URL</Label>
            <div className="flex gap-2">
              <Input
                id="article-url"
                placeholder="https://example.com/my-article"
                value={sourceUrl}
                onChange={(e) => setField("sourceUrl", e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && fetchArticle(sourceUrl)}
              />
              <Button onClick={() => fetchArticle(sourceUrl)} disabled={fetching || !sourceUrl.trim()} variant="secondary" className="gap-2 shrink-0">
                {fetching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Globe className="h-4 w-4" />}
                Fetch
              </Button>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="connection" className="space-y-4 mt-4">
          {connections.length > 0 ? (
            <>
              <Select value={connectionId ?? undefined} onValueChange={(v) => setField("connectionId", v)}>
                <SelectTrigger aria-label="Connected site"><SelectValue placeholder="Choose one of your sites" /></SelectTrigger>
                <SelectContent>
                  {connections.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.site_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {connectionId && (
                <div className="max-h-[350px] overflow-y-auto p-1">
                  <ContentBrowser connectionId={connectionId} onSelect={(post) => fetchArticle(post.url)} disabled={fetching} />
                </div>
              )}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {isLoading ? "Loading your sites..." : (
                <>
                  You have no connected site yet.{" "}
                  <Link to="/dashboard/connections" className="text-primary hover:underline font-medium">Add one</Link>
                  {" "}to pick from its newest posts here.
                </>
              )}
            </p>
          )}
        </TabsContent>

        <TabsContent value="paste" className="space-y-4 mt-4">
          <div className="space-y-2">
            <Label htmlFor="content-title">Content Title</Label>
            <Input
              id="content-title"
              placeholder="Article title"
              value={contentTitle}
              onChange={(e) => setField("contentTitle", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="content-text">Content</Label>
            <Textarea
              id="content-text"
              placeholder="Paste your article content here..."
              value={pastedContent}
              onChange={(e) => {
                setField("pastedContent", e.target.value);
                setField("contentBody", e.target.value);
              }}
              className="min-h-[200px]"
            />
          </div>
        </TabsContent>
      </Tabs>

      {contentBody && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-muted text-sm">
          <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
          <span className="min-w-0 break-words">
            <strong>{contentTitle || "Untitled"}</strong> — {contentBody.length.toLocaleString()} characters loaded
          </span>
        </div>
      )}

      <div className="flex justify-end">
        <Button onClick={nextStep} disabled={!canProceed || fetching}>
          Continue
        </Button>
      </div>
    </div>
  );
}

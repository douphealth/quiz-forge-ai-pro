import { fileName, quizToEmbed, quizToHtml, type ExportQuiz } from "@/shared/export-html";
import { toast } from "@/hooks/use-toast";
import { useCopy } from "./useCopy";

/** The quiz as a block to paste into a page, or as a file of its own. Both are made in the browser. */
export function useQuizExport(quiz: ExportQuiz) {
  const { copied, copy } = useCopy();

  const copyHtml = async () => {
    if (await copy(quizToEmbed(quiz))) {
      toast({ title: "HTML copied!", description: "Paste it into your WordPress page or any website." });
    }
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([quizToHtml(quiz)], { type: "text/html" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName(quiz.title);
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: "Downloaded!", description: "Open the HTML file in any browser or upload it to your website." });
  };

  return { copied, copyHtml, download };
}

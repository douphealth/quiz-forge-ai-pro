import { lazy, Suspense } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes, useParams } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import { queryClient } from "@/lib/queryClient";
import { useAuthStore } from "@/stores/authStore";
import { Loader2 } from "lucide-react";

// Lazy-loaded pages
const Index = lazy(() => import("./pages/Index"));
const LoginPage = lazy(() => import("./pages/auth/LoginPage"));
const SignupPage = lazy(() => import("./pages/auth/SignupPage"));
const RecoverPage = lazy(() => import("./pages/auth/RecoverPage"));
const DashboardLayout = lazy(() => import("@/components/layout/DashboardLayout").then((m) => ({ default: m.DashboardLayout })));
const DashboardHome = lazy(() => import("./pages/dashboard/DashboardHome"));
const ConnectionsPage = lazy(() => import("./pages/dashboard/ConnectionsPage"));
const GeneratePage = lazy(() => import("./pages/dashboard/GeneratePage"));
const QuizzesPage = lazy(() => import("./pages/dashboard/QuizzesPage"));
const QuizDetailPage = lazy(() => import("./pages/dashboard/QuizDetailPage"));
const AnalyticsPage = lazy(() => import("./pages/dashboard/AnalyticsPage"));
const ActivityPage = lazy(() => import("./pages/dashboard/ActivityPage"));
const SettingsPage = lazy(() => import("./pages/dashboard/SettingsPage"));
const QuizTakingPage = lazy(() => import("./pages/QuizTakingPage"));
const HistoryPage = lazy(() => import("./pages/HistoryPage"));
const PrivacyPage = lazy(() => import("./pages/PrivacyPage"));
const NotFound = lazy(() => import("./pages/NotFound"));

// Asked at once, while the first page is still loading.
useAuthStore.getState().refresh();

function PageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin text-primary" />
    </div>
  );
}

/** Old links to /quiz-preview/:id */
function ToQuiz() {
  const { id } = useParams<{ id: string }>();
  return <Navigate to={`/quiz/${id}`} replace />;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <ErrorBoundary>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              {/* Public */}
              <Route path="/" element={<Index />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/auth/login" element={<LoginPage />} />
              <Route path="/auth/signup" element={<SignupPage />} />
              <Route path="/auth/recover" element={<RecoverPage />} />
              <Route path="/auth/callback" element={<Navigate to="/auth/login" replace />} />

              {/* Dashboard (protected) */}
              <Route path="/dashboard" element={<DashboardLayout />}>
                <Route index element={<DashboardHome />} />
                <Route path="connections" element={<ConnectionsPage />} />
                <Route path="generate" element={<GeneratePage />} />
                <Route path="quizzes" element={<QuizzesPage />} />
                <Route path="quizzes/:id" element={<QuizDetailPage />} />
                <Route path="analytics" element={<AnalyticsPage />} />
                <Route path="activity" element={<ActivityPage />} />
                <Route path="settings" element={<SettingsPage />} />
              </Route>
              <Route path="/history" element={<AuthGuard><HistoryPage /></AuthGuard>} />

              {/* Public quiz taking */}
              <Route path="/quiz/:slug" element={<QuizTakingPage />} />
              <Route path="/quiz-preview/:id" element={<ToQuiz />} />

              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;

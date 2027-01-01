import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import { useReturnPath } from "@/hooks/useReturnPath";
import { errorText } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";
import { Loader2, Mail } from "lucide-react";
import { PasswordField } from "./PasswordField";

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const signIn = useAuthStore((s) => s.signIn);
  const navigate = useNavigate();
  const { returnPath, state } = useReturnPath();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await signIn({ email, password });
      navigate(returnPath, { replace: true });
    } catch (err) {
      toast({ title: "Login failed", description: errorText(err), variant: "destructive" });
      setLoading(false);
    }
  };

  return (
    <Card className="w-full max-w-md border-border/50">
      <CardHeader className="text-center space-y-2">
        <CardTitle className="font-display text-2xl">Welcome back</CardTitle>
        <CardDescription>Sign in to your QuizForge AI account</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleLogin} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required />
          </div>
          <PasswordField id="password" label="Password" value={password} onChange={setPassword} />
          <Button type="submit" className="w-full gap-2" disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
            Sign in
          </Button>
        </form>
      </CardContent>
      <CardFooter className="flex-col gap-2">
        <Link to="/auth/recover" state={state} className="text-sm text-primary hover:underline font-medium">Forgot password?</Link>
        <p className="text-sm text-muted-foreground">
          Don't have an account?{" "}
          <Link to="/auth/signup" state={state} className="text-primary hover:underline font-medium">Sign up</Link>
        </p>
      </CardFooter>
    </Card>
  );
}

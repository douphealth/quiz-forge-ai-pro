import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import { useReturnPath } from "@/hooks/useReturnPath";
import { errorText } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";
import { Loader2, UserPlus } from "lucide-react";
import { PasswordField } from "./PasswordField";
import { RecoveryCode } from "./RecoveryCode";

export function SignupForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState<string>();
  const signUp = useAuthStore((s) => s.signUp);
  const navigate = useNavigate();
  const { returnPath, state } = useReturnPath();

  const handleDone = () => navigate(returnPath, { replace: true });

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const code = await signUp({ email, password, full_name: fullName });
      if (code) setRecoveryCode(code);
      else handleDone();
    } catch (err) {
      toast({ title: "Signup failed", description: errorText(err), variant: "destructive" });
      setLoading(false);
    }
  };

  if (recoveryCode) {
    return (
      <Card className="w-full max-w-md border-border/50">
        <CardHeader className="text-center space-y-2">
          <CardTitle className="font-display text-2xl">Your recovery code</CardTitle>
          <CardDescription>Your account is ready and you are signed in</CardDescription>
        </CardHeader>
        <CardContent>
          <RecoveryCode code={recoveryCode} doneLabel="I have saved it, continue" onDone={handleDone} />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-md border-border/50">
      <CardHeader className="text-center space-y-2">
        <CardTitle className="font-display text-2xl">Create account</CardTitle>
        <CardDescription>Get started with QuizForge AI</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSignup} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Full Name</Label>
            <Input id="name" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="John Doe" autoComplete="name" maxLength={80} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required />
          </div>
          <PasswordField id="password" label="Password" value={password} onChange={setPassword} isNew />
          <Button type="submit" className="w-full gap-2" disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
            Create account
          </Button>
        </form>
      </CardContent>
      <CardFooter className="flex-col gap-2">
        <p className="text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link to="/auth/login" state={state} className="text-primary hover:underline font-medium">Sign in</Link>
        </p>
        <Link to="/privacy" className="text-xs text-muted-foreground hover:underline">Privacy: what we store and what we do not</Link>
      </CardFooter>
    </Card>
  );
}

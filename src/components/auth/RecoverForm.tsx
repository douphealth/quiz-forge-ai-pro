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
import { KeyRound, Loader2 } from "lucide-react";
import { PasswordField } from "./PasswordField";
import { RecoveryCode } from "./RecoveryCode";

export function RecoverForm() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [newCode, setNewCode] = useState<string>();
  const recover = useAuthStore((s) => s.recover);
  const navigate = useNavigate();
  const { returnPath, state } = useReturnPath();

  const handleDone = () => navigate(returnPath, { replace: true });

  const handleRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const next = await recover({ email, code, new_password: password });
      if (next) setNewCode(next);
      else handleDone();
    } catch (err) {
      toast({ title: "Password not changed", description: errorText(err), variant: "destructive" });
      setLoading(false);
    }
  };

  if (newCode) {
    return (
      <Card className="w-full max-w-md border-border/50">
        <CardHeader className="text-center space-y-2">
          <CardTitle className="font-display text-2xl">Your new recovery code</CardTitle>
          <CardDescription>Your password is changed and the old code no longer works</CardDescription>
        </CardHeader>
        <CardContent>
          <RecoveryCode code={newCode} doneLabel="I have saved it, continue" onDone={handleDone} />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-md border-border/50">
      <CardHeader className="text-center space-y-2">
        <CardTitle className="font-display text-2xl">Forgot password</CardTitle>
        <CardDescription>Choose a new one with the recovery code you got when you signed up</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleRecover} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="code">Recovery code</Label>
            <Input id="code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXXX-XXXXX-XXXXX-XXXXX" autoComplete="off" spellCheck={false} className="font-mono" required />
          </div>
          <PasswordField id="password" label="New password" value={password} onChange={setPassword} isNew />
          <Button type="submit" className="w-full gap-2" disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
            Change password
          </Button>
        </form>
      </CardContent>
      <CardFooter className="justify-center">
        <Link to="/auth/login" state={state} className="text-sm text-primary hover:underline font-medium">Back to sign in</Link>
      </CardFooter>
    </Card>
  );
}

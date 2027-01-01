import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { useAuth } from "@/hooks/useAuth";
import { api } from "@/lib/api";
import { errorText } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";
import { KeyRound, Loader2, LockKeyhole, Trash2, UserRound } from "lucide-react";
import { PasswordField } from "./PasswordField";
import { RecoveryCode } from "./RecoveryCode";

/** What the button is waiting for, if anything. */
type Busy = "password" | "code" | "delete" | null;

export function AccountCard() {
  const { user } = useAuth();
  const deleteAccount = useAuthStore((s) => s.deleteAccount);
  const [busy, setBusy] = useState<Busy>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [codePassword, setCodePassword] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [deletePassword, setDeletePassword] = useState("");

  const run = async (what: Busy, work: () => Promise<void>) => {
    setBusy(what);
    try {
      await work();
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(null);
    }
  };

  const handlePassword = (e: React.FormEvent) => {
    e.preventDefault();
    run("password", async () => {
      await api.changePassword({ current_password: currentPassword, new_password: newPassword });
      setCurrentPassword("");
      setNewPassword("");
      toast.success("Password changed. Your other devices are signed out.");
    });
  };

  const handleNewCode = (e: React.FormEvent) => {
    e.preventDefault();
    run("code", async () => {
      setRecoveryCode((await api.newRecoveryCode(codePassword)).recovery_code);
      setCodePassword("");
    });
  };

  const handleDelete = () =>
    run("delete", async () => {
      await deleteAccount(deletePassword);
      toast.success("Your account and all its data are deleted");
    });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <UserRound className="h-5 w-5 text-primary" />
          Account
        </CardTitle>
        <CardDescription className="break-words">Signed in as {user?.email}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <form onSubmit={handlePassword} className="space-y-4">
          <h3 className="font-display font-semibold">Change password</h3>
          <PasswordField id="current-password" label="Current password" value={currentPassword} onChange={setCurrentPassword} />
          <PasswordField id="new-password" label="New password" value={newPassword} onChange={setNewPassword} isNew />
          <Button type="submit" className="gap-2" disabled={!!busy}>
            {busy === "password" ? <Loader2 className="h-4 w-4 animate-spin" /> : <LockKeyhole className="h-4 w-4" />}
            Change password
          </Button>
        </form>

        <Separator />

        <div className="space-y-4">
          <h3 className="font-display font-semibold">New recovery code</h3>
          {recoveryCode ? (
            <RecoveryCode code={recoveryCode} doneLabel="I have saved it" onDone={() => setRecoveryCode("")} />
          ) : (
            <form onSubmit={handleNewCode} className="space-y-4">
              <p className="text-sm text-muted-foreground">
                If you lost your code, make a new one. The old code stops working.
              </p>
              <PasswordField id="code-password" label="Password" value={codePassword} onChange={setCodePassword} />
              <Button type="submit" variant="outline" className="gap-2" disabled={!!busy}>
                {busy === "code" ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                Make a new code
              </Button>
            </form>
          )}
        </div>

        <Separator />

        <div className="space-y-4">
          <h3 className="font-display font-semibold">Delete my account</h3>
          <p className="text-sm text-muted-foreground">
            Removes your account, your quizzes with their results, your connections and your history. Links to your quizzes stop working.
          </p>
          <PasswordField id="delete-password" label="Password" value={deletePassword} onChange={setDeletePassword} />
          <ConfirmDialog
            trigger={
              <Button variant="outline" className="gap-2 text-destructive" disabled={!!busy || !deletePassword}>
                {busy === "delete" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                Delete my account
              </Button>
            }
            title="Delete your account for good?"
            description="Everything in it is deleted at once. This cannot be undone."
            confirmText="Delete everything"
            onConfirm={handleDelete}
            variant="destructive"
          />
        </div>
      </CardContent>
    </Card>
  );
}

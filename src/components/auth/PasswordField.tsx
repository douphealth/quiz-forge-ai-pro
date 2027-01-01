import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/lib/password";

interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** A password that is being chosen now, in contrast to one that exists already. */
  isNew?: boolean;
}

export function PasswordField({ id, label, value, onChange, isNew }: PasswordFieldProps) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="password"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="••••••••"
        autoComplete={isNew ? "new-password" : "current-password"}
        required
        maxLength={PASSWORD_MAX}
        {...(isNew && { minLength: PASSWORD_MIN, "aria-describedby": `${id}-rule` })}
      />
      {isNew && <p id={`${id}-rule`} className="text-xs text-muted-foreground">At least {PASSWORD_MIN} characters</p>}
    </div>
  );
}

import { Alert, Button, Stack, TextInput } from "@mantine/core";
import { useState } from "react";

import { api, errorMessage } from "../../api/client";
import { AuthCard } from "./AuthCard";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [loading, setLoading] = useState(false);
  return (
    <AuthCard title="Mot de passe oublié" subtitle="Recevez un lien de réinitialisation par email.">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setLoading(true);
          try {
            const r = await api.post("/auth/password-reset/", { email });
            setMsg({ ok: true, text: r.data.detail });
          } catch (err) {
            setMsg({ ok: false, text: errorMessage(err) });
          } finally {
            setLoading(false);
          }
        }}
      >
        <Stack>
          {msg && <Alert color={msg.ok ? "green" : "red"}>{msg.text}</Alert>}
          <TextInput label="Email" type="email" required value={email} onChange={(e) => setEmail(e.currentTarget.value)} />
          <Button type="submit" loading={loading}>
            Envoyer le lien
          </Button>
        </Stack>
      </form>
    </AuthCard>
  );
}

import { Alert, Button, PasswordInput, Stack } from "@mantine/core";
import { useForm } from "@mantine/form";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { notifications } from "@mantine/notifications";

import { api, errorMessage } from "../../api/client";
import { AuthCard } from "./AuthCard";

export function SetPasswordPage({ mode }: { mode: "activate" | "reset" }) {
  const { uid, token } = useParams();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const form = useForm({
    initialValues: { password: "", confirm: "" },
    validate: {
      password: (v) => (v.length >= 8 ? null : "8 caractères minimum"),
      confirm: (v, all) => (v === all.password ? null : "Les mots de passe ne correspondent pas"),
    },
  });
  const submit = form.onSubmit(async ({ password }) => {
    setLoading(true);
    setError(null);
    try {
      await api.post("/auth/set-password/", { uid, token, password });
      notifications.show({ color: "green", message: "Mot de passe enregistré. Connectez-vous." });
      navigate("/login");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  });
  return (
    <AuthCard
      title={mode === "activate" ? "Activez votre compte" : "Nouveau mot de passe"}
      subtitle={mode === "activate" ? "Choisissez un mot de passe pour accéder à la plateforme." : undefined}
    >
      <form onSubmit={submit}>
        <Stack>
          {error && <Alert color="red">{error}</Alert>}
          <PasswordInput label="Mot de passe" autoComplete="new-password" {...form.getInputProps("password")} />
          <PasswordInput label="Confirmation" autoComplete="new-password" {...form.getInputProps("confirm")} />
          <Button type="submit" loading={loading}>
            Enregistrer
          </Button>
        </Stack>
      </form>
    </AuthCard>
  );
}

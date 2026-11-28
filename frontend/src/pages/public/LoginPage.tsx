import { Alert, Anchor, Button, Group, PasswordInput, Stack, Text, TextInput, Code } from "@mantine/core";
import { useForm } from "@mantine/form";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { errorMessage } from "../../api/client";
import { homeFor, useAuth } from "../../auth/AuthContext";
import { AuthCard } from "./AuthCard";

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const form = useForm({
    initialValues: { email: "", password: "" },
    validate: { email: (v) => (/^\S+@\S+$/.test(v) ? null : "Email invalide"), password: (v) => (v ? null : "Requis") },
  });

  const submit = form.onSubmit(async ({ email, password }) => {
    setError(null);
    setLoading(true);
    try {
      const user = await login(email.trim(), password);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from.startsWith(homeFor(user.role)) ? from : homeFor(user.role), { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  });

  return (
    <AuthCard
      title="Gestion des stages"
      subtitle="PFA / PFE : déclaration, encadrement et soutenances"
      footer={
        <Stack gap={4} align="center">
          <Text size="sm">
            Votre compte n'existe pas ?{" "}
            <Anchor component={Link} to="/request-access">
              Demander un accès
            </Anchor>
          </Text>
          {import.meta.env.DEV && (
            <Text size="xs" c="dimmed" ta="center">
              Démo : <Code>admin@demo.local</Code>, <Code>teacher1@demo.local</Code>, <Code>student1@demo.local</Code> · mot de passe <Code>Demo2026!</Code>
            </Text>
          )}
        </Stack>
      }
    >
      <form onSubmit={submit}>
        <Stack>
          {error && <Alert color="red">{error}</Alert>}
          <TextInput label="Email" placeholder="prenom.nom@ecole.ma" autoComplete="email" {...form.getInputProps("email")} />
          <PasswordInput label="Mot de passe" autoComplete="current-password" {...form.getInputProps("password")} />
          <Group justify="flex-end">
            <Anchor component={Link} to="/forgot-password" size="sm">
              Mot de passe oublié ?
            </Anchor>
          </Group>
          <Button type="submit" loading={loading} fullWidth>
            Se connecter
          </Button>
        </Stack>
      </form>
    </AuthCard>
  );
}

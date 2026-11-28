import { Alert, Button, SimpleGrid, Stack, TextInput } from "@mantine/core";
import { useForm } from "@mantine/form";
import { useState } from "react";

import { api, errorMessage, fieldErrors } from "../../api/client";
import { AuthCard } from "./AuthCard";

export function RequestAccessPage() {
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const form = useForm({
    initialValues: { first_name: "", last_name: "", email: "", student_number: "" },
    validate: {
      first_name: (v) => (v.trim() ? null : "Requis"),
      last_name: (v) => (v.trim() ? null : "Requis"),
      email: (v) => (/^\S+@\S+$/.test(v) ? null : "Email invalide"),
      student_number: (v) => (v.trim() ? null : "Requis"),
    },
  });
  return (
    <AuthCard title="Demande d'accès" subtitle="Pour les étudiants absents de la liste importée par l'administration.">
      {done ? (
        <Alert color="green">{done}</Alert>
      ) : (
        <form
          onSubmit={form.onSubmit(async (values) => {
            setError(null);
            try {
              const r = await api.post("/auth/request-access/", values);
              setDone(r.data.detail);
            } catch (e) {
              form.setErrors(fieldErrors(e));
              setError(errorMessage(e));
            }
          })}
        >
          <Stack>
            {error && <Alert color="red">{error}</Alert>}
            <SimpleGrid cols={2}>
              <TextInput label="Prénom" {...form.getInputProps("first_name")} />
              <TextInput label="Nom" {...form.getInputProps("last_name")} />
            </SimpleGrid>
            <TextInput label="Email" {...form.getInputProps("email")} />
            <TextInput label="Matricule" {...form.getInputProps("student_number")} />
            <Button type="submit">Envoyer la demande</Button>
          </Stack>
        </form>
      )}
    </AuthCard>
  );
}

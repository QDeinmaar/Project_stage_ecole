import { Alert, Button, Select, SimpleGrid, Stack, TextInput, Stepper, Text } from "@mantine/core";
import { useForm } from "@mantine/form";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { api, errorMessage, fieldErrors } from "../../api/client";
import { useDepartments } from "../../api/hooks";
import { useAuth } from "../../auth/AuthContext";
import { AuthCard } from "../public/AuthCard";

export function OnboardingPage() {
  const { user, reloadUser, logout } = useAuth();
  const navigate = useNavigate();
  const departments = useDepartments().data ?? [];
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const p = user?.student_profile;
  const form = useForm({
    initialValues: {
      first_name: user?.first_name ?? "", last_name: user?.last_name ?? "", phone: p?.phone ?? "",
      level: p?.level ?? "PFE", department: p?.department ? String(p.department.id) : "", program: p?.program ?? "",
    },
    validate: {
      first_name: (v) => (v.trim() ? null : "Requis"),
      last_name: (v) => (v.trim() ? null : "Requis"),
      phone: (v) => (/^\+?[0-9 .-]{8,20}$/.test(v) ? null : "Numéro invalide"),
      department: (v) => (v ? null : "Choisissez un département"),
    },
  });

  return (
    <AuthCard title="Bienvenue !" subtitle="Complétez votre profil avant de déclarer votre stage." footer={
      <Button variant="subtle" size="xs" onClick={logout} mx="auto" display="block">Se déconnecter</Button>
    }>
      <Stepper active={1} size="xs" mb="lg">
        <Stepper.Step label="Compte activé" />
        <Stepper.Step label="Profil" />
        <Stepper.Step label="Déclaration du stage" />
      </Stepper>
      <form
        onSubmit={form.onSubmit(async (v) => {
          setLoading(true);
          setError(null);
          try {
            await api.post("/me/onboarding/", { ...v, department: Number(v.department) });
            await reloadUser();
            navigate("/student/internship");
          } catch (e) {
            form.setErrors(fieldErrors(e));
            setError(errorMessage(e));
          } finally {
            setLoading(false);
          }
        })}
      >
        <Stack>
          {error && <Alert color="red">{error}</Alert>}
          <Text size="sm" c="dimmed">
            Matricule : {p?.student_number}
          </Text>
          <SimpleGrid cols={2}>
            <TextInput label="Prénom" {...form.getInputProps("first_name")} />
            <TextInput label="Nom" {...form.getInputProps("last_name")} />
          </SimpleGrid>
          <TextInput label="Téléphone" placeholder="+212 6 ..." {...form.getInputProps("phone")} />
          <SimpleGrid cols={2}>
            <Select label="Niveau" data={[{ value: "PFE", label: "PFE" }, { value: "PFA", label: "PFA" }]}
              allowDeselect={false} {...form.getInputProps("level")} />
            <Select label="Département" data={departments.map((d) => ({ value: String(d.id), label: `${d.code} - ${d.name}` }))}
              {...form.getInputProps("department")} />
          </SimpleGrid>
          <TextInput label="Filière" placeholder="Génie Logiciel" {...form.getInputProps("program")} />
          <Button type="submit" loading={loading}>
            Continuer
          </Button>
        </Stack>
      </form>
    </AuthCard>
  );
}

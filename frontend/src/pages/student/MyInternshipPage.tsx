import {
  Alert, Button, Card, Grid, Group, List, Loader, Modal, Select, SimpleGrid, Stack, TagsInput, Text, TextInput,
  Textarea, Title, ThemeIcon,
} from "@mantine/core";
import { DateInput } from "@mantine/dates";
import { useForm } from "@mantine/form";
import { IconAlertTriangle, IconCheck, IconPlus, IconSend } from "@tabler/icons-react";
import dayjs from "dayjs";
import { useEffect, useMemo, useState } from "react";
import { useDebouncedValue } from "@mantine/hooks";

import { api, fieldErrors } from "../../api/client";
import { useAction, useCompanies, useMyInternship } from "../../api/hooks";
import type { Company, InternshipDetail } from "../../api/types";
import { Documents } from "../../components/Documents";
import { DefenseCard, HistoryTimeline, InternshipSummary, RejectionAlert } from "../../components/InternshipBlocks";
import { PageHeader } from "../../components/PageHeader";
import { StatusBadge } from "../../components/StatusBadge";

const toDate = (s?: string | null) => (s ? dayjs(s).toDate() : null);
const toIso = (d: Date | null) => (d ? dayjs(d).format("YYYY-MM-DD") : null);

function CompanyPicker({ value, onChange, initial }: {
  value: number | null; onChange: (c: Company | null) => void; initial: Company | null;
}) {
  const [search, setSearch] = useState("");
  const [debounced] = useDebouncedValue(search, 250);
  const { data = [] } = useCompanies(debounced);
  const [extra, setExtra] = useState<Company | null>(initial);
  const [modal, setModal] = useState(false);
  const all = useMemo(() => {
    const m = new Map<number, Company>();
    [...(extra ? [extra] : []), ...data].forEach((c) => m.set(c.id, c));
    return [...m.values()];
  }, [data, extra]);
  const form = useForm({ initialValues: { name: "", city: "", sector: "", website: "" } });
  const create = useAction((v: typeof form.values) => api.post<Company>("/companies/", v).then((r) => r.data), {
    invalidate: [["companies"]],
    onSuccess: (c) => {
      setExtra(c);
      onChange(c);
      setModal(false);
    },
  });

  return (
    <>
      <Group align="flex-end" gap="xs" wrap="nowrap">
        <Select
          label="Entreprise d'accueil" placeholder="Rechercher une entreprise" searchable clearable style={{ flex: 1 }}
          data={all.map((c) => ({ value: String(c.id), label: c.city ? `${c.name} (${c.city})` : c.name }))}
          value={value ? String(value) : null} onSearchChange={setSearch} nothingFoundMessage="Aucune entreprise : ajoutez-la"
          onChange={(v) => onChange(all.find((c) => String(c.id) === v) ?? null)}
        />
        <Button variant="light" leftSection={<IconPlus size={16} />} onClick={() => { form.reset(); form.setFieldValue("name", search); setModal(true); }}>
          Nouvelle
        </Button>
      </Group>
      <Modal opened={modal} onClose={() => setModal(false)} title="Ajouter une entreprise">
        <form onSubmit={form.onSubmit((v) => create.mutate(v))}>
          <Stack>
            <TextInput label="Nom" required {...form.getInputProps("name")} />
            <SimpleGrid cols={2}>
              <TextInput label="Ville" {...form.getInputProps("city")} />
              <TextInput label="Secteur" {...form.getInputProps("sector")} />
            </SimpleGrid>
            <TextInput label="Site web" placeholder="https://" {...form.getInputProps("website")} />
            <Button type="submit" loading={create.isPending}>
              Ajouter
            </Button>
          </Stack>
        </form>
      </Modal>
    </>
  );
}

function DeclarationForm({ i }: { i: InternshipDetail }) {
  const form = useForm({
    initialValues: {
      company_id: i.company?.id ?? null as number | null, title: i.title ?? "", description: i.description ?? "",
      tags: i.tags ?? [], start_date: toDate(i.start_date), end_date: toDate(i.end_date),
      host_name: i.host_name ?? "", host_position: i.host_position ?? "", host_email: i.host_email ?? "",
      host_phone: i.host_phone ?? "",
    },
    validate: {
      host_email: (v) => (!v || /^\S+@\S+\.\S+$/.test(v) ? null : "Email invalide"),
      end_date: (v, all) => (v && all.start_date && v <= all.start_date ? "Doit être après la date de début" : null),
    },
  });
  useEffect(() => {
    form.resetDirty();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i.updated_at]);

  const save = useAction(
    (v: typeof form.values) =>
      api.patch(`/internships/${i.id}/`, { ...v, start_date: toIso(v.start_date), end_date: toIso(v.end_date) }),
    { success: "Brouillon enregistré." },
  );
  const submit = useAction(() => api.post(`/internships/${i.id}/submit/`), { success: "Déclaration soumise." });

  return (
    <form
      onSubmit={form.onSubmit((v) =>
        save.mutate(v, { onError: (e) => form.setErrors(fieldErrors(e)) }),
      )}
    >
      <Stack>
        <CompanyPicker value={form.values.company_id} initial={i.company}
          onChange={(c) => form.setFieldValue("company_id", c?.id ?? null)} />
        <TextInput label="Sujet du stage" placeholder="Ex. Plateforme de gestion des réclamations" {...form.getInputProps("title")} />
        <Textarea label="Description" autosize minRows={3} {...form.getInputProps("description")} />
        <TagsInput label="Technologies / domaines" description="Aide à choisir un encadrant compétent (Entrée pour valider)"
          placeholder="react, django, data..." maxTags={10} {...form.getInputProps("tags")} />
        <SimpleGrid cols={{ base: 1, sm: 2 }}>
          <DateInput label="Date de début" valueFormat="DD/MM/YYYY" clearable {...form.getInputProps("start_date")} />
          <DateInput label="Date de fin" valueFormat="DD/MM/YYYY" clearable {...form.getInputProps("end_date")} />
        </SimpleGrid>
        <Title order={5} mt="xs">
          Encadrant en entreprise
        </Title>
        <SimpleGrid cols={{ base: 1, sm: 2 }}>
          <TextInput label="Nom complet" {...form.getInputProps("host_name")} />
          <TextInput label="Fonction" {...form.getInputProps("host_position")} />
          <TextInput label="Email" {...form.getInputProps("host_email")} />
          <TextInput label="Téléphone" {...form.getInputProps("host_phone")} />
        </SimpleGrid>
        <Group justify="flex-end" mt="sm">
          <Button type="submit" variant="default" loading={save.isPending}>
            Enregistrer le brouillon
          </Button>
          <Button leftSection={<IconSend size={16} />} loading={submit.isPending} disabled={form.isDirty() || i.missing.length > 0}
            onClick={() => submit.mutate()} title={form.isDirty() ? "Enregistrez d'abord vos modifications" : undefined}>
            Soumettre à l'administration
          </Button>
        </Group>
      </Stack>
    </form>
  );
}

function Checklist({ i }: { i: InternshipDetail }) {
  if (!["DRAFT", "REJECTED"].includes(i.status)) return null;
  const ok = i.missing.length === 0;
  return (
    <Alert color={ok ? "green" : "yellow"} icon={ok ? <IconCheck /> : <IconAlertTriangle />}
      title={ok ? "Dossier complet : vous pouvez le soumettre" : "Éléments manquants avant soumission"}>
      {!ok && (
        <List size="sm">
          {i.missing.map((m) => (
            <List.Item key={m}>{m}</List.Item>
          ))}
        </List>
      )}
    </Alert>
  );
}

export function MyInternshipPage() {
  const { data: i, isLoading } = useMyInternship();
  const create = useAction(() => api.post("/internships/", {}), { success: "Brouillon créé." });
  const submitReport = useAction(() => api.post(`/internships/${i!.id}/submit_report/`), { success: "Rapport déposé." });

  if (isLoading) return <Loader />;
  if (!i)
    return (
      <>
        <PageHeader title="Mon stage" />
        <Card withBorder radius="md" p="xl" maw={560}>
          <Stack align="flex-start">
            <ThemeIcon size={48} radius="md" variant="light">
              <IconPlus />
            </ThemeIcon>
            <Title order={4}>Déclarez votre stage</Title>
            <Text c="dimmed" size="sm">
              Renseignez l'entreprise, le sujet et l'encadrant en entreprise, puis téléversez la convention de stage signée.
            </Text>
            <Button onClick={() => create.mutate()} loading={create.isPending}>
              Commencer la déclaration
            </Button>
          </Stack>
        </Card>
      </>
    );

  const editable = ["DRAFT", "REJECTED"].includes(i.status);
  const canReport = ["IN_PROGRESS", "REPORT_SUBMITTED"].includes(i.status);
  const hasReport = i.documents.some((d) => d.kind === "REPORT");
  const allowedKinds = canReport ? ["REPORT", "ATTESTATION", "CONVENTION", "OTHER"] : ["CONVENTION", "ATTESTATION", "OTHER"];

  return (
    <>
      <PageHeader title="Mon stage" subtitle={i.session_label} actions={<StatusBadge status={i.status} size="lg" />} />
      <Grid>
        <Grid.Col span={{ base: 12, lg: 8 }}>
          <Stack>
            <RejectionAlert i={i} />
            <Checklist i={i} />
            {i.status === "IN_PROGRESS" && (
              <Alert color="violet" title="Dépôt du rapport">
                <Text size="sm" mb="sm">
                  Téléversez votre rapport final (type « Rapport »), puis confirmez le dépôt.
                </Text>
                <Button size="xs" color="violet" disabled={!hasReport} loading={submitReport.isPending} onClick={() => submitReport.mutate()}>
                  Confirmer le dépôt du rapport
                </Button>
              </Alert>
            )}
            <DefenseCard i={i} />
            {editable ? (
              <Card withBorder radius="md" p="lg">
                <Title order={4} mb="md">
                  Déclaration
                </Title>
                <DeclarationForm i={i} />
              </Card>
            ) : (
              <InternshipSummary i={i} />
            )}
            <Card withBorder radius="md" p="lg">
              <Title order={4} mb="md">
                Documents
              </Title>
              <Documents internshipId={i.id} documents={i.documents} canUpload={i.status !== "DEFENDED"} allowedKinds={allowedKinds}
                canDelete={(d) => d.status !== "ACCEPTED" && i.status !== "DEFENDED"} />
            </Card>
          </Stack>
        </Grid.Col>
        <Grid.Col span={{ base: 12, lg: 4 }}>
          <Card withBorder radius="md" p="lg">
            <Title order={4} mb="md">
              Historique
            </Title>
            <HistoryTimeline i={i} />
          </Card>
        </Grid.Col>
      </Grid>
    </>
  );
}

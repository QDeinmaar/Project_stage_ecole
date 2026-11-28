import {
  ActionIcon, Alert, Badge, Button, Card, Code, FileButton, Group, List, Loader, Modal, Select, SimpleGrid, Stack, Table,
  Text, TextInput, Tooltip, SegmentedControl,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import { useDebouncedValue } from "@mantine/hooks";
import { IconFileImport, IconMailForward, IconPlus, IconSearch, IconUserCheck } from "@tabler/icons-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";

import { api, fieldErrors } from "../../api/client";
import { useAction, useDepartments, useStudents } from "../../api/hooks";
import type { ImportReport } from "../../api/types";
import { PageHeader } from "../../components/PageHeader";
import { fmtDate } from "../../utils/format";

function ImportModal({ onClose }: { onClose: () => void }) {
  const [report, setReport] = useState<ImportReport | null>(null);
  const run = useAction(
    (file: File) => {
      const fd = new FormData();
      fd.append("file", file);
      return api.post<ImportReport>("/students/import_csv/", fd).then((r) => r.data);
    },
    { invalidate: [["students"], ["dashboard"]], onSuccess: setReport },
  );
  return (
    <Modal opened onClose={onClose} title="Importer des étudiants (CSV)" size="lg">
      <Stack>
        <Text size="sm">
          Fichier CSV séparé par <Code>;</Code> ou <Code>,</Code> avec une ligne d'en-tête. Chaque étudiant créé reçoit un email
          d'invitation pour choisir son mot de passe.
        </Text>
        <Code block>student_number;first_name;last_name;email;level;department;program{"\n"}E2026101;Imane;Berrada;imane@ecole.ma;PFE;GI;Génie Logiciel</Code>
        <Text size="xs" c="dimmed">level : PFE ou PFA · department : code d'un département existant · un exemple est fourni dans backend/sample_data/students_import.csv</Text>
        <FileButton onChange={(f) => f && run.mutate(f)} accept=".csv,text/csv">
          {(props) => <Button {...props} leftSection={<IconFileImport size={16} />} loading={run.isPending}>Choisir le fichier CSV</Button>}
        </FileButton>
        {report && (
          <Alert color={report.errors.length ? "yellow" : "green"} title={`${report.created} créé(s), ${report.skipped} ignoré(s)`}>
            {report.errors.length > 0 && (
              <List size="sm">
                {report.errors.map((e: any, k: number) => <List.Item key={k}>Ligne {e.line} : {e.error}</List.Item>)}
              </List>
            )}
          </Alert>
        )}
      </Stack>
    </Modal>
  );
}

function AddStudentModal({ onClose }: { onClose: () => void }) {
  const departments = useDepartments().data ?? [];
  const form = useForm({
    initialValues: { first_name: "", last_name: "", email: "", student_number: "", level: "PFE", department: null as string | null, program: "" },
  });
  const create = useAction(
    (v: typeof form.values) => api.post("/students/", { ...v, department: v.department ? Number(v.department) : null }),
    { success: "Étudiant créé, invitation envoyée.", invalidate: [["students"], ["dashboard"]], onSuccess: onClose },
  );
  return (
    <Modal opened onClose={onClose} title="Nouvel étudiant">
      <form onSubmit={form.onSubmit((v) => create.mutate(v, { onError: (e) => form.setErrors(fieldErrors(e)) }))}>
        <Stack>
          <SimpleGrid cols={2}>
            <TextInput label="Prénom" required {...form.getInputProps("first_name")} />
            <TextInput label="Nom" required {...form.getInputProps("last_name")} />
          </SimpleGrid>
          <TextInput label="Email" required type="email" {...form.getInputProps("email")} />
          <SimpleGrid cols={2}>
            <TextInput label="Matricule" required {...form.getInputProps("student_number")} />
            <Select label="Niveau" data={["PFE", "PFA"]} allowDeselect={false} {...form.getInputProps("level")} />
          </SimpleGrid>
          <SimpleGrid cols={2}>
            <Select label="Département" clearable data={departments.map((d) => ({ value: String(d.id), label: d.code }))} {...form.getInputProps("department")} />
            <TextInput label="Filière" {...form.getInputProps("program")} />
          </SimpleGrid>
          <Button type="submit" loading={create.isPending}>Créer et inviter</Button>
        </Stack>
      </form>
    </Modal>
  );
}

export function StudentsPage() {
  const [params, setParams] = useSearchParams();
  const pending = params.get("pending") === "1";
  const [search, setSearch] = useState("");
  const [debounced] = useDebouncedValue(search, 300);
  const [modal, setModal] = useState<"import" | "add" | null>(null);
  const { data = [], isLoading } = useStudents({ search: debounced || undefined, is_active: pending ? "false" : "true" });
  const invite = useAction((id: number) => api.post(`/students/${id}/invite/`), { success: "Invitation renvoyée.", invalidate: [["students"]] });
  const approve = useAction((id: number) => api.post(`/students/${id}/approve/`), {
    success: "Compte approuvé, invitation envoyée.", invalidate: [["students"], ["dashboard"]],
  });

  return (
    <>
      <PageHeader title="Étudiants" subtitle={`${data.length} étudiant(s)`}
        actions={
          <>
            <Button variant="default" leftSection={<IconFileImport size={16} />} onClick={() => setModal("import")}>Importer CSV</Button>
            <Button leftSection={<IconPlus size={16} />} onClick={() => setModal("add")}>Ajouter</Button>
          </>
        } />
      <Card withBorder radius="md" p="md" mb="md">
        <Group>
          <TextInput placeholder="Nom, email, matricule..." leftSection={<IconSearch size={16} />} value={search}
            onChange={(e) => setSearch(e.currentTarget.value)} style={{ flex: 1 }} />
          <SegmentedControl value={pending ? "pending" : "active"} onChange={(v) => setParams(v === "pending" ? { pending: "1" } : {})}
            data={[{ value: "active", label: "Comptes" }, { value: "pending", label: "Demandes d'accès" }]} />
        </Group>
      </Card>
      <Card withBorder radius="md" p={0}>
        {isLoading ? <Loader m="md" /> : (
          <Table.ScrollContainer minWidth={800}>
            <Table highlightOnHover>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Matricule</Table.Th><Table.Th>Nom</Table.Th><Table.Th>Niveau</Table.Th>
                  <Table.Th>Département</Table.Th><Table.Th>Compte</Table.Th><Table.Th />
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {data.length === 0 && (
                  <Table.Tr><Table.Td colSpan={6}><Text c="dimmed" ta="center" py="lg">{pending ? "Aucune demande en attente." : "Aucun étudiant."}</Text></Table.Td></Table.Tr>
                )}
                {data.map((s) => (
                  <Table.Tr key={s.id}>
                    <Table.Td><Text size="sm" ff="monospace">{s.student_number}</Text></Table.Td>
                    <Table.Td><Text size="sm" fw={500}>{s.full_name}</Text><Text size="xs" c="dimmed">{s.email}</Text></Table.Td>
                    <Table.Td>{s.level}</Table.Td>
                    <Table.Td>{s.department_code ?? "—"}</Table.Td>
                    <Table.Td>
                      {!s.is_active ? <Badge color="teal" variant="light">Demande</Badge>
                        : !s.has_password ? <Tooltip label={s.invited_at ? `Invité le ${fmtDate(s.invited_at)}` : "Jamais invité"}><Badge color="yellow" variant="light">Invitation en attente</Badge></Tooltip>
                        : !s.onboarding_completed ? <Badge color="blue" variant="light">Profil incomplet</Badge>
                        : <Badge color="green" variant="light">Actif</Badge>}
                    </Table.Td>
                    <Table.Td>
                      <Group gap={4} justify="flex-end">
                        {!s.is_active ? (
                          <Button size="xs" leftSection={<IconUserCheck size={14} />} onClick={() => approve.mutate(s.id)}>Approuver</Button>
                        ) : !s.has_password && (
                          <Tooltip label="Renvoyer l'invitation">
                            <ActionIcon variant="subtle" onClick={() => invite.mutate(s.id)}><IconMailForward size={16} /></ActionIcon>
                          </Tooltip>
                        )}
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        )}
      </Card>
      {modal === "import" && <ImportModal onClose={() => setModal(null)} />}
      {modal === "add" && <AddStudentModal onClose={() => setModal(null)} />}
    </>
  );
}

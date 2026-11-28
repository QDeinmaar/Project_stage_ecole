import { ActionIcon, Badge, Button, Card, Group, Modal, NumberInput, SimpleGrid, Stack, Switch, Table, Tabs, Text, TextInput } from "@mantine/core";
import { DateInput } from "@mantine/dates";
import { useForm } from "@mantine/form";
import { IconPencil, IconPlus, IconTrash } from "@tabler/icons-react";
import dayjs from "dayjs";
import { useState } from "react";

import { api, fieldErrors } from "../../api/client";
import { useAction, useDepartments, useRooms, useSessions } from "../../api/hooks";
import type { AcademicSession, Department, Room } from "../../api/types";
import { PageHeader } from "../../components/PageHeader";
import { fmtDate } from "../../utils/format";

const DATE_FIELDS = ["start_date", "end_date", "declaration_deadline", "report_deadline", "defense_start", "defense_end"] as const;
const DATE_LABELS: Record<string, string> = {
  start_date: "Début de session", end_date: "Fin de session", declaration_deadline: "Limite de déclaration",
  report_deadline: "Limite de dépôt du rapport", defense_start: "Début des soutenances", defense_end: "Fin des soutenances",
};

function SessionModal({ session, onClose }: { session: AcademicSession | null; onClose: () => void }) {
  const init: Record<string, any> = { label: session?.label ?? "", is_current: session?.is_current ?? true };
  DATE_FIELDS.forEach((f) => (init[f] = session?.[f] ? dayjs(session[f]).toDate() : null));
  const form = useForm({ initialValues: init });
  const save = useAction(
    (v: Record<string, any>) => {
      const body = { ...v };
      DATE_FIELDS.forEach((f) => (body[f] = v[f] ? dayjs(v[f]).format("YYYY-MM-DD") : null));
      return session ? api.patch(`/sessions/${session.id}/`, body) : api.post("/sessions/", body);
    },
    { success: "Session enregistrée.", invalidate: [["sessions"], ["dashboard"]], onSuccess: onClose },
  );
  return (
    <Modal opened onClose={onClose} title={session ? "Modifier la session" : "Nouvelle session"} size="lg">
      <form onSubmit={form.onSubmit((v) => save.mutate(v, { onError: (e) => form.setErrors(fieldErrors(e)) }))}>
        <Stack>
          <TextInput label="Libellé" placeholder="Stages 2026-2027" required {...form.getInputProps("label")} />
          <SimpleGrid cols={{ base: 1, sm: 2 }}>
            {DATE_FIELDS.map((f) => <DateInput key={f} label={DATE_LABELS[f]} valueFormat="DD/MM/YYYY" required {...form.getInputProps(f)} />)}
          </SimpleGrid>
          <Switch label="Session en cours (une seule à la fois)" {...form.getInputProps("is_current", { type: "checkbox" })} />
          <Button type="submit" loading={save.isPending}>Enregistrer</Button>
        </Stack>
      </form>
    </Modal>
  );
}

function SimpleCrud<T extends { id: number }>({ items, columns, fields, endpoint, queryKey, title }: {
  items: T[]; columns: { label: string; render: (t: T) => React.ReactNode }[];
  fields: { name: string; label: string; type?: "number" | "switch" }[]; endpoint: string; queryKey: string; title: string;
}) {
  const [editing, setEditing] = useState<T | null | undefined>(undefined);
  const form = useForm<Record<string, any>>({ initialValues: {} });
  const open = (t: T | null) => {
    const v: Record<string, any> = {};
    fields.forEach((f) => (v[f.name] = t ? (t as any)[f.name] : f.type === "switch" ? true : f.type === "number" ? 20 : ""));
    form.setValues(v);
    form.setErrors({});
    setEditing(t);
  };
  const save = useAction(
    (v: Record<string, any>) => (editing ? api.patch(`/${endpoint}/${editing.id}/`, v) : api.post(`/${endpoint}/`, v)),
    { success: "Enregistré.", invalidate: [[queryKey]], onSuccess: () => setEditing(undefined) },
  );
  const remove = useAction((id: number) => api.delete(`/${endpoint}/${id}/`), { success: "Supprimé.", invalidate: [[queryKey]] });
  return (
    <Card withBorder radius="md" p={0}>
      <Group justify="flex-end" p="sm">
        <Button size="xs" leftSection={<IconPlus size={14} />} onClick={() => open(null)}>Ajouter</Button>
      </Group>
      <Table>
        <Table.Thead><Table.Tr>{columns.map((c) => <Table.Th key={c.label}>{c.label}</Table.Th>)}<Table.Th /></Table.Tr></Table.Thead>
        <Table.Tbody>
          {items.map((t) => (
            <Table.Tr key={t.id}>
              {columns.map((c) => <Table.Td key={c.label}>{c.render(t)}</Table.Td>)}
              <Table.Td>
                <Group gap={4} justify="flex-end">
                  <ActionIcon variant="subtle" onClick={() => open(t)}><IconPencil size={16} /></ActionIcon>
                  <ActionIcon variant="subtle" color="red" onClick={() => remove.mutate(t.id)}><IconTrash size={16} /></ActionIcon>
                </Group>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <Modal opened={editing !== undefined} onClose={() => setEditing(undefined)} title={title}>
        <form onSubmit={form.onSubmit((v) => save.mutate(v, { onError: (e) => form.setErrors(fieldErrors(e)) }))}>
          <Stack>
            {fields.map((f) =>
              f.type === "number" ? <NumberInput key={f.name} label={f.label} min={0} {...form.getInputProps(f.name)} />
              : f.type === "switch" ? <Switch key={f.name} label={f.label} {...form.getInputProps(f.name, { type: "checkbox" })} />
              : <TextInput key={f.name} label={f.label} {...form.getInputProps(f.name)} />,
            )}
            <Button type="submit" loading={save.isPending}>Enregistrer</Button>
          </Stack>
        </form>
      </Modal>
    </Card>
  );
}

export function SettingsPage() {
  const sessions = useSessions().data ?? [];
  const departments = useDepartments().data ?? [];
  const rooms = useRooms().data ?? [];
  const [editing, setEditing] = useState<AcademicSession | null | undefined>(undefined);
  return (
    <>
      <PageHeader title="Paramètres" />
      <Tabs defaultValue="sessions">
        <Tabs.List mb="md">
          <Tabs.Tab value="sessions">Sessions</Tabs.Tab>
          <Tabs.Tab value="rooms">Salles</Tabs.Tab>
          <Tabs.Tab value="departments">Départements</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="sessions">
          <Card withBorder radius="md" p={0}>
            <Group justify="flex-end" p="sm">
              <Button size="xs" leftSection={<IconPlus size={14} />} onClick={() => setEditing(null)}>Nouvelle session</Button>
            </Group>
            <Table.ScrollContainer minWidth={700}>
              <Table>
                <Table.Thead><Table.Tr><Table.Th>Session</Table.Th><Table.Th>Déclaration</Table.Th><Table.Th>Rapport</Table.Th><Table.Th>Soutenances</Table.Th><Table.Th /></Table.Tr></Table.Thead>
                <Table.Tbody>
                  {sessions.map((s) => (
                    <Table.Tr key={s.id}>
                      <Table.Td><Text size="sm" fw={500}>{s.label} {s.is_current && <Badge size="xs" ml={4}>en cours</Badge>}</Text></Table.Td>
                      <Table.Td>{fmtDate(s.declaration_deadline)}</Table.Td>
                      <Table.Td>{fmtDate(s.report_deadline)}</Table.Td>
                      <Table.Td>{fmtDate(s.defense_start)} → {fmtDate(s.defense_end)}</Table.Td>
                      <Table.Td><ActionIcon variant="subtle" onClick={() => setEditing(s)}><IconPencil size={16} /></ActionIcon></Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
          </Card>
        </Tabs.Panel>
        <Tabs.Panel value="rooms">
          <SimpleCrud<Room> items={rooms} endpoint="rooms" queryKey="rooms" title="Salle"
            columns={[{ label: "Salle", render: (r) => r.name }, { label: "Bâtiment", render: (r) => r.building },
              { label: "Capacité", render: (r) => r.capacity }, { label: "Active", render: (r) => (r.is_active ? "Oui" : "Non") }]}
            fields={[{ name: "name", label: "Nom" }, { name: "building", label: "Bâtiment" }, { name: "capacity", label: "Capacité", type: "number" },
              { name: "is_active", label: "Disponible pour les soutenances", type: "switch" }]} />
        </Tabs.Panel>
        <Tabs.Panel value="departments">
          <SimpleCrud<Department> items={departments} endpoint="departments" queryKey="departments" title="Département"
            columns={[{ label: "Code", render: (d) => d.code }, { label: "Nom", render: (d) => d.name }]}
            fields={[{ name: "code", label: "Code" }, { name: "name", label: "Nom" }]} />
        </Tabs.Panel>
      </Tabs>
      {editing !== undefined && <SessionModal session={editing} onClose={() => setEditing(undefined)} />}
    </>
  );
}

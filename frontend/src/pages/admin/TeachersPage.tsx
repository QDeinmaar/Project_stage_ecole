import { ActionIcon, Badge, Button, Card, Group, Loader, Modal, NumberInput, Progress, Select, SimpleGrid, Stack, Table, TagsInput, Text, TextInput, Tooltip } from "@mantine/core";
import { useForm } from "@mantine/form";
import { IconMailForward, IconPencil, IconPlus } from "@tabler/icons-react";
import { useState } from "react";

import { api, fieldErrors } from "../../api/client";
import { useAction, useDepartments, useTeachers } from "../../api/hooks";
import type { Teacher } from "../../api/types";
import { PageHeader } from "../../components/PageHeader";

function TeacherModal({ teacher, onClose }: { teacher: Teacher | null; onClose: () => void }) {
  const departments = useDepartments().data ?? [];
  const form = useForm({
    initialValues: {
      first_name: teacher?.first_name ?? "", last_name: teacher?.last_name ?? "", email: teacher?.email ?? "",
      department: teacher?.department ? String(teacher.department) : null as string | null,
      max_supervisions: teacher?.max_supervisions ?? 8, specialties: teacher?.specialties ?? [] as string[],
    },
  });
  const save = useAction(
    (v: typeof form.values) => {
      const body = { ...v, department: v.department ? Number(v.department) : null, specialties: v.specialties.map((s) => s.toLowerCase()) };
      return teacher ? api.patch(`/teachers/${teacher.id}/`, body) : api.post("/teachers/", body);
    },
    { success: teacher ? "Enseignant modifié." : "Enseignant ajouté.", invalidate: [["teachers"]], onSuccess: onClose },
  );
  return (
    <Modal opened onClose={onClose} title={teacher ? "Modifier l'enseignant" : "Nouvel enseignant"}>
      <form onSubmit={form.onSubmit((v) => save.mutate(v, { onError: (e) => form.setErrors(fieldErrors(e)) }))}>
        <Stack>
          <SimpleGrid cols={2}>
            <TextInput label="Prénom" required {...form.getInputProps("first_name")} />
            <TextInput label="Nom" required {...form.getInputProps("last_name")} />
          </SimpleGrid>
          <TextInput label="Email" type="email" required {...form.getInputProps("email")} />
          <SimpleGrid cols={2}>
            <Select label="Département" clearable data={departments.map((d) => ({ value: String(d.id), label: d.code }))} {...form.getInputProps("department")} />
            <NumberInput label="Capacité d'encadrement" min={0} max={50} {...form.getInputProps("max_supervisions")} />
          </SimpleGrid>
          <TagsInput label="Spécialités" description="Comparées aux technologies des stages pour les suggestions" {...form.getInputProps("specialties")} />
          <Button type="submit" loading={save.isPending}>Enregistrer</Button>
        </Stack>
      </form>
    </Modal>
  );
}

export function TeachersPage() {
  const { data = [], isLoading } = useTeachers();
  const [editing, setEditing] = useState<Teacher | null | undefined>(undefined);
  const invite = useAction((id: number) => api.post(`/teachers/${id}/invite/`), { success: "Invitation envoyée." });
  return (
    <>
      <PageHeader title="Enseignants" subtitle={`${data.length} enseignant(s)`}
        actions={<Button leftSection={<IconPlus size={16} />} onClick={() => setEditing(null)}>Ajouter</Button>} />
      <Card withBorder radius="md" p={0}>
        {isLoading ? <Loader m="md" /> : (
          <Table.ScrollContainer minWidth={760}>
            <Table highlightOnHover>
              <Table.Thead>
                <Table.Tr><Table.Th>Enseignant</Table.Th><Table.Th>Département</Table.Th><Table.Th>Spécialités</Table.Th><Table.Th>Charge</Table.Th><Table.Th /></Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {data.map((t) => {
                  const ratio = t.max_supervisions ? (t.current_load / t.max_supervisions) * 100 : 100;
                  return (
                    <Table.Tr key={t.id}>
                      <Table.Td><Text size="sm" fw={500}>{t.full_name}</Text><Text size="xs" c="dimmed">{t.email}</Text></Table.Td>
                      <Table.Td>{t.department_code ?? "—"}</Table.Td>
                      <Table.Td><Group gap={4}>{t.specialties?.map((s) => <Badge key={s} size="xs" variant="light" color="gray">{s}</Badge>)}</Group></Table.Td>
                      <Table.Td>
                        <Group gap={6} wrap="nowrap">
                          <Progress value={Math.min(ratio, 100)} color={ratio >= 100 ? "red" : ratio >= 75 ? "orange" : "blue"} w={90} />
                          <Text size="xs">{t.current_load}/{t.max_supervisions}</Text>
                        </Group>
                      </Table.Td>
                      <Table.Td>
                        <Group gap={4} justify="flex-end" wrap="nowrap">
                          {!t.has_password && (
                            <Tooltip label="Envoyer l'invitation"><ActionIcon variant="subtle" onClick={() => invite.mutate(t.id)}><IconMailForward size={16} /></ActionIcon></Tooltip>
                          )}
                          <Tooltip label="Modifier"><ActionIcon variant="subtle" onClick={() => setEditing(t)}><IconPencil size={16} /></ActionIcon></Tooltip>
                        </Group>
                      </Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        )}
      </Card>
      {editing !== undefined && <TeacherModal teacher={editing} onClose={() => setEditing(undefined)} />}
    </>
  );
}

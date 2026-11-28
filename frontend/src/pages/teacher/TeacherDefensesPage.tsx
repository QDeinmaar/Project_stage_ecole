import { Badge, Button, Group, Loader, Modal, NumberInput, Stack, Text, Textarea, SegmentedControl, Table, Card } from "@mantine/core";
import { useState, type ReactNode } from "react";
import { IconFileText } from "@tabler/icons-react";

import { api, openFile } from "../../api/client";
import { useAction, useDefenses } from "../../api/hooks";
import type { Defense } from "../../api/types";
import { useAuth } from "../../auth/AuthContext";
import { DefenseCalendar } from "../../components/DefenseCalendar";
import { PageHeader } from "../../components/PageHeader";
import { fmtDateTime, fmtTime } from "../../utils/format";

export function DefenseDetailModal({ defense, onClose, canComplete, extra }: {
  defense: Defense | null; onClose: () => void; canComplete: boolean; extra?: ReactNode;
}) {
  const [grade, setGrade] = useState<number | string>("");
  const [notes, setNotes] = useState("");
  const complete = useAction(
    () => api.post(`/defenses/${defense!.id}/complete/`, { grade: grade === "" ? null : grade, notes }),
    { success: "Soutenance clôturée.", onSuccess: onClose },
  );
  if (!defense) return null;
  return (
    <Modal opened onClose={onClose} title={defense.student_name} size="lg">
      <Stack gap="xs">
        <Text fw={500}>{defense.title}</Text>
        <Text size="sm" c="dimmed">
          {defense.company} · {defense.type}
        </Text>
        <Text size="sm">
          {fmtDateTime(defense.starts_at)} - {fmtTime(defense.ends_at)} · salle {defense.room_name}
        </Text>
        {defense.jury.map((j) => (
          <Text size="sm" key={j.role}>
            <Text span c="dimmed">{j.role_label} :</Text> {j.full_name}
          </Text>
        ))}
        <Group mt="xs">
          <Badge>{defense.status_label}</Badge>
          {defense.grade != null && <Badge color="green">Note : {defense.grade}/20</Badge>}
        </Group>
        <Group gap="xs">
          {defense.status !== "CANCELLED" && (
            <Button variant="light" size="xs" leftSection={<IconFileText size={14} />}
              onClick={() => openFile(`/defenses/${defense.id}/convocation/`)}>
              Convocation PDF
            </Button>
          )}
          {extra}
        </Group>
        {canComplete && defense.status === "PLANNED" && (
          <Card withBorder mt="sm" p="md">
            <Text fw={600} mb="xs">Clôturer la soutenance</Text>
            <Group align="flex-end">
              <NumberInput label="Note /20" min={0} max={20} step={0.25} decimalScale={2} value={grade} onChange={setGrade} w={120} />
              <Textarea label="Observations" value={notes} onChange={(e) => setNotes(e.currentTarget.value)} style={{ flex: 1 }} autosize />
            </Group>
            <Button mt="sm" color="green" loading={complete.isPending} onClick={() => complete.mutate()}>
              Marquer comme effectuée
            </Button>
          </Card>
        )}
      </Stack>
    </Modal>
  );
}

export function TeacherDefensesPage() {
  const { user } = useAuth();
  const { data = [], isLoading } = useDefenses();
  const [view, setView] = useState("calendar");
  const [selected, setSelected] = useState<Defense | null>(null);
  const tpId = user?.teacher_profile?.id;
  const isPresident = (d: Defense) => d.jury.some((j) => j.teacher_id === tpId && j.role === "PRESIDENT");
  const first = data.find((d) => d.status === "PLANNED") ?? data[0];

  return (
    <>
      <PageHeader title="Mes soutenances" subtitle="Soutenances où vous siégez dans le jury"
        actions={<SegmentedControl value={view} onChange={setView} data={[{ value: "calendar", label: "Calendrier" }, { value: "list", label: "Liste" }]} />} />
      {isLoading ? <Loader /> : view === "calendar" ? (
        <DefenseCalendar defenses={data} initialDate={first?.starts_at} onEventClick={setSelected} />
      ) : (
        <Table.ScrollContainer minWidth={600}>
          <Table highlightOnHover>
            <Table.Thead>
              <Table.Tr><Table.Th>Date</Table.Th><Table.Th>Étudiant</Table.Th><Table.Th>Salle</Table.Th><Table.Th>Mon rôle</Table.Th><Table.Th>Statut</Table.Th></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {data.map((d) => (
                <Table.Tr key={d.id} onClick={() => setSelected(d)} style={{ cursor: "pointer" }}>
                  <Table.Td>{fmtDateTime(d.starts_at)}</Table.Td>
                  <Table.Td>{d.student_name}</Table.Td>
                  <Table.Td>{d.room_name}</Table.Td>
                  <Table.Td>{d.jury.find((j) => j.teacher_id === tpId)?.role_label}</Table.Td>
                  <Table.Td><Badge variant="light">{d.status_label}</Badge></Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
      <DefenseDetailModal defense={selected} onClose={() => setSelected(null)} canComplete={!!selected && isPresident(selected)} />
    </>
  );
}

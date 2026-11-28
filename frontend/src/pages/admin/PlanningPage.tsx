import {
  Alert, Badge, Button, Card, Grid, Group, List, Loader, Modal, ScrollArea, Select, SimpleGrid, Stack, Text, Title,
  SegmentedControl, Table, Textarea, UnstyledButton,
} from "@mantine/core";
import { DateInput, TimeInput } from "@mantine/dates";
import { useDebouncedValue } from "@mantine/hooks";
import { notifications } from "@mantine/notifications";
import { IconAlertTriangle, IconCalendarPlus, IconCheck, IconFileSpreadsheet, IconFileTypePdf } from "@tabler/icons-react";
import dayjs from "dayjs";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { api, errorMessage, openFile } from "../../api/client";
import { useAction, useDashboard, useDefenses, useInternships, useRooms, useTeachers } from "../../api/hooks";
import type { CheckResult, Defense, InternshipList } from "../../api/types";
import { DefenseCalendar } from "../../components/DefenseCalendar";
import { PageHeader } from "../../components/PageHeader";
import { StatusBadge } from "../../components/StatusBadge";
import { fmtDateTime, fmtTime } from "../../utils/format";
import { DefenseDetailModal } from "../teacher/TeacherDefensesPage";

interface SlotForm {
  defenseId?: number;
  internship: string | null;
  room: string | null;
  date: Date | null;
  time: string;
  duration: string;
  president: string | null;
  rapporteur: string | null;
}

const emptySlot = (): SlotForm => ({ internship: null, room: null, date: null, time: "09:00", duration: "45", president: null, rapporteur: null });

function toPayload(f: SlotForm) {
  if (!f.internship || !f.room || !f.date || !f.time || !f.president || !f.rapporteur) return null;
  const [h, m] = f.time.split(":").map(Number);
  const start = dayjs(f.date).hour(h).minute(m).second(0);
  return {
    internship: Number(f.internship), room: Number(f.room), president: Number(f.president), rapporteur: Number(f.rapporteur),
    starts_at: start.toISOString(), ends_at: start.add(Number(f.duration), "minute").toISOString(),
    defense: f.defenseId ?? null,
  };
}

function SlotModal({ form, setForm, onClose, candidates, allInternships }: {
  form: SlotForm; setForm: (f: SlotForm) => void; onClose: () => void;
  candidates: InternshipList[]; allInternships: InternshipList[];
}) {
  const rooms = useRooms().data ?? [];
  const teachers = useTeachers().data ?? [];
  const internship = allInternships.find((i) => String(i.id) === form.internship);
  const supervisorId = internship?.supervisor?.id;
  const payload = toPayload(form);
  const [debounced] = useDebouncedValue(payload ? JSON.stringify(payload) : "", 300);
  const [check, setCheck] = useState<CheckResult | null>(null);

  useEffect(() => {
    if (!debounced) return setCheck(null);
    api.post<CheckResult>("/defenses/check/", JSON.parse(debounced)).then((r) => setCheck(r.data)).catch(() => setCheck(null));
  }, [debounced]);

  const save = useAction(
    () => (form.defenseId ? api.patch(`/defenses/${form.defenseId}/`, payload) : api.post("/defenses/", payload)),
    { success: form.defenseId ? "Soutenance modifiée." : "Soutenance planifiée.", onSuccess: onClose },
  );
  const teacherOptions = teachers
    .filter((t) => t.id !== supervisorId)
    .map((t) => ({ value: String(t.id), label: `${t.full_name}${t.department_code ? " · " + t.department_code : ""}` }));
  const internshipOptions = (form.defenseId && internship ? [internship] : candidates).map((i) => ({
    value: String(i.id), label: `${i.student.full_name} · ${i.title?.slice(0, 50) ?? ""}`,
  }));

  return (
    <Modal opened onClose={onClose} title={form.defenseId ? "Modifier la soutenance" : "Planifier une soutenance"} size="lg">
      <Stack>
        <Select label="Stage" searchable data={internshipOptions} value={form.internship} disabled={!!form.defenseId}
          onChange={(v) => setForm({ ...form, internship: v })} nothingFoundMessage="Aucun stage à planifier" />
        {internship && (
          <Text size="xs" c="dimmed">
            Encadrant (membre de droit du jury) : {internship.supervisor?.full_name ?? <Text span c="red">non affecté</Text>}
          </Text>
        )}
        <SimpleGrid cols={{ base: 1, sm: 2 }}>
          <Select label="Président du jury" searchable data={teacherOptions} value={form.president} onChange={(v) => setForm({ ...form, president: v })} />
          <Select label="Rapporteur" searchable data={teacherOptions} value={form.rapporteur} onChange={(v) => setForm({ ...form, rapporteur: v })} />
        </SimpleGrid>
        <SimpleGrid cols={{ base: 2, sm: 4 }}>
          <DateInput label="Date" valueFormat="DD/MM/YYYY" value={form.date} onChange={(d) => setForm({ ...form, date: d })} />
          <TimeInput label="Heure" value={form.time} onChange={(e) => setForm({ ...form, time: e.currentTarget.value })} />
          <Select label="Durée" allowDeselect={false} value={form.duration} onChange={(v) => setForm({ ...form, duration: v ?? "45" })}
            data={["30", "45", "60", "90"].map((v) => ({ value: v, label: `${v} min` }))} />
          <Select label="Salle" data={rooms.filter((r) => r.is_active).map((r) => ({ value: String(r.id), label: r.name }))}
            value={form.room} onChange={(v) => setForm({ ...form, room: v })} />
        </SimpleGrid>
        {check && (check.ok ? (
          <Alert color="green" icon={<IconCheck />}>Créneau disponible : aucun conflit.</Alert>
        ) : (
          <Alert color="red" icon={<IconAlertTriangle />} title="Conflits détectés">
            <List size="sm">{check.conflicts.map((c, k) => <List.Item key={k}>{c.message}</List.Item>)}</List>
          </Alert>
        ))}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>Annuler</Button>
          <Button disabled={!payload || (check ? !check.ok : false)} loading={save.isPending} onClick={() => save.mutate()}>
            {form.defenseId ? "Enregistrer" : "Planifier"}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

export function PlanningPage() {
  const [params, setParams] = useSearchParams();
  const dashQuery = useDashboard();
  const dash = dashQuery.data?.data ?? {};
  const rooms = useRooms().data ?? [];
  const teachers = useTeachers().data ?? [];
  const [room, setRoom] = useState<string | null>(null);
  const [teacher, setTeacher] = useState<string | null>(null);
  const [view, setView] = useState("calendar");
  const filters = { ...(room ? { room } : {}), ...(teacher ? { teacher } : {}) };
  const { data: defenses = [], isLoading } = useDefenses(filters);
  const { data: allInternships = [] } = useInternships({ status__in: "IN_PROGRESS,REPORT_SUBMITTED,DEFENSE_SCHEDULED" });
  const candidates = useMemo(() => allInternships.filter((i) => !i.has_defense && i.status !== "DEFENSE_SCHEDULED"), [allInternships]);
  const [slot, setSlot] = useState<SlotForm | null>(null);
  const [selected, setSelected] = useState<Defense | null>(null);
  const [cancelling, setCancelling] = useState<Defense | null>(null);
  const [reason, setReason] = useState("");

  // Deep link from an internship page: /admin/planning?internship=12
  useEffect(() => {
    const id = params.get("internship");
    if (id) {
      setSlot({ ...emptySlot(), internship: id, date: dash.deadlines?.defense_start ? dayjs(dash.deadlines.defense_start).toDate() : null });
      params.delete("internship");
      setParams(params, { replace: true });
    }
  }, [params, setParams, dash.deadlines?.defense_start]);

  const cancel = useAction(() => api.post(`/defenses/${cancelling!.id}/cancel/`, { reason }), {
    success: "Soutenance annulée.", onSuccess: () => setCancelling(null),
  });

  const juryOf = (d: Defense) => ({
    president: String(d.jury.find((j) => j.role === "PRESIDENT")?.teacher_id ?? ""),
    rapporteur: String(d.jury.find((j) => j.role === "RAPPORTEUR")?.teacher_id ?? ""),
  });

  const onDrop = async (d: Defense, start: Date, end: Date, revert: () => void) => {
    try {
      await api.patch(`/defenses/${d.id}/`, {
        internship: d.internship_id, room: d.room_id, ...Object.fromEntries(Object.entries(juryOf(d)).map(([k, v]) => [k, Number(v)])),
        starts_at: start.toISOString(), ends_at: end.toISOString(),
      });
      notifications.show({ color: "green", message: `Soutenance de ${d.student_name} déplacée.` });
    } catch (e) {
      revert();
      notifications.show({ color: "red", title: "Déplacement impossible", message: errorMessage(e), autoClose: 8000 });
    }
  };

  const exportParams = new URLSearchParams(filters as Record<string, string>).toString();
  const first = defenses.find((d) => d.status === "PLANNED") ?? defenses[0];
  const range = dash.deadlines ? { start: dash.deadlines.defense_start, end: dayjs(dash.deadlines.defense_end).add(1, "day").format("YYYY-MM-DD") } : undefined;

  return (
    <>
      <PageHeader
        title="Planning des soutenances"
        subtitle={dash.deadlines ? `Période : ${dayjs(dash.deadlines.defense_start).format("DD/MM")} - ${dayjs(dash.deadlines.defense_end).format("DD/MM/YYYY")}` : undefined}
        actions={
          <>
            <Button variant="default" leftSection={<IconFileTypePdf size={16} />} onClick={() => openFile(`/defenses/export_pdf/?${exportParams}`)}>PDF</Button>
            <Button variant="default" leftSection={<IconFileSpreadsheet size={16} />}
              onClick={() => openFile(`/defenses/export_xlsx/?${exportParams}`, "planning-soutenances.xlsx")}>Excel</Button>
            <Button leftSection={<IconCalendarPlus size={16} />} onClick={() => setSlot(emptySlot())}>Planifier</Button>
          </>
        }
      />
      <Grid>
        <Grid.Col span={{ base: 12, lg: 3 }}>
          <Card withBorder radius="md" p="md">
            <Group justify="space-between" mb="xs">
              <Title order={5}>À planifier</Title>
              <Badge>{candidates.length}</Badge>
            </Group>
            <Text size="xs" c="dimmed" mb="sm">Cliquez un stage, ou sélectionnez un créneau dans le calendrier.</Text>
            <ScrollArea.Autosize mah={560}>
              <Stack gap={6}>
                {candidates.length === 0 && <Text size="sm" c="dimmed">Tout est planifié.</Text>}
                {candidates.map((i) => (
                  <UnstyledButton key={i.id} onClick={() => setSlot({ ...emptySlot(), internship: String(i.id) })}>
                    <Card withBorder p="xs" radius="sm">
                      <Text size="sm" fw={500}>{i.student.full_name}</Text>
                      <Text size="xs" c="dimmed" lineClamp={1}>{i.title}</Text>
                      <Group gap={4} mt={4}>
                        <StatusBadge status={i.status} size="xs" />
                        {!i.supervisor && <Badge size="xs" color="red" variant="light">sans encadrant</Badge>}
                      </Group>
                    </Card>
                  </UnstyledButton>
                ))}
              </Stack>
            </ScrollArea.Autosize>
          </Card>
        </Grid.Col>
        <Grid.Col span={{ base: 12, lg: 9 }}>
          <Group mb="sm" wrap="wrap">
            <Select placeholder="Toutes les salles" clearable value={room} onChange={setRoom} w={180}
              data={rooms.map((r) => ({ value: String(r.id), label: r.name }))} />
            <Select placeholder="Tous les enseignants" clearable searchable value={teacher} onChange={setTeacher} w={240}
              data={teachers.map((t) => ({ value: String(t.id), label: t.full_name }))} />
            <SegmentedControl ml="auto" value={view} onChange={setView} data={[{ value: "calendar", label: "Calendrier" }, { value: "list", label: "Liste" }]} />
          </Group>
          {isLoading || dashQuery.isLoading ? <Loader /> : view === "calendar" ? (
            <DefenseCalendar
              defenses={defenses.filter((d) => d.status !== "CANCELLED")}
              initialDate={first?.starts_at ?? dash.deadlines?.defense_start}
              validRange={range}
              editable
              onSelect={(start, end) => setSlot({
                ...emptySlot(), date: start, time: dayjs(start).format("HH:mm"),
                duration: String(Math.min(90, Math.max(30, dayjs(end).diff(start, "minute")))),
                room: room, internship: candidates[0] ? String(candidates[0].id) : null,
              })}
              onEventClick={setSelected}
              onEventDrop={onDrop}
            />
          ) : (
            <Card withBorder radius="md" p={0}>
              <Table.ScrollContainer minWidth={800}>
                <Table highlightOnHover>
                  <Table.Thead>
                    <Table.Tr><Table.Th>Date</Table.Th><Table.Th>Salle</Table.Th><Table.Th>Étudiant</Table.Th><Table.Th>Jury</Table.Th><Table.Th>Statut</Table.Th></Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {defenses.map((d) => (
                      <Table.Tr key={d.id} onClick={() => setSelected(d)} style={{ cursor: "pointer" }}>
                        <Table.Td><Text size="sm">{fmtDateTime(d.starts_at)} - {fmtTime(d.ends_at)}</Text></Table.Td>
                        <Table.Td>{d.room_name}</Table.Td>
                        <Table.Td><Text size="sm" fw={500}>{d.student_name}</Text><Text size="xs" c="dimmed" lineClamp={1}>{d.title}</Text></Table.Td>
                        <Table.Td><Text size="xs">{d.jury.map((j) => j.full_name).join(", ")}</Text></Table.Td>
                        <Table.Td><Badge variant="light" color={d.status === "CANCELLED" ? "red" : d.status === "DONE" ? "green" : "orange"}>{d.status_label}</Badge></Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>
            </Card>
          )}
        </Grid.Col>
      </Grid>

      {slot && <SlotModal form={slot} setForm={setSlot} onClose={() => setSlot(null)} candidates={candidates} allInternships={allInternships} />}
      <DefenseDetailModal
        defense={selected}
        onClose={() => setSelected(null)}
        canComplete
        extra={selected?.status === "PLANNED" && (
          <>
            <Button size="xs" onClick={() => {
              const d = selected;
              setSelected(null);
              setSlot({ defenseId: d.id, internship: String(d.internship_id), room: String(d.room_id), date: new Date(d.starts_at),
                time: dayjs(d.starts_at).format("HH:mm"), duration: String(dayjs(d.ends_at).diff(d.starts_at, "minute")), ...juryOf(d) });
            }}>Modifier</Button>
            <Button size="xs" color="red" variant="light" onClick={() => { setReason(""); setCancelling(selected); setSelected(null); }}>
              Annuler la soutenance
            </Button>
          </>
        )}
      />
      <Modal opened={!!cancelling} onClose={() => setCancelling(null)} title={`Annuler la soutenance de ${cancelling?.student_name}`}>
        <Textarea label="Motif (communiqué à l'étudiant et au jury)" value={reason} onChange={(e) => setReason(e.currentTarget.value)} />
        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={() => setCancelling(null)}>Retour</Button>
          <Button color="red" loading={cancel.isPending} onClick={() => cancel.mutate()}>Confirmer l'annulation</Button>
        </Group>
      </Modal>
    </>
  );
}

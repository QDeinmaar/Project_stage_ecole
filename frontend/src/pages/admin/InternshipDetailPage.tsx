import {
  Anchor, Badge, Button, Card, Grid, Group, Loader, Modal, Progress, Select, Stack, Text, Textarea, Title, Checkbox,
} from "@mantine/core";
import { IconCalendarPlus, IconCheck, IconUserCheck, IconX } from "@tabler/icons-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";

import { api } from "../../api/client";
import { useAction, useInternship, useSuggestions, useTeachers } from "../../api/hooks";
import type { InternshipDetail } from "../../api/types";
import { Documents } from "../../components/Documents";
import { DefenseCard, HistoryTimeline, InternshipSummary, RejectionAlert } from "../../components/InternshipBlocks";
import { PageHeader } from "../../components/PageHeader";
import { StatusBadge } from "../../components/StatusBadge";

function ValidationPanel({ i }: { i: InternshipDetail }) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const validate = useAction(() => api.post(`/internships/${i.id}/validate/`, {}), { success: "Stage validé." });
  const reject = useAction(() => api.post(`/internships/${i.id}/reject/`, { reason }), {
    success: "Déclaration refusée.", onSuccess: () => setRejecting(false),
  });
  if (i.status !== "SUBMITTED") return null;
  return (
    <Card withBorder radius="md" p="lg" style={{ borderColor: "var(--mantine-color-blue-5)" }}>
      <Title order={5} mb="xs">Validation de la déclaration</Title>
      <Text size="sm" c="dimmed" mb="md">Vérifiez la convention et les informations, puis validez ou refusez.</Text>
      <Group>
        <Button color="green" leftSection={<IconCheck size={16} />} loading={validate.isPending} onClick={() => validate.mutate()}>
          Valider
        </Button>
        <Button color="red" variant="light" leftSection={<IconX size={16} />} onClick={() => { setReason(""); setRejecting(true); }}>
          Refuser
        </Button>
      </Group>
      <Modal opened={rejecting} onClose={() => setRejecting(false)} title="Refuser la déclaration">
        <Textarea label="Motif (envoyé à l'étudiant)" autosize minRows={3} value={reason}
          onChange={(e) => setReason(e.currentTarget.value)} data-autofocus />
        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={() => setRejecting(false)}>Annuler</Button>
          <Button color="red" disabled={!reason.trim()} loading={reject.isPending} onClick={() => reject.mutate()}>Refuser</Button>
        </Group>
      </Modal>
    </Card>
  );
}

function AssignPanel({ i }: { i: InternshipDetail }) {
  const assignable = ["VALIDATED", "IN_PROGRESS", "REPORT_SUBMITTED", "DEFENSE_SCHEDULED"].includes(i.status);
  const suggestions = useSuggestions(i.id, assignable).data ?? [];
  const teachers = useTeachers().data ?? [];
  const [other, setOther] = useState<string | null>(null);
  const [force, setForce] = useState(false);
  const assign = useAction((teacher: number) => api.post(`/internships/${i.id}/assign/`, { teacher, force }), {
    success: "Encadrant affecté.", invalidate: [["internship"], ["internships"], ["suggestions"], ["teachers"], ["dashboard"]],
  });
  if (!assignable) return null;
  return (
    <Card withBorder radius="md" p="lg">
      <Title order={5} mb={4}>Encadrant académique</Title>
      <Text size="sm" mb="md">
        {i.supervisor ? <>Actuel : <b>{i.supervisor.full_name}</b></> : <Text span c="red">Aucun encadrant affecté</Text>}
      </Text>
      <Text size="xs" c="dimmed" tt="uppercase" fw={600} mb={6}>Suggestions</Text>
      <Stack gap="xs" mb="md">
        {suggestions.length === 0 && <Text size="sm" c="dimmed">Aucun enseignant disponible.</Text>}
        {suggestions.map((s) => (
          <Card key={s.teacher_id} withBorder p="xs" radius="sm">
            <Group justify="space-between" wrap="nowrap">
              <div style={{ minWidth: 0 }}>
                <Text size="sm" fw={500}>{s.full_name} <Text span size="xs" c="dimmed">{s.department}</Text></Text>
                <Group gap={4} mt={2}>
                  {s.matches.map((m) => <Badge key={m} size="xs" color="green" variant="light">{m}</Badge>)}
                  {s.matches.length === 0 && <Text size="xs" c="dimmed">aucune spécialité commune</Text>}
                </Group>
                <Group gap={6} mt={4} wrap="nowrap">
                  <Progress value={(s.load / s.max_supervisions) * 100} w={80} size="sm" />
                  <Text size="xs" c="dimmed">{s.load}/{s.max_supervisions} encadrés</Text>
                </Group>
              </div>
              <Button size="xs" variant="light" leftSection={<IconUserCheck size={14} />}
                disabled={i.supervisor?.id === s.teacher_id} loading={assign.isPending} onClick={() => assign.mutate(s.teacher_id)}>
                Affecter
              </Button>
            </Group>
          </Card>
        ))}
      </Stack>
      <Group align="flex-end" gap="xs">
        <Select label="Autre enseignant" searchable value={other} onChange={setOther} style={{ flex: 1 }}
          data={teachers.map((t) => ({ value: String(t.id), label: `${t.full_name} (${t.current_load}/${t.max_supervisions})` }))} />
        <Button disabled={!other} onClick={() => other && assign.mutate(Number(other))}>Affecter</Button>
      </Group>
      <Checkbox mt="xs" size="xs" label="Autoriser le dépassement de capacité" checked={force} onChange={(e) => setForce(e.currentTarget.checked)} />
    </Card>
  );
}

export function InternshipDetailPage() {
  const { id } = useParams();
  const { data: i, isLoading } = useInternship(id);
  if (isLoading || !i) return <Loader />;
  const canPlan = ["IN_PROGRESS", "REPORT_SUBMITTED"].includes(i.status) && !i.defense;
  return (
    <>
      <PageHeader
        title={i.student.full_name}
        subtitle={<Anchor component={Link} to="/admin/internships" size="sm">← Tous les stages</Anchor>}
        actions={
          <>
            {canPlan && (
              <Button component={Link} to={`/admin/planning?internship=${i.id}`} leftSection={<IconCalendarPlus size={16} />} variant="light">
                Planifier la soutenance
              </Button>
            )}
            <StatusBadge status={i.status} size="lg" />
          </>
        }
      />
      <Grid>
        <Grid.Col span={{ base: 12, lg: 8 }}>
          <Stack>
            <RejectionAlert i={i} />
            <ValidationPanel i={i} />
            <DefenseCard i={i} />
            <InternshipSummary i={i} />
            <Card withBorder radius="md" p="lg">
              <Title order={4} mb="md">Documents</Title>
              <Documents internshipId={i.id} documents={i.documents} canReview canUpload canDelete={() => true} />
            </Card>
          </Stack>
        </Grid.Col>
        <Grid.Col span={{ base: 12, lg: 4 }}>
          <Stack>
            <AssignPanel i={i} />
            <Card withBorder radius="md" p="lg">
              <Text size="sm"><b>Contact étudiant :</b> {i.student.email}{i.student.phone ? ` · ${i.student.phone}` : ""}</Text>
            </Card>
            <Card withBorder radius="md" p="lg">
              <Title order={4} mb="md">Historique</Title>
              <HistoryTimeline i={i} />
            </Card>
          </Stack>
        </Grid.Col>
      </Grid>
    </>
  );
}

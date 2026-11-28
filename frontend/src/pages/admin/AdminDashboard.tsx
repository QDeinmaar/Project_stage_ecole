import { Card, Group, Loader, Progress, SimpleGrid, Stack, Text, Title, Tooltip, Button } from "@mantine/core";
import {
  IconAlertTriangle, IconCalendarCheck, IconCalendarEvent, IconChecklist, IconUserOff, IconUserPlus, IconUserQuestion,
} from "@tabler/icons-react";
import { Link } from "react-router-dom";

import { useDashboard } from "../../api/hooks";
import { PageHeader } from "../../components/PageHeader";
import { StatCard } from "../../components/StatCard";
import { STATUS, STATUS_ORDER, fmtDate, fromNow } from "../../utils/format";

export function AdminDashboard() {
  const { data, isLoading } = useDashboard();
  if (isLoading) return <Loader />;
  const d = data?.data ?? {};
  const counts: Record<string, number> = d.status_counts ?? {};
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const dl = d.deadlines ?? {};

  return (
    <>
      <PageHeader title="Tableau de bord" subtitle={d.session ?? "Aucune session active : créez-en une dans Paramètres"} />
      <SimpleGrid cols={{ base: 1, xs: 2, md: 3 }} mb="lg">
        <StatCard label="À valider" value={d.to_validate ?? 0} icon={<IconChecklist size={18} />} color="blue"
          to="/admin/internships?status=SUBMITTED" hint="Déclarations soumises" />
        <StatCard label="Sans encadrant" value={d.unassigned ?? 0} icon={<IconUserQuestion size={18} />} color="red"
          to="/admin/internships?unassigned=1" hint="Stages validés à affecter" />
        <StatCard label="Prêts à planifier" value={d.ready_to_schedule ?? 0} icon={<IconCalendarEvent size={18} />} color="violet"
          to="/admin/planning" hint={`${d.unscheduled ?? 0} stage(s) sans soutenance au total`} />
        <StatCard label="Soutenances planifiées" value={d.defenses_planned ?? 0} icon={<IconCalendarCheck size={18} />} color="orange"
          to="/admin/planning" hint={`${d.defenses_done ?? 0} effectuée(s)`} />
        <StatCard label="Étudiants sans stage" value={`${d.students_without_internship ?? 0} / ${d.students_total ?? 0}`}
          icon={<IconUserOff size={18} />} color="gray" to="/admin/students" />
        <StatCard label="Demandes d'accès" value={d.pending_access_requests ?? 0} icon={<IconUserPlus size={18} />} color="teal"
          to="/admin/students?pending=1" />
      </SimpleGrid>

      <Card withBorder radius="md" p="lg" mb="lg">
        <Group justify="space-between" mb="md">
          <Title order={4}>Avancement des stages</Title>
          <Text size="sm" c="dimmed">{total} stage(s)</Text>
        </Group>
        <Progress.Root size={28} mb="md">
          {STATUS_ORDER.filter((s) => counts[s]).map((s) => (
            <Tooltip key={s} label={`${STATUS[s].label} : ${counts[s]}`}>
              <Progress.Section value={(counts[s] / Math.max(total, 1)) * 100} color={STATUS[s].color}>
                <Progress.Label>{counts[s]}</Progress.Label>
              </Progress.Section>
            </Tooltip>
          ))}
        </Progress.Root>
        <Group gap="lg">
          {STATUS_ORDER.map((s) => (
            <Group key={s} gap={6}>
              <div style={{ width: 10, height: 10, borderRadius: 3, background: `var(--mantine-color-${STATUS[s].color}-6)` }} />
              <Text size="xs">{STATUS[s].label} ({counts[s] ?? 0})</Text>
            </Group>
          ))}
        </Group>
      </Card>

      <SimpleGrid cols={{ base: 1, md: 2 }}>
        <Card withBorder radius="md" p="lg">
          <Title order={4} mb="sm">Calendrier de la session</Title>
          <Stack gap="xs">
            {[["Déclaration des stages", dl.declaration], ["Dépôt des rapports", dl.report],
              ["Début des soutenances", dl.defense_start], ["Fin des soutenances", dl.defense_end]].map(([l, v]) => (
              <Group key={l} justify="space-between">
                <Text size="sm">{l}</Text>
                <Text size="sm" fw={500}>{fmtDate(v)} <Text span size="xs" c="dimmed">({fromNow(v)})</Text></Text>
              </Group>
            ))}
          </Stack>
        </Card>
        <Card withBorder radius="md" p="lg">
          <Title order={4} mb="sm">Points d'attention</Title>
          <Stack gap="xs">
            {(d.teachers_over_capacity ?? 0) > 0 && (
              <Group gap="xs"><IconAlertTriangle size={16} color="var(--mantine-color-orange-6)" />
                <Text size="sm">{d.teachers_over_capacity} enseignant(s) au-delà de leur capacité d'encadrement</Text></Group>
            )}
            {(d.unassigned ?? 0) > 0 && (
              <Group gap="xs"><IconAlertTriangle size={16} color="var(--mantine-color-red-6)" />
                <Text size="sm">{d.unassigned} stage(s) validé(s) sans encadrant académique</Text></Group>
            )}
            {(d.pending_access_requests ?? 0) > 0 && (
              <Group gap="xs"><IconAlertTriangle size={16} color="var(--mantine-color-teal-6)" />
                <Text size="sm">{d.pending_access_requests} demande(s) d'accès à traiter</Text></Group>
            )}
            <Group mt="sm">
              <Button component={Link} to="/admin/students" variant="light" size="xs">Importer des étudiants</Button>
              <Button component={Link} to="/admin/planning" variant="light" size="xs">Planifier les soutenances</Button>
            </Group>
          </Stack>
        </Card>
      </SimpleGrid>
    </>
  );
}

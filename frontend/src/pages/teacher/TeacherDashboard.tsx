import { Anchor, Card, Group, SimpleGrid, Table, Text, Title, Loader, Badge } from "@mantine/core";
import { IconCalendarEvent, IconFileText, IconUsers } from "@tabler/icons-react";
import { Link } from "react-router-dom";

import { useDashboard, useDefenses, useInternships } from "../../api/hooks";
import { useAuth } from "../../auth/AuthContext";
import { PageHeader } from "../../components/PageHeader";
import { StatCard } from "../../components/StatCard";
import { StatusBadge } from "../../components/StatusBadge";
import { fmtDateTime } from "../../utils/format";

export function TeacherDashboard() {
  const { user } = useAuth();
  const dash = useDashboard().data?.data ?? {};
  const tp = user?.teacher_profile;
  const { data: internships, isLoading } = useInternships(tp ? { supervisor: String(tp.id) } : undefined);
  const defenses = (useDefenses().data ?? []).filter((d) => d.status === "PLANNED");

  return (
    <>
      <PageHeader title="Mes étudiants" subtitle={dash.session} />
      <SimpleGrid cols={{ base: 1, sm: 3 }} mb="lg">
        <StatCard label="Étudiants encadrés" value={`${dash.supervised ?? 0} / ${dash.max_supervisions ?? "-"}`} icon={<IconUsers size={18} />} />
        <StatCard label="Rapports à lire" value={dash.reports_to_read ?? 0} icon={<IconFileText size={18} />} color="violet" />
        <StatCard label="Soutenances à venir" value={dash.upcoming_defenses ?? 0} icon={<IconCalendarEvent size={18} />}
          color="orange" to="/teacher/defenses" />
      </SimpleGrid>
      <Card withBorder radius="md" p="lg" mb="lg">
        <Title order={4} mb="md">
          Étudiants encadrés
        </Title>
        {isLoading ? (
          <Loader size="sm" />
        ) : !internships?.length ? (
          <Text c="dimmed" size="sm">
            Aucun étudiant ne vous est encore affecté.
          </Text>
        ) : (
          <Table.ScrollContainer minWidth={640}>
            <Table highlightOnHover>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Étudiant</Table.Th>
                  <Table.Th>Sujet</Table.Th>
                  <Table.Th>Entreprise</Table.Th>
                  <Table.Th>Statut</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {internships.map((i) => (
                  <Table.Tr key={i.id}>
                    <Table.Td>
                      <Anchor component={Link} to={`/teacher/internships/${i.id}`} fw={500} size="sm">
                        {i.student.full_name}
                      </Anchor>
                      <Text size="xs" c="dimmed">
                        {i.student.student_number} · {i.type}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm" lineClamp={1}>
                        {i.title}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm">{i.company?.name}</Text>
                    </Table.Td>
                    <Table.Td>
                      <StatusBadge status={i.status} />
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        )}
      </Card>
      <Card withBorder radius="md" p="lg">
        <Title order={4} mb="md">
          Mes prochaines soutenances
        </Title>
        {defenses.length === 0 ? (
          <Text c="dimmed" size="sm">
            Aucune soutenance planifiée.
          </Text>
        ) : (
          defenses.slice(0, 5).map((d) => (
            <Group key={d.id} justify="space-between" py={6} style={{ borderTop: "1px solid var(--mantine-color-default-border)" }}>
              <div>
                <Text size="sm" fw={500}>
                  {d.student_name}
                </Text>
                <Text size="xs" c="dimmed">
                  {fmtDateTime(d.starts_at)} · salle {d.room_name}
                </Text>
              </div>
              <Badge variant="light">{d.jury.find((j) => j.teacher_id === tp?.id)?.role_label}</Badge>
            </Group>
          ))
        )}
      </Card>
    </>
  );
}

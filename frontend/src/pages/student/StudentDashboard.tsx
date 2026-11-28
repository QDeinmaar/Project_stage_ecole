import { Alert, Button, Card, Grid, Group, List, Loader, Stack, Stepper, Text, Title } from "@mantine/core";
import { IconArrowRight, IconClock } from "@tabler/icons-react";
import { Link } from "react-router-dom";

import { useDashboard, useMyInternship } from "../../api/hooks";
import { useAuth } from "../../auth/AuthContext";
import { DefenseCard, HistoryTimeline, RejectionAlert } from "../../components/InternshipBlocks";
import { PageHeader } from "../../components/PageHeader";
import { fmtDate, fromNow } from "../../utils/format";

const STEPS = ["DRAFT", "SUBMITTED", "VALIDATED", "IN_PROGRESS", "REPORT_SUBMITTED", "DEFENSE_SCHEDULED", "DEFENDED"];
const STEP_LABELS = ["Déclaration", "Validation", "Validé", "Encadrement", "Rapport", "Soutenance", "Terminé"];

export function StudentDashboard() {
  const { user } = useAuth();
  const dash = useDashboard();
  const { data: internship, isLoading } = useMyInternship();
  if (isLoading || dash.isLoading) return <Loader />;
  const d = dash.data?.data ?? {};
  const status = internship?.status ?? null;
  const stepIndex = status === "REJECTED" ? 0 : status ? STEPS.indexOf(status) + (status === "DEFENDED" ? 1 : 0) : -1;
  const deadlines = d.deadlines ?? {};

  return (
    <>
      <PageHeader title={`Bonjour ${user?.first_name}`} subtitle={d.session ?? "Aucune session ouverte"} />
      <Stack gap="lg">
        <Card withBorder radius="md" p="lg">
          <Stepper active={Math.max(stepIndex, 0)} size="sm" allowNextStepsSelect={false}
            styles={{ stepLabel: { fontSize: 12 } }}>
            {STEP_LABELS.map((l) => (
              <Stepper.Step key={l} label={l} />
            ))}
          </Stepper>
        </Card>
        {internship && <RejectionAlert i={internship} />}
        <Grid>
          <Grid.Col span={{ base: 12, md: 7 }}>
            <Stack>
              <Card withBorder radius="md" p="lg">
                <Title order={4} mb="sm">
                  Prochaines étapes
                </Title>
                <List spacing="xs" size="sm">
                  {(d.next_steps ?? []).map((s: string) => (
                    <List.Item key={s}>{s}</List.Item>
                  ))}
                </List>
                <Button component={Link} to="/student/internship" mt="md" rightSection={<IconArrowRight size={16} />}>
                  {internship ? "Voir mon stage" : "Déclarer mon stage"}
                </Button>
              </Card>
              {internship && <DefenseCard i={internship} />}
              {internship && internship.history.length > 0 && (
                <Card withBorder radius="md" p="lg">
                  <Title order={4} mb="md">
                    Historique
                  </Title>
                  <HistoryTimeline i={internship} />
                </Card>
              )}
            </Stack>
          </Grid.Col>
          <Grid.Col span={{ base: 12, md: 5 }}>
            <Card withBorder radius="md" p="lg">
              <Title order={4} mb="sm">
                Dates clés
              </Title>
              <Stack gap="xs">
                {[
                  ["Déclaration du stage", deadlines.declaration],
                  ["Dépôt du rapport", deadlines.report],
                  ["Début des soutenances", deadlines.defense_start],
                  ["Fin des soutenances", deadlines.defense_end],
                ].map(([label, date]) => (
                  <Group key={label} justify="space-between">
                    <Group gap={6}>
                      <IconClock size={14} />
                      <Text size="sm">{label}</Text>
                    </Group>
                    <Text size="sm" fw={500}>
                      {fmtDate(date)} <Text span c="dimmed" size="xs">({fromNow(date)})</Text>
                    </Text>
                  </Group>
                ))}
              </Stack>
            </Card>
            {internship?.supervisor && (
              <Alert mt="md" color="blue" title="Encadrant académique">
                {internship.supervisor.full_name} · {internship.supervisor.email}
              </Alert>
            )}
          </Grid.Col>
        </Grid>
      </Stack>
    </>
  );
}

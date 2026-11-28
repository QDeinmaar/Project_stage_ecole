import { Anchor, Card, Grid, Loader, Stack, Title } from "@mantine/core";
import { Link, useParams } from "react-router-dom";

import { useInternship } from "../../api/hooks";
import { Documents } from "../../components/Documents";
import { DefenseCard, HistoryTimeline, InternshipSummary } from "../../components/InternshipBlocks";
import { PageHeader } from "../../components/PageHeader";

export function TeacherInternshipPage() {
  const { id } = useParams();
  const { data: i, isLoading } = useInternship(id);
  if (isLoading || !i) return <Loader />;
  return (
    <>
      <PageHeader title={i.student.full_name} subtitle={<Anchor component={Link} to="/teacher" size="sm">← Mes étudiants</Anchor>} />
      <Grid>
        <Grid.Col span={{ base: 12, lg: 8 }}>
          <Stack>
            <DefenseCard i={i} />
            <InternshipSummary i={i} />
            <Card withBorder radius="md" p="lg">
              <Title order={4} mb="md">
                Documents
              </Title>
              <Documents internshipId={i.id} documents={i.documents} />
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

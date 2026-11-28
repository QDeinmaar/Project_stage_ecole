import { Alert, Badge, Card, Group, SimpleGrid, Stack, Text, Timeline, Title, Button } from "@mantine/core";
import { IconCalendarEvent, IconFileText, IconMapPin } from "@tabler/icons-react";
import type { ReactNode } from "react";

import { openFile } from "../api/client";
import type { InternshipDetail } from "../api/types";
import { STATUS, fmtDate, fmtDateTime, fmtLongDate, fmtTime } from "../utils/format";
import { StatusBadge } from "./StatusBadge";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <Text size="xs" c="dimmed" tt="uppercase" fw={600}>
        {label}
      </Text>
      <Text size="sm">{children || "—"}</Text>
    </div>
  );
}

export function InternshipSummary({ i }: { i: InternshipDetail }) {
  return (
    <Card withBorder radius="md" padding="lg">
      <Group justify="space-between" mb="sm" wrap="wrap">
        <Title order={4}>{i.title || "Sujet non renseigné"}</Title>
        <Group gap="xs">
          <Badge variant="outline">{i.type}</Badge>
          <StatusBadge status={i.status} size="md" />
        </Group>
      </Group>
      {i.description && (
        <Text size="sm" mb="md" style={{ whiteSpace: "pre-line" }}>
          {i.description}
        </Text>
      )}
      {i.tags && i.tags.length > 0 && (
        <Group gap={6} mb="md">
          {i.tags.map((t) => (
            <Badge key={t} variant="light" color="gray" size="sm">
              {t}
            </Badge>
          ))}
        </Group>
      )}
      <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="md">
        <Field label="Étudiant">
          {i.student.full_name} · {i.student.student_number}
        </Field>
        <Field label="Entreprise">{i.company ? `${i.company.name}${i.company.city ? ", " + i.company.city : ""}` : ""}</Field>
        <Field label="Période">
          {fmtDate(i.start_date)} → {fmtDate(i.end_date)}
        </Field>
        <Field label="Encadrant entreprise">
          {[i.host_name, i.host_position].filter(Boolean).join(", ")}
        </Field>
        <Field label="Contact entreprise">{[i.host_email, i.host_phone].filter(Boolean).join(" · ")}</Field>
        <Field label="Encadrant académique">{i.supervisor?.full_name ?? "Non affecté"}</Field>
      </SimpleGrid>
    </Card>
  );
}

export function DefenseCard({ i }: { i: InternshipDetail }) {
  const d = i.defense;
  if (!d) return null;
  return (
    <Card withBorder radius="md" padding="lg" style={{ borderColor: "var(--mantine-color-orange-5)" }}>
      <Group justify="space-between" mb="xs" wrap="wrap">
        <Group gap="xs">
          <IconCalendarEvent size={20} color="var(--mantine-color-orange-6)" />
          <Title order={4}>Soutenance</Title>
        </Group>
        {d.status === "PLANNED" && (
          <Button size="xs" variant="light" leftSection={<IconFileText size={14} />}
            onClick={() => openFile(`/defenses/${d.id}/convocation/`)}>
            Convocation PDF
          </Button>
        )}
      </Group>
      <Text fw={600} tt="capitalize">
        {fmtLongDate(d.starts_at)}, {fmtTime(d.starts_at)} - {fmtTime(d.ends_at)}
      </Text>
      <Group gap={4} mb="sm">
        <IconMapPin size={14} />
        <Text size="sm">Salle {d.room}</Text>
        {d.grade != null && (
          <Badge ml="sm" color="green">
            Note : {d.grade}/20
          </Badge>
        )}
      </Group>
      <Stack gap={2}>
        {d.jury.map((j: any) => (
          <Text size="sm" key={j.role}>
            <Text span c="dimmed">
              {j.role_label} :
            </Text>{" "}
            {j.teacher}
          </Text>
        ))}
      </Stack>
    </Card>
  );
}

export function HistoryTimeline({ i }: { i: InternshipDetail }) {
  if (!i.history.length)
    return (
      <Text size="sm" c="dimmed">
        Aucun événement pour le moment.
      </Text>
    );
  return (
    <Timeline active={i.history.length - 1} bulletSize={14} lineWidth={2}>
      {i.history.map((h) => (
        <Timeline.Item key={h.id} title={STATUS[h.to_status]?.label ?? h.to_status} color={STATUS[h.to_status]?.color}>
          {h.note && (
            <Text size="xs" style={{ whiteSpace: "pre-line" }}>
              {h.note}
            </Text>
          )}
          <Text size="xs" c="dimmed">
            {fmtDateTime(h.at)}
            {h.by_name ? ` · ${h.by_name}` : ""}
          </Text>
        </Timeline.Item>
      ))}
    </Timeline>
  );
}

export function RejectionAlert({ i }: { i: InternshipDetail }) {
  if (i.status !== "REJECTED" || !i.rejection_reason) return null;
  return (
    <Alert color="red" title="Déclaration refusée">
      {i.rejection_reason}
    </Alert>
  );
}

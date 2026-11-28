import { Anchor, Card, Group, Loader, Select, Switch, Table, Text, TextInput } from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { IconSearch } from "@tabler/icons-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { useDepartments, useInternships } from "../../api/hooks";
import { PageHeader } from "../../components/PageHeader";
import { StatusBadge } from "../../components/StatusBadge";
import { STATUS, fmtDate } from "../../utils/format";

export function InternshipsPage() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [debounced] = useDebouncedValue(search, 300);
  const status = params.get("status");
  const unassigned = params.get("unassigned") === "1";
  const department = params.get("department");
  const departments = useDepartments().data ?? [];
  const set = (k: string, v: string | null) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };
  const { data, isLoading } = useInternships({
    status: status ?? undefined,
    search: debounced || undefined,
    student__student_profile__department: department ?? undefined,
    ...(unassigned ? { supervisor__isnull: "true", status__in: "VALIDATED,IN_PROGRESS,REPORT_SUBMITTED" } : {}),
  });

  return (
    <>
      <PageHeader title="Stages" subtitle={`${data?.length ?? 0} résultat(s)`} />
      <Card withBorder radius="md" p="md" mb="md">
        <Group wrap="wrap">
          <TextInput placeholder="Étudiant, matricule, sujet, entreprise..." leftSection={<IconSearch size={16} />}
            value={search} onChange={(e) => setSearch(e.currentTarget.value)} style={{ flex: 1, minWidth: 220 }} />
          <Select placeholder="Tous les statuts" clearable value={status} onChange={(v) => set("status", v)} w={220}
            data={Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label }))} />
          <Select placeholder="Département" clearable value={department} onChange={(v) => set("department", v)} w={160}
            data={departments.map((d) => ({ value: String(d.id), label: d.code }))} />
          <Switch label="Sans encadrant" checked={unassigned} onChange={(e) => set("unassigned", e.currentTarget.checked ? "1" : null)} />
        </Group>
      </Card>
      <Card withBorder radius="md" p={0}>
        {isLoading ? (
          <Loader m="md" />
        ) : (
          <Table.ScrollContainer minWidth={900}>
            <Table highlightOnHover verticalSpacing="sm">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Étudiant</Table.Th>
                  <Table.Th>Sujet</Table.Th>
                  <Table.Th>Entreprise</Table.Th>
                  <Table.Th>Encadrant</Table.Th>
                  <Table.Th>Période</Table.Th>
                  <Table.Th>Statut</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {data?.length === 0 && (
                  <Table.Tr>
                    <Table.Td colSpan={6}>
                      <Text c="dimmed" ta="center" py="lg">Aucun stage ne correspond aux filtres.</Text>
                    </Table.Td>
                  </Table.Tr>
                )}
                {data?.map((i) => (
                  <Table.Tr key={i.id}>
                    <Table.Td>
                      <Anchor component={Link} to={`/admin/internships/${i.id}`} fw={500} size="sm">{i.student.full_name}</Anchor>
                      <Text size="xs" c="dimmed">{i.student.student_number} · {i.type} · {i.student.department}</Text>
                    </Table.Td>
                    <Table.Td maw={280}><Text size="sm" lineClamp={2}>{i.title || "—"}</Text></Table.Td>
                    <Table.Td><Text size="sm">{i.company?.name ?? "—"}</Text></Table.Td>
                    <Table.Td>
                      {i.supervisor ? <Text size="sm">{i.supervisor.full_name}</Text> : <Text size="sm" c="dimmed">—</Text>}
                    </Table.Td>
                    <Table.Td><Text size="xs">{fmtDate(i.start_date)} → {fmtDate(i.end_date)}</Text></Table.Td>
                    <Table.Td><StatusBadge status={i.status} /></Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        )}
      </Card>
    </>
  );
}

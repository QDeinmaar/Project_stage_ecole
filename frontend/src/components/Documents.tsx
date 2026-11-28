import { ActionIcon, Button, FileButton, Group, Paper, Select, Stack, Table, Text, TextInput, Tooltip, Modal } from "@mantine/core";
import { IconCheck, IconEye, IconTrash, IconUpload, IconX } from "@tabler/icons-react";
import { useState } from "react";

import { api, openFile } from "../api/client";
import { useAction } from "../api/hooks";
import type { DocumentT } from "../api/types";
import { DOC_KINDS, fmtDateTime, fmtSize } from "../utils/format";
import { DocStatusBadge } from "./StatusBadge";

interface Props {
  internshipId: number;
  documents: readonly DocumentT[];
  canUpload?: boolean;
  allowedKinds?: string[];
  canDelete?: (d: DocumentT) => boolean;
  canReview?: boolean;
}

export function Documents({ internshipId, documents, canUpload, allowedKinds, canDelete, canReview }: Props) {
  const kinds = DOC_KINDS.filter((k) => !allowedKinds || allowedKinds.includes(k.value));
  const [kind, setKind] = useState<string | null>(kinds[0]?.value ?? null);
  const [refusing, setRefusing] = useState<DocumentT | null>(null);
  const [note, setNote] = useState("");

  const upload = useAction(
    (file: File) => {
      const fd = new FormData();
      fd.append("internship", String(internshipId));
      fd.append("kind", kind!);
      fd.append("file", file);
      return api.post("/documents/", fd);
    },
    { success: "Document téléversé." },
  );
  const remove = useAction((id: number) => api.delete(`/documents/${id}/`), { success: "Document supprimé." });
  const review = useAction(
    ({ id, accepted, note }: { id: number; accepted: boolean; note?: string }) =>
      api.post(`/documents/${id}/review/`, { accepted, note: note ?? "" }),
    { success: "Revue enregistrée.", onSuccess: () => setRefusing(null) },
  );

  return (
    <Stack gap="sm">
      {documents.length === 0 ? (
        <Text c="dimmed" size="sm">
          Aucun document.
        </Text>
      ) : (
        <Table.ScrollContainer minWidth={520}>
          <Table verticalSpacing="xs">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Type</Table.Th>
                <Table.Th>Fichier</Table.Th>
                <Table.Th>Statut</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {documents.map((d) => (
                <Table.Tr key={d.id}>
                  <Table.Td>
                    <Text size="sm" fw={500}>
                      {d.kind_label}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm">{d.original_name}</Text>
                    <Text size="xs" c="dimmed">
                      {fmtSize(d.size ?? 0)} · {fmtDateTime(d.uploaded_at)}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    <DocStatusBadge status={d.status} />
                    {d.note && (
                      <Text size="xs" c="red" mt={2}>
                        {d.note}
                      </Text>
                    )}
                  </Table.Td>
                  <Table.Td>
                    <Group gap={4} justify="flex-end" wrap="nowrap">
                      <Tooltip label="Ouvrir">
                        <ActionIcon variant="subtle" onClick={() => openFile(`/documents/${d.id}/download/`)}>
                          <IconEye size={16} />
                        </ActionIcon>
                      </Tooltip>
                      {canReview && d.status !== "ACCEPTED" && (
                        <Tooltip label="Accepter">
                          <ActionIcon variant="subtle" color="green" onClick={() => review.mutate({ id: d.id, accepted: true })}>
                            <IconCheck size={16} />
                          </ActionIcon>
                        </Tooltip>
                      )}
                      {canReview && d.status !== "REFUSED" && (
                        <Tooltip label="Refuser">
                          <ActionIcon variant="subtle" color="orange" onClick={() => { setNote(""); setRefusing(d); }}>
                            <IconX size={16} />
                          </ActionIcon>
                        </Tooltip>
                      )}
                      {canDelete?.(d) && (
                        <Tooltip label="Supprimer">
                          <ActionIcon variant="subtle" color="red" onClick={() => remove.mutate(d.id)}>
                            <IconTrash size={16} />
                          </ActionIcon>
                        </Tooltip>
                      )}
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
      {canUpload && kinds.length > 0 && (
        <Paper withBorder p="sm" radius="md" bg="var(--mantine-color-default-hover)">
          <Group align="flex-end" wrap="wrap">
            <Select label="Type de document" data={kinds} value={kind} onChange={setKind} allowDeselect={false} w={220} />
            <FileButton onChange={(f) => f && upload.mutate(f)} accept="application/pdf">
              {(props) => (
                <Button {...props} leftSection={<IconUpload size={16} />} loading={upload.isPending} disabled={!kind}>
                  Téléverser un PDF
                </Button>
              )}
            </FileButton>
            <Text size="xs" c="dimmed">
              PDF uniquement, 10 Mo maximum.
            </Text>
          </Group>
        </Paper>
      )}
      <Modal opened={!!refusing} onClose={() => setRefusing(null)} title={`Refuser : ${refusing?.kind_label}`}>
        <TextInput label="Motif du refus" value={note} onChange={(e) => setNote(e.currentTarget.value)} data-autofocus />
        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={() => setRefusing(null)}>
            Annuler
          </Button>
          <Button color="orange" loading={review.isPending} disabled={!note.trim()}
            onClick={() => refusing && review.mutate({ id: refusing.id, accepted: false, note })}>
            Refuser
          </Button>
        </Group>
      </Modal>
    </Stack>
  );
}

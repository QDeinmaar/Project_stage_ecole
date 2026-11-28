import { ActionIcon, Indicator, Popover, Stack, Text, Group, Button, ScrollArea, UnstyledButton } from "@mantine/core";
import { IconBell } from "@tabler/icons-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { api } from "../api/client";
import { useAction, useNotifications, useUnreadCount } from "../api/hooks";
import { fmtDateTime } from "../utils/format";

export function NotificationBell() {
  const [opened, setOpened] = useState(false);
  const unread = useUnreadCount().data?.unread ?? 0;
  const list = useNotifications();
  const navigate = useNavigate();
  const readAll = useAction(() => api.post("/notifications/read_all/"), { invalidate: [["notifications"]] });
  const readOne = useAction((id: number) => api.post(`/notifications/${id}/read/`), { invalidate: [["notifications"]] });

  return (
    <Popover width={360} position="bottom-end" shadow="md" opened={opened} onChange={setOpened}>
      <Popover.Target>
        <Indicator label={unread} size={16} disabled={!unread} color="red" offset={4}>
          <ActionIcon variant="subtle" size="lg" onClick={() => setOpened((o) => !o)} aria-label="Notifications">
            <IconBell size={20} />
          </ActionIcon>
        </Indicator>
      </Popover.Target>
      <Popover.Dropdown p={0}>
        <Group justify="space-between" px="md" py="xs">
          <Text fw={600}>Notifications</Text>
          <Button size="compact-xs" variant="subtle" onClick={() => readAll.mutate()} disabled={!unread}>
            Tout marquer comme lu
          </Button>
        </Group>
        <ScrollArea.Autosize mah={400}>
          <Stack gap={0}>
            {(list.data ?? []).length === 0 && (
              <Text c="dimmed" size="sm" p="md">
                Aucune notification.
              </Text>
            )}
            {(list.data ?? []).map((n) => (
              <UnstyledButton
                key={n.id}
                px="md"
                py="xs"
                style={{
                  borderTop: "1px solid var(--mantine-color-default-border)",
                  background: n.read_at ? undefined : "var(--mantine-color-blue-light)",
                }}
                onClick={() => {
                  if (!n.read_at) readOne.mutate(n.id);
                  setOpened(false);
                  if (n.link) navigate(n.link);
                }}
              >
                <Text size="sm" fw={n.read_at ? 400 : 600}>
                  {n.title}
                </Text>
                {n.body && (
                  <Text size="xs" c="dimmed" lineClamp={2} style={{ whiteSpace: "pre-line" }}>
                    {n.body}
                  </Text>
                )}
                <Text size="xs" c="dimmed" mt={2}>
                  {fmtDateTime(n.created_at)}
                </Text>
              </UnstyledButton>
            ))}
          </Stack>
        </ScrollArea.Autosize>
      </Popover.Dropdown>
    </Popover>
  );
}

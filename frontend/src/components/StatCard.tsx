import { Paper, Text, ThemeIcon, Group } from "@mantine/core";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

export function StatCard({ label, value, icon, color = "blue", to, hint }: {
  label: string; value: ReactNode; icon: ReactNode; color?: string; to?: string; hint?: string;
}) {
  const content = (
    <Paper withBorder p="md" radius="md" style={{ height: "100%" }}>
      <Group justify="space-between" align="flex-start" wrap="nowrap">
        <div>
          <Text size="xs" c="dimmed" tt="uppercase" fw={600}>
            {label}
          </Text>
          <Text fz={28} fw={700} lh={1.2} mt={4}>
            {value}
          </Text>
          {hint && (
            <Text size="xs" c="dimmed" mt={2}>
              {hint}
            </Text>
          )}
        </div>
        <ThemeIcon variant="light" color={color} size="lg" radius="md">
          {icon}
        </ThemeIcon>
      </Group>
    </Paper>
  );
  return to ? (
    <Link to={to} style={{ textDecoration: "none", color: "inherit" }}>
      {content}
    </Link>
  ) : (
    content
  );
}

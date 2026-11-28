import { Badge } from "@mantine/core";

import { DOC_STATUS, STATUS } from "../utils/format";

export function StatusBadge({ status, size = "sm" }: { status: string; size?: "xs" | "sm" | "md" | "lg" }) {
  const s = STATUS[status] ?? { label: status, color: "gray" };
  return (
    <Badge color={s.color} variant="light" size={size}>
      {s.label}
    </Badge>
  );
}

export function DocStatusBadge({ status }: { status: string }) {
  const s = DOC_STATUS[status] ?? { label: status, color: "gray" };
  return (
    <Badge color={s.color} variant="dot" size="sm">
      {s.label}
    </Badge>
  );
}

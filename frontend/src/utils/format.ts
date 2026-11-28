import dayjs from "dayjs";
import "dayjs/locale/fr";

dayjs.locale("fr");

export const fmtDate = (d?: string | null) => (d ? dayjs(d).format("DD/MM/YYYY") : "—");
export const fmtDateTime = (d?: string | null) => (d ? dayjs(d).format("DD/MM/YYYY HH:mm") : "—");
export const fmtTime = (d?: string | null) => (d ? dayjs(d).format("HH:mm") : "—");
export const fmtLongDate = (d?: string | null) => (d ? dayjs(d).format("dddd D MMMM YYYY") : "—");
export const fromNow = (d?: string | null) => {
  if (!d) return "";
  const days = dayjs(d).startOf("day").diff(dayjs().startOf("day"), "day");
  if (days === 0) return "aujourd'hui";
  if (days > 0) return `dans ${days} j`;
  return `il y a ${-days} j`;
};

export const STATUS: Record<string, { label: string; color: string }> = {
  DRAFT: { label: "Brouillon", color: "gray" },
  SUBMITTED: { label: "Soumis", color: "blue" },
  REJECTED: { label: "Refusé", color: "red" },
  VALIDATED: { label: "Validé", color: "teal" },
  IN_PROGRESS: { label: "En cours", color: "cyan" },
  REPORT_SUBMITTED: { label: "Rapport déposé", color: "violet" },
  DEFENSE_SCHEDULED: { label: "Soutenance planifiée", color: "orange" },
  DEFENDED: { label: "Soutenu", color: "green" },
};
export const STATUS_ORDER = Object.keys(STATUS);

export const DOC_STATUS: Record<string, { label: string; color: string }> = {
  PENDING: { label: "En attente", color: "yellow" },
  ACCEPTED: { label: "Accepté", color: "green" },
  REFUSED: { label: "Refusé", color: "red" },
};

export const DOC_KINDS = [
  { value: "CONVENTION", label: "Convention de stage" },
  { value: "ATTESTATION", label: "Attestation de stage" },
  { value: "REPORT", label: "Rapport" },
  { value: "OTHER", label: "Autre" },
];

export const fmtSize = (bytes: number) =>
  bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} Mo` : `${Math.max(1, Math.round(bytes / 1024))} Ko`;

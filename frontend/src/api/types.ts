import type { components } from "./schema";

type S = components["schemas"];
export type Me = S["Me"];
export type Role = "STUDENT" | "TEACHER" | "ADMIN";
export type Department = S["Department"];
export type AcademicSession = S["AcademicSession"];
export type Room = S["Room"];
export type Company = S["Company"];
export type InternshipList = S["InternshipList"];
export type InternshipDetail = S["InternshipDetail"];
export type InternshipStatus = S["InternshipStatusEnum"];
export type DocumentT = S["Document"];
export type DocumentKind = S["KindEnum"];
export type Suggestion = S["Suggestion"];
export type Student = S["Student"];
export type Teacher = S["Teacher"];
export type Defense = S["Defense"];
export type CheckResult = S["CheckResult"];
export type NotificationT = S["Notification"];
export type ImportReport = S["ImportReport"];

export interface DashboardData {
  role: Role;
  data: Record<string, any>;
}

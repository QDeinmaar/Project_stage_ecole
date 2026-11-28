import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";

import { api, errorMessage } from "./client";
import type {
  AcademicSession, Company, DashboardData, Defense, Department, InternshipDetail, InternshipList,
  NotificationT, Room, Student, Suggestion, Teacher,
} from "./types";

const get = <T,>(url: string, params?: object) => api.get<T>(url, { params }).then((r) => r.data);

export const useDashboard = () => useQuery({ queryKey: ["dashboard"], queryFn: () => get<DashboardData>("/dashboard/") });
export const useDepartments = () => useQuery({ queryKey: ["departments"], queryFn: () => get<Department[]>("/departments/") });
export const useSessions = () => useQuery({ queryKey: ["sessions"], queryFn: () => get<AcademicSession[]>("/sessions/") });
export const useRooms = () => useQuery({ queryKey: ["rooms"], queryFn: () => get<Room[]>("/rooms/") });
export const useTeachers = () => useQuery({ queryKey: ["teachers"], queryFn: () => get<Teacher[]>("/teachers/") });
export const useStudents = (params?: object) =>
  useQuery({ queryKey: ["students", params], queryFn: () => get<Student[]>("/students/", params) });
export const useCompanies = (search: string) =>
  useQuery({ queryKey: ["companies", search], queryFn: () => get<Company[]>("/companies/", { search }) });

export const useInternships = (params?: Record<string, string | undefined>) =>
  useQuery({ queryKey: ["internships", params], queryFn: () => get<InternshipList[]>("/internships/", params) });
export const useInternship = (id?: string | number) =>
  useQuery({ queryKey: ["internship", String(id)], queryFn: () => get<InternshipDetail>(`/internships/${id}/`), enabled: !!id });
export const useMyInternship = () =>
  useQuery({
    queryKey: ["internship", "mine"],
    queryFn: () => api.get<InternshipDetail>("/internships/mine/").then((r) => r.data).catch((e) => {
      if (e.response?.status === 404) return null;
      throw e;
    }),
  });
export const useSuggestions = (id?: number, enabled = true) =>
  useQuery({ queryKey: ["suggestions", id], queryFn: () => get<Suggestion[]>(`/internships/${id}/suggestions/`), enabled: !!id && enabled });

export const useDefenses = (params?: object) =>
  useQuery({ queryKey: ["defenses", params], queryFn: () => get<Defense[]>("/defenses/", params) });

export const useNotifications = () =>
  useQuery({ queryKey: ["notifications"], queryFn: () => get<NotificationT[]>("/notifications/") });
export const useUnreadCount = () =>
  useQuery({
    queryKey: ["notifications", "unread"],
    queryFn: () => get<{ unread: number }>("/notifications/unread_count/"),
    refetchInterval: 30_000,
  });

/** Mutation helper: shows a success/error toast and refreshes the given query keys. */
export function useAction<TVars = void, TRes = unknown>(
  fn: (vars: TVars) => Promise<TRes>,
  opts: { success?: string; invalidate?: string[][]; onSuccess?: (res: TRes) => void } = {},
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (res) => {
      if (opts.success) notifications.show({ color: "green", message: opts.success });
      const keys = opts.invalidate ?? [["internship"], ["internships"], ["dashboard"], ["defenses"], ["notifications"]];
      keys.forEach((queryKey) => qc.invalidateQueries({ queryKey }));
      opts.onSuccess?.(res);
    },
    onError: (err) =>
      notifications.show({ color: "red", title: "Action impossible", message: errorMessage(err), autoClose: 8000 }),
  });
}

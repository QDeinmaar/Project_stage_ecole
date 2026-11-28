import { AppShell, Avatar, Burger, Group, Menu, NavLink, Text, UnstyledButton, Badge, ActionIcon, useMantineColorScheme } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import {
  IconBriefcase, IconCalendarEvent, IconChevronDown, IconDashboard, IconLogout, IconMoon, IconSchool,
  IconSettings, IconSun, IconUsers, IconUserStar,
} from "@tabler/icons-react";
import type { ReactNode } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";

import { useAuth } from "../auth/AuthContext";
import { NotificationBell } from "../components/NotificationBell";

interface Item { to: string; label: string; icon: ReactNode; exact?: boolean }

const NAV: Record<string, Item[]> = {
  ADMIN: [
    { to: "/admin", label: "Tableau de bord", icon: <IconDashboard size={18} />, exact: true },
    { to: "/admin/internships", label: "Stages", icon: <IconBriefcase size={18} /> },
    { to: "/admin/planning", label: "Soutenances", icon: <IconCalendarEvent size={18} /> },
    { to: "/admin/students", label: "Étudiants", icon: <IconSchool size={18} /> },
    { to: "/admin/teachers", label: "Enseignants", icon: <IconUserStar size={18} /> },
    { to: "/admin/settings", label: "Paramètres", icon: <IconSettings size={18} /> },
  ],
  TEACHER: [
    { to: "/teacher", label: "Mes étudiants", icon: <IconUsers size={18} />, exact: true },
    { to: "/teacher/defenses", label: "Mes soutenances", icon: <IconCalendarEvent size={18} /> },
  ],
  STUDENT: [
    { to: "/student", label: "Tableau de bord", icon: <IconDashboard size={18} />, exact: true },
    { to: "/student/internship", label: "Mon stage", icon: <IconBriefcase size={18} /> },
  ],
};

const ROLE_LABEL: Record<string, string> = { ADMIN: "Administration", TEACHER: "Enseignant", STUDENT: "Étudiant" };

export function AppLayout() {
  const [opened, { toggle, close }] = useDisclosure();
  const { user, logout } = useAuth();
  const location = useLocation();
  const { colorScheme, toggleColorScheme } = useMantineColorScheme();
  if (!user) return null;
  const items = NAV[user.role] ?? [];

  return (
    <AppShell header={{ height: 60 }} navbar={{ width: 240, breakpoint: "sm", collapsed: { mobile: !opened } }} padding="lg">
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between" wrap="nowrap">
          <Group gap="sm" wrap="nowrap">
            <Burger opened={opened} onClick={toggle} hiddenFrom="sm" size="sm" />
            <img src="/favicon.svg" width={28} height={28} alt="" />
            <Text fw={700} visibleFrom="xs">
              Gestion des stages
            </Text>
            <Badge variant="light" visibleFrom="md">
              {ROLE_LABEL[user.role]}
            </Badge>
          </Group>
          <Group gap="xs" wrap="nowrap">
            <ActionIcon variant="subtle" size="lg" onClick={toggleColorScheme} aria-label="Thème">
              {colorScheme === "dark" ? <IconSun size={18} /> : <IconMoon size={18} />}
            </ActionIcon>
            <NotificationBell />
            <Menu position="bottom-end" width={220}>
              <Menu.Target>
                <UnstyledButton>
                  <Group gap={6} wrap="nowrap">
                    <Avatar color="blue" radius="xl" size={32}>
                      {(user.first_name?.[0] ?? "") + (user.last_name?.[0] ?? "")}
                    </Avatar>
                    <Text size="sm" fw={500} visibleFrom="sm">
                      {user.full_name}
                    </Text>
                    <IconChevronDown size={14} />
                  </Group>
                </UnstyledButton>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Label>{user.email}</Menu.Label>
                <Menu.Item color="red" leftSection={<IconLogout size={16} />} onClick={logout}>
                  Se déconnecter
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
        </Group>
      </AppShell.Header>
      <AppShell.Navbar p="sm">
        {items.map((it) => {
          const active = it.exact ? location.pathname === it.to : location.pathname.startsWith(it.to);
          return (
            <NavLink key={it.to} component={Link} to={it.to} label={it.label} leftSection={it.icon} active={active}
              onClick={close} style={{ borderRadius: 8 }} mb={2} />
          );
        })}
      </AppShell.Navbar>
      <AppShell.Main>
        <Outlet />
      </AppShell.Main>
    </AppShell>
  );
}

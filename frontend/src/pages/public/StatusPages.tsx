import { Button, Center, Stack, Text, Title } from "@mantine/core";
import { Link } from "react-router-dom";

export function MessagePage({ code, title, text }: { code: string; title: string; text: string }) {
  return (
    <Center mih="100vh" p="md">
      <Stack align="center" gap="xs">
        <Text fz={64} fw={800} c="dimmed">
          {code}
        </Text>
        <Title order={3}>{title}</Title>
        <Text c="dimmed">{text}</Text>
        <Button component={Link} to="/" mt="md">
          Retour à l'accueil
        </Button>
      </Stack>
    </Center>
  );
}

export const NotFoundPage = () => <MessagePage code="404" title="Page introuvable" text="Cette page n'existe pas." />;
export const ForbiddenPage = () => (
  <MessagePage code="403" title="Accès refusé" text="Votre rôle ne permet pas d'accéder à cette page." />
);

import { createFileRoute } from "@tanstack/react-router";
import { handleVaultRead, handleVaultWrite } from "@/lib/mindprint/vault-sync.server";

export const Route = createFileRoute("/api/vault-sync")({
  server: { handlers: {
    GET: ({request}) => handleVaultRead(request),
    POST: ({request}) => handleVaultWrite(request),
  }},
});

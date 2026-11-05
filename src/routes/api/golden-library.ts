import { createFileRoute } from "@tanstack/react-router";
import { handleGoldenLibrary } from "@/lib/mindprint/golden-library.server";
export const Route=createFileRoute("/api/golden-library")({server:{handlers:{POST:({request})=>handleGoldenLibrary(request)}}});

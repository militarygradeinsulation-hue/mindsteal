import { createFileRoute } from "@tanstack/react-router";
import { packageCheckout,packageWebhook,packageStatus,packageConfig } from "@/lib/mindprint/package-commerce.server";
export const Route=createFileRoute("/api/public/packages")({server:{handlers:{
 GET:({request})=>{const a=new URL(request.url).searchParams.get("action");return a==="config"?packageConfig():a==="status"?packageStatus(request):Response.json({error:"Not found"},{status:404});},
 POST:({request})=>{const a=new URL(request.url).searchParams.get("action");return a==="checkout"?packageCheckout(request):a==="webhook"?packageWebhook(request):Response.json({error:"Not found"},{status:404});},
}}});

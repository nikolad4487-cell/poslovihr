import "server-only";
import { NextResponse } from "next/server";
import { sessionClient } from "./supabase/server";

export function failure(message: string, status: number) {
  return NextResponse.json({error:message}, {status, headers:{"Cache-Control":"no-store"}});
}
export function mutationAllowed(request: Request) {
  return request.headers.get("origin") === `${new URL(request.url).protocol}//${request.headers.get("host")}`
    && request.headers.get("content-type")?.split(";")[0] === "application/json";
}
export async function requireAccount(admin = false) {
  const client = await sessionClient();
  if (!client) return {error:failure("Prijava trenutačno nije dostupna.",503)};
  const {data:{user},error} = await client.auth.getUser();
  if (error || !user) return {error:failure("Potrebna je prijava.",401)};
  const {data:profile,error:profileError} = await client.from("profiles").select("id,full_name,role").eq("id",user.id).maybeSingle();
  if (profileError || !profile) return {error:failure("Profil nije dostupan.",503)};
  if (admin && profile.role !== "admin") return {error:failure("Pristup je dopušten samo administratoru.",403)};
  return {client,user,profile};
}
export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

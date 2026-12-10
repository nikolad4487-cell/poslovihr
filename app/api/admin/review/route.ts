import { NextResponse } from "next/server";
import { requireAccount, failure, mutationAllowed, uuidPattern } from "@/lib/account-server";
import { privilegedClient } from "@/lib/supabase/server";
export async function POST(request: Request) {
  if (!mutationAllowed(request)) return failure("Nedopušten zahtjev.",403);
  const account = await requireAccount(true);
  if (account.error) return account.error;
  let body;
  try { body = await request.json(); } catch { return failure("Neispravan zahtjev.",400); }
  if (!body || !["employer","job"].includes(body.kind) || typeof body.id !== "string" || !uuidPattern.test(body.id) || typeof body.approve !== "boolean") return failure("Neispravna odluka.",400);
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (reason.length > 1000 || (body.kind === "job" && !body.approve && !reason)) return failure("Za odbijanje oglasa unesi obrazloženje do 1000 znakova.",400);
  // Only after session verification and a database-backed admin role check.
  const service = privilegedClient();
  if (!service) return failure("Administratorsko odobravanje još nije konfigurirano.",503);
  const {error} = body.kind === "employer"
    ? await service.rpc("review_employer_account_request",{request_id:body.id,reviewer_id:account.user.id,approve:body.approve})
    : await service.rpc("review_job",{target_job_id:body.id,reviewer_id:account.user.id,approve:body.approve,reason});
  if (error) return failure(error.code === "42501" ? "Nemaš ovlasti za ovu odluku." : "Odluka nije spremljena. Osvježi popis; zapis je možda već obrađen ili oglas nije valjan.",error.code === "42501" ? 403 : 409);
  return NextResponse.json({ok:true},{headers:{"Cache-Control":"no-store"}});
}

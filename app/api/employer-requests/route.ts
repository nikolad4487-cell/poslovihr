import { NextResponse } from "next/server";
import { requireAccount, failure, mutationAllowed } from "@/lib/account-server";

export async function POST(request: Request) {
  if (!mutationAllowed(request)) return failure("Nedopušten zahtjev.",403);
  const account = await requireAccount();
  if (account.error) return account.error;
  if (account.profile.role !== "job_seeker") return failure("Zahtjev je namijenjen kandidatima za poslodavački račun.",403);
  let body;
  try { body = await request.json(); } catch { return failure("Neispravan zahtjev.",400); }
  const name = typeof body?.company_name === "string" ? body.company_name.trim() : "";
  if (name.length < 2 || name.length > 200) return failure("Naziv tvrtke mora imati od 2 do 200 znakova.",400);
  const {data,error} = await account.client.from("employer_account_requests").insert({user_id:account.user.id,company_name:name}).select("id,status").single();
  if (error) return failure(error.code === "23505" ? "Već imaš zahtjev na čekanju." : "Zahtjev nije spremljen. Pokušaj ponovno.",error.code === "23505" ? 409 : 503);
  return NextResponse.json(data,{status:201,headers:{"Cache-Control":"no-store"}});
}

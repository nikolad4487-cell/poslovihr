import { NextResponse } from "next/server";
import { requireAccount,failure,mutationAllowed,uuidPattern } from "@/lib/account-server";
import { parseJobInput } from "@/lib/job-input";
type Context={params:Promise<{id:string}>};
const fields="id,title,company_name,city,hours_per_day,salary_min,salary_max,salary_period,hourly_rate,work_start_date,work_end_date,employment_type,work_mode,category,description,source_type,status,updated_at";
export async function GET(_request:Request,{params}:Context) {
  const account=await requireAccount();if(account.error)return account.error;
  if(account.profile.role!=="employer")return failure("Potreban je poslodavački račun.",403);
  const {id}=await params;if(!uuidPattern.test(id))return failure("Oglas nije pronađen.",404);
  const {data,error}=await account.client.from("jobs").select(fields).eq("id",id).eq("employer_id",account.user.id).maybeSingle();
  if(error)return failure("Oglas nije dostupan.",503);
  if(!data)return failure("Oglas nije pronađen.",404);
  if(data.source_type!=="platform")return failure("Uređivanje uvezenih oglasa nije dostupno.",403);
  return NextResponse.json(data,{headers:{"Cache-Control":"no-store"}});
}
export async function PATCH(request:Request,{params}:Context) {
  if(!mutationAllowed(request))return failure("Nedopušten zahtjev.",403);
  const account=await requireAccount();if(account.error)return account.error;
  if(account.profile.role!=="employer")return failure("Potreban je poslodavački račun.",403);
  const {id}=await params;if(!uuidPattern.test(id))return failure("Oglas nije pronađen.",404);
  let body;try{body=await request.json()}catch{return failure("Neispravan zahtjev.",400)}
  const parsed=parseJobInput(body);if(!parsed.data)return failure(parsed.error||"Neispravni podaci oglasa.",400);
  if(typeof body.expected_updated_at!=="string"||!Number.isFinite(Date.parse(body.expected_updated_at)))return failure("Osvježi oglas prije uređivanja.",400);
  const current=await account.client.from("jobs").select("id,status,source_type").eq("id",id).eq("employer_id",account.user.id).maybeSingle();
  if(current.error)return failure("Oglas nije dostupan.",503);
  if(!current.data)return failure("Oglas nije pronađen.",404);
  if(current.data.source_type!=="platform")return failure("Uređivanje uvezenih oglasa nije dostupno.",403);
  const {data,error}=await account.client.from("jobs").update(parsed.data).eq("id",id).eq("employer_id",account.user.id).eq("source_type","platform").eq("status",current.data.status).eq("updated_at",body.expected_updated_at).select("id,status,updated_at").maybeSingle();
  if(error)return failure("Izmjene nisu spremljene. Pokušaj ponovno.",503);
  if(!data)return failure("Oglas je u međuvremenu izmijenjen. Ponovno otvori uređivanje.",409);
  return NextResponse.json(data,{headers:{"Cache-Control":"no-store"}});
}

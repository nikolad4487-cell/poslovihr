import { NextResponse } from "next/server";
import { requireAccount, failure, mutationAllowed } from "@/lib/account-server";
import { parseJobInput } from "@/lib/job-input";
export async function POST(request:Request) {
  if(!mutationAllowed(request))return failure("Nedopušten zahtjev.",403);
  const account=await requireAccount();if(account.error)return account.error;
  if(account.profile.role!=="employer")return failure("Za objavljivanje je potreban odobren poslodavački račun.",403);
  let body;try{body=await request.json()}catch{return failure("Neispravan zahtjev.",400)}
  const parsed=parseJobInput(body);if(!parsed.data)return failure(parsed.error||"Neispravni podaci oglasa.",400);
  const {error}=await account.client.from("jobs").insert({...parsed.data,employer_id:account.user.id,source_type:"platform",status:"pending"});
  if(error)return failure("Oglas nije spremljen. Provjeri podatke i pokušaj ponovno.",503);
  return NextResponse.json({ok:true},{status:201,headers:{"Cache-Control":"no-store"}});
}

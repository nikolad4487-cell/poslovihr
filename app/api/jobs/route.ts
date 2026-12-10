import { NextResponse } from "next/server";
import { requireAccount, failure, mutationAllowed } from "@/lib/account-server";
import { parseJobTerms } from "@/lib/job-terms";
export async function POST(request:Request) {
  if(!mutationAllowed(request))return failure("Nedopušten zahtjev.",403);
  const account=await requireAccount();if(account.error)return account.error;
  if(account.profile.role!=="employer")return failure("Za objavljivanje je potreban odobren poslodavački račun.",403);
  let body;try{body=await request.json()}catch{return failure("Neispravan zahtjev.",400)}
  if(!body||typeof body!=="object"||Array.isArray(body))return failure("Neispravan zahtjev.",400);
  const terms=parseJobTerms(body);if(terms.error)return failure(terms.error,400);
  const text=(key:string,max:number)=>typeof body[key]==="string"?body[key].trim().slice(0,max):"";
  const title=text("title",200),company=text("company_name",200),description=text("description",20000);
  if(!title||!company||!description)return failure("Unesi naziv radnog mjesta, tvrtku i opis posla.",400);
  if(body.hours_per_day!==null&&body.hours_per_day!==undefined&&typeof body.hours_per_day!=="string"&&typeof body.hours_per_day!=="number")return failure("Neispravno radno vrijeme.",400);
  const hours=body.hours_per_day===""||body.hours_per_day===null||body.hours_per_day===undefined?null:Number(body.hours_per_day);
  if(hours!==null&&(!Number.isFinite(hours)||hours<=0||hours>24||!Number.isInteger(hours*10)))return failure("Sati dnevno moraju biti između 0 i 24, s najviše jednom decimalom.",400);
  const {error}=await account.client.from("jobs").insert({...terms.data,employer_id:account.user.id,title,company_name:company,description,city:text("city",200)||null,hours_per_day:hours,category:text("category",100)||"Ostalo",work_mode:text("work_mode",100)||"Na lokaciji",source_type:"platform",status:"pending"});
  if(error)return failure("Oglas nije spremljen. Provjeri podatke i pokušaj ponovno.",503);
  return NextResponse.json({ok:true},{status:201,headers:{"Cache-Control":"no-store"}});
}

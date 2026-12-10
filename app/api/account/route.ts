import { NextResponse } from "next/server";
import { requireAccount, failure } from "@/lib/account-server";

export async function GET() {
  const account = await requireAccount();
  if (account.error) return account.error;
  const {client,user,profile} = account;
  const [requests,jobs] = await Promise.all([
    client.from("employer_account_requests").select("id,company_name,status,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(1),
    client.from("jobs").select("id,title,status,source_type,created_at").eq("employer_id",user.id).order("created_at",{ascending:false}).limit(50),
  ]);
  if (requests.error || jobs.error) return failure("Podaci računa nisu dostupni. Pokušaj ponovno.",503);
  const reasons = new Map<string,string>();
  if (profile.role === "employer" && jobs.data.length) {
    const reviews = await client.from("job_reviews").select("job_id,reason,created_at").in("job_id",jobs.data.map(job=>job.id)).order("created_at",{ascending:false}).limit(100);
    if (reviews.error) return failure("Povijest odluka trenutačno nije dostupna.",503);
    for (const review of reviews.data) if (!reasons.has(review.job_id)) reasons.set(review.job_id,review.reason);
  }
  return NextResponse.json({profile,request:requests.data[0] ?? null,jobs:jobs.data.map(job=>({...job,review_reason:reasons.get(job.id)||""}))}, {headers:{"Cache-Control":"no-store"}});
}

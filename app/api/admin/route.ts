import { NextResponse } from "next/server";
import { requireAccount, failure } from "@/lib/account-server";
export async function GET() {
  const account = await requireAccount(true);
  if (account.error) return account.error;
  const [requests,jobs] = await Promise.all([
    account.client.from("employer_account_requests").select("id,user_id,company_name,created_at").eq("status","pending").order("created_at").limit(100),
    account.client.from("jobs").select("id,employer_id,title,company_name,city,hours_per_day,salary_min,salary_max,salary_period,hourly_rate,work_start_date,work_end_date,category,work_mode,employment_type,description,expires_at,created_at").eq("status","pending").order("created_at").limit(100),
  ]);
  if (requests.error || jobs.error) return failure("Pregled zahtjeva nije dostupan.",503);
  return NextResponse.json({requests:requests.data,jobs:jobs.data},{headers:{"Cache-Control":"no-store"}});
}

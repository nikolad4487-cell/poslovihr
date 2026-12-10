import "server-only";
import { cache } from "react";
import { createClient } from "@supabase/supabase-js";
import { demoJobs } from "./demo-jobs";
import type { Job } from "./jobs";

// A public detail URL never inherits owner/admin access from a signed-in session.
export const getPublicJob = cache(async (id:string):Promise<Job|null> => {
  const demo=demoJobs.find(job=>job.id===id);
  if(demo)return demo;
  if(!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))return null;
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!url||!key)return null;
  const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:"no-store"})}});
  const {data,error}=await client.from("jobs").select("id,title,company_name,city,county,hours_per_day,hours_per_week,salary_min,salary_max,salary_period,hourly_rate,work_start_date,work_end_date,employment_type,work_mode,category,experience_level,description,application_method,source_type,source_name,source_url,created_at,published_at,expires_at,status").eq("id",id).eq("status","published").or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`).maybeSingle();
  if(error)throw new Error("Detalji oglasa trenutačno nisu dostupni.");
  if(!data||data.status!=="published"||(data.expires_at&&new Date(data.expires_at).getTime()<=Date.now()))return null;
  return data as Job;
});

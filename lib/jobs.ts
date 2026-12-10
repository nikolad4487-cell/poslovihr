import type { JobTerms } from "./job-terms";
export type Job = JobTerms & {
  id:string;title:string;company_name:string;city:string|null;
  hours_per_day:number|null;hours_per_week?:number|null;county?:string|null;
  work_mode:string;category:string;description:string;
  source_type:string;source_url:string|null;source_name?:string|null;
  created_at:string;published_at?:string|null;expires_at?:string|null;
  status?:string;experience_level?:string|null;application_method?:string;
};
export function externalJobUrl(value:string|null|undefined) {
  if(!value)return null;
  try {const url=new URL(value);return ["https:","http:"].includes(url.protocol)&&!url.username&&!url.password?url.href:null;}catch{return null;}
}

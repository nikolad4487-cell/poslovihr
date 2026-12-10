export const employmentTypes = ["Ugovor o radu", "Studentski ugovor", "Učenički ugovor"] as const;
export type EmploymentType = typeof employmentTypes[number];
export function isHourly(type: string) {return type === "Studentski ugovor" || type === "Učenički ugovor";}
export function parseJobTerms(input: Record<string,unknown>) {
  const type = input.employment_type;
  if (!employmentTypes.includes(type as EmploymentType)) return {error:"Odaberi vrstu angažmana."};
  const amount = (value:unknown) => {
    if (value === "" || value === null || value === undefined) return null;
    if (typeof value !== "string" && typeof value !== "number") return NaN;
    const text=String(value);
    if (!/^\d+(\.\d{1,2})?$/.test(text)) return NaN;
    const n=Number(text);return n<=99999999.99?n:NaN;
  };
  const hourly=isHourly(String(type));
  const rate=hourly?amount(input.hourly_rate):null;
  const min=hourly?null:amount(input.salary_min);
  const max=hourly?null:amount(input.salary_max);
  if ([rate,min,max].some(n=>n!==null&&!Number.isFinite(n))) return {error:"Iznosi moraju biti nenegativni, s najviše dvije decimale."};
  if (hourly&&rate===null) return {error:"Unesi satnicu."};
  if (min!==null&&max!==null&&max<min) return {error:"Maksimalna plaća ne može biti manja od minimalne."};
  const validDate=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number(v.slice(0,4))>=1900&&Number.isFinite(new Date(v+"T00:00:00Z").getTime())&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
  const start=input.work_start_date;
  const end=input.work_end_date || null;
  if(!validDate(start)) return {error:"Unesi ispravan datum početka rada."};
  if(end!==null&&!validDate(end)) return {error:"Unesi ispravan datum završetka rada."};
  if(typeof end==="string"&&end<start) return {error:"Završetak rada ne može biti prije početka."};
  return {data:{employment_type:String(type),salary_period:hourly?"hourly":"monthly",hourly_rate:rate,salary_min:min,salary_max:max,work_start_date:start,work_end_date:end}};
}
export type JobTerms = {employment_type:string;salary_period?:string;hourly_rate?:number|null;salary_min:number|null;salary_max:number|null;work_start_date?:string|null;work_end_date?:string|null};
export function compensationLabel(job:JobTerms) {
  const currency=(n:number)=>new Intl.NumberFormat("hr-HR",{maximumFractionDigits:2}).format(n);
  if(job.hourly_rate!==null&&job.hourly_rate!==undefined)return `${currency(job.hourly_rate)} €/sat`;
  const unit=job.salary_period==="hourly"?"€/sat":"€/mj.";
  if(job.salary_min!==null||job.salary_max!==null)return `${job.salary_min!==null?currency(job.salary_min):"—"} – ${job.salary_max!==null?currency(job.salary_max):"—"} ${unit}`;
  return isHourly(job.employment_type)?"Satnica po dogovoru":"Plaća po dogovoru";
}
export function workDatesLabel(job:Pick<JobTerms,"work_start_date"|"work_end_date">) {
  const format=(s:string)=>{const [y,m,d]=s.split("-");return `${d}.${m}.${y}.`};
  if(!job.work_start_date)return "Početak rada nije naveden";
  return `Od ${format(job.work_start_date)}${job.work_end_date?` do ${format(job.work_end_date)}`:" · završetak nije određen"}`;
}

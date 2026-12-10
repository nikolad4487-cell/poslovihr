import { parseJobTerms } from "./job-terms";
export function parseJobInput(input:unknown) {
  if(!input||typeof input!=="object"||Array.isArray(input))return {error:"Neispravan zahtjev."};
  const body=input as Record<string,unknown>;
  const terms=parseJobTerms(body);if(!terms.data)return {error:terms.error||"Neispravni uvjeti rada."};
  const text=(key:string,max:number)=>typeof body[key]==="string"?(body[key] as string).trim().slice(0,max):"";
  const title=text("title",200),company=text("company_name",200),description=text("description",20000);
  if(!title||!company||!description)return {error:"Unesi naziv radnog mjesta, tvrtku i opis posla."};
  if(body.hours_per_day!==null&&body.hours_per_day!==undefined&&typeof body.hours_per_day!=="string"&&typeof body.hours_per_day!=="number")return {error:"Neispravno radno vrijeme."};
  const hours=body.hours_per_day===""||body.hours_per_day===null||body.hours_per_day===undefined?null:Number(body.hours_per_day);
  if(hours!==null&&(!Number.isFinite(hours)||hours<=0||hours>24||!Number.isInteger(hours*10)))return {error:"Sati dnevno moraju biti između 0 i 24, s najviše jednom decimalom."};
  return {data:{...terms.data,title,company_name:company,description,city:text("city",200)||null,hours_per_day:hours,category:text("category",100)||"Ostalo",work_mode:text("work_mode",100)||"Na lokaciji"}};
}

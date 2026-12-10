import type { Job } from "./jobs";

export const demoJobs: Job[] = [
  { id:"demo-1", title:"Administrativni djelatnik", company_name:"Primjer tvrtke", city:"Zagreb", hours_per_day:4, salary_min:650, salary_max:800, employment_type:"Ugovor o radu", work_mode:"U uredu", category:"Administracija", description:"Demonstracijski oglas. Nije stvarna ponuda za posao.", source_type:"platform", source_url:null, created_at:new Date().toISOString() },
  { id:"demo-2", title:"Korisnička podrška", company_name:"Primjer Digital", city:"Osijek", hours_per_day:6, salary_min:850, salary_max:1000, employment_type:"Ugovor o radu", work_mode:"Rad od kuće", category:"Korisnička podrška", description:"Demonstracijski oglas. Nije stvarna ponuda za posao.", source_type:"partner", source_url:"https://example.com", created_at:new Date().toISOString() },
  { id:"demo-3", title:"Prodajni asistent", company_name:"Primjer trgovine", city:"Split", hours_per_day:4, salary_min:600, salary_max:750, employment_type:"Ugovor o radu", work_mode:"Na lokaciji", category:"Trgovina", description:"Demonstracijski oglas. Nije stvarna ponuda za posao.", source_type:"platform", source_url:null, created_at:new Date().toISOString() }
];


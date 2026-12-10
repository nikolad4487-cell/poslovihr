import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getPublicJob } from "@/lib/public-job";
import { compensationLabel, workDatesLabel } from "@/lib/job-terms";
import { externalJobUrl } from "@/lib/jobs";

export const dynamic="force-dynamic";
type Props={params:Promise<{id:string}>};
export async function generateMetadata({params}:Props):Promise<Metadata> {
  const {id}=await params;const job=await getPublicJob(id);
  return {title:job?`${job.title} — ${job.company_name} | PosloviHR`:"Oglas nije dostupan | PosloviHR",description:job?`${job.title} · ${job.company_name} · ${job.city||"Hrvatska"}`:undefined,robots:{index:!!job&&!id.startsWith("demo-"),follow:true}};
}
export default async function JobDetails({params}:Props) {
  const {id}=await params;const job=await getPublicJob(id);if(!job)notFound();
  const demo=id.startsWith("demo-");
  const external=externalJobUrl(job.source_url);
  const externalApplication=job.application_method==="external"||job.source_type==="partner";
  const formatDate=(value:string)=>new Intl.DateTimeFormat("hr-HR",{timeZone:"Europe/Zagreb"}).format(new Date(value));
  return <main className="shell jobDetails">
    <Link className="backLink" href="/">← Svi oglasi</Link>
    {demo&&<p className="demoBanner" role="note">Demonstracijski oglas — nije stvarna ponuda za posao. Prijave nisu dostupne.</p>}
    <header className="jobDetailsHeader"><span className="eyebrow">{job.company_name}</span><h1>{job.title}</h1><p>{job.city||"Hrvatska"}{job.county?` · ${job.county}`:""} · {job.work_mode}</p><p className="detailPay">{compensationLabel(job)}</p></header>
    <div className="jobDetailsGrid"><div>
      <section className="detailSection"><h2>Opis posla</h2><p className="jobDescription">{job.description||"Opis nije naveden."}</p></section>
      <section className="detailSection"><h2>Uvjeti rada</h2><dl className="termsList">
        <div><dt>Vrsta angažmana</dt><dd>{job.employment_type}</dd></div>
        <div><dt>Područje rada</dt><dd>{job.category}</dd></div>
        <div><dt>Radno vrijeme</dt><dd>{job.hours_per_day?`${job.hours_per_day} sati dnevno`:"Po dogovoru"}{job.hours_per_week?` · ${job.hours_per_week} sati tjedno`:""}</dd></div>
        <div><dt>Način rada</dt><dd>{job.work_mode}</dd></div>
        <div><dt>Razdoblje rada</dt><dd>{workDatesLabel(job)}</dd></div>
        {job.experience_level&&<div><dt>Iskustvo</dt><dd>{job.experience_level}</dd></div>}
      </dl></section>
    </div><aside className="detailSection applicationPanel">
      <h2>Prijava na oglas</h2>
      {demo?<p>Ovaj oglas služi samo za prikaz platforme.</p>:externalApplication&&external?<><p>Prijava se nastavlja na stranici izvora oglasa.</p><a className="btn primary" href={external} target="_blank" rel="noopener noreferrer">Otvori prijavu na izvornoj stranici ↗</a></>:externalApplication?<p>Poveznica za prijavu nije dostupna.</p>:<p>Prijave putem PosloviHR-a još nisu dostupne.</p>}
      <dl className="termsList"><div><dt>Izvor</dt><dd>{job.source_type==="platform"?"PosloviHR":job.source_name||"Vanjski izvor"}</dd></div>
        {!demo&&<div><dt>Datum objave</dt><dd>{formatDate(job.published_at||job.created_at)}</dd></div>}
        {job.expires_at&&<div><dt>Oglas vrijedi do</dt><dd>{formatDate(job.expires_at)}</dd></div>}
      </dl>
    </aside></div>
  </main>;
}

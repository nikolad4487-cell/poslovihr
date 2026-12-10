"use client";
import { compensationLabel, workDatesLabel, type JobTerms } from "@/lib/job-terms";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type EmployerRequest = {id:string;user_id:string;company_name:string;created_at:string};
type PendingJob = JobTerms & {id:string;employer_id:string;title:string;company_name:string;city:string|null;hours_per_day:number|null;salary_min:number|null;salary_max:number|null;category:string;work_mode:string;employment_type:string;description:string;expires_at:string|null};
export default function AdminDashboard() {
  const [data,setData] = useState<{requests:EmployerRequest[];jobs:PendingJob[]}|null>(null);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [busy,setBusy] = useState(false);
  const [reasons,setReasons] = useState<Record<string,string>>({});
  const load = useCallback(async()=>{
    try {
      const response = await fetch("/api/admin",{cache:"no-store"});
      const result = await response.json();
      if (!response.ok) {setData(null);setError(result.error || "Pregled nije dostupan.");return;}
      setData(result);setError("");
    } catch {setData(null);setError("Povezivanje nije uspjelo. Pokušaj ponovno.");}
  },[]);
  useEffect(()=>{void load()},[load]);
  async function review(kind:"employer"|"job",id:string,approve:boolean) {
    const reason = reasons[id]?.trim() || "";
    if(kind==="job"&&!approve&&!reason){setError("Za odbijanje oglasa unesi obrazloženje.");return;}
    setBusy(true);setError("");setNotice("");
    try {
      const response = await fetch("/api/admin/review",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind,id,approve,reason})});
      const result = await response.json();
      if(!response.ok){setError(result.error||"Odluka nije spremljena.");return;}
      setNotice(approve?"Odobrenje je spremljeno.":"Odbijanje je spremljeno.");await load();
    } catch {setError("Povezivanje nije uspjelo. Pokušaj ponovno.");}
    finally {setBusy(false);}
  }
  return <main className="shell adminPage">
    <Link href="/">← PosloviHR</Link><h1>Administracija</h1>
    <button className="btn outline" disabled={busy} onClick={()=>void load()}>Osvježi popis</button>
    {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
    {!data&&!error&&<p>Učitavanje…</p>}
    {data&&<>
      <h2>Zahtjevi poslodavaca</h2>
      {!data.requests.length&&<p>Nema zahtjeva na čekanju.</p>}
      {data.requests.map(request=><article className="reviewCard" key={request.id}>
        <h3>{request.company_name}</h3><p>Korisnik: {request.user_id}</p>
        <p>Prije odobravanja provjeri podatke tvrtke i identitet podnositelja. Sustav ih ne potvrđuje automatski.</p>
        <div className="reviewActions"><button className="btn primary" disabled={busy} onClick={()=>void review("employer",request.id,true)}>Odobri poslodavca</button><button className="btn outline" disabled={busy} onClick={()=>void review("employer",request.id,false)}>Odbij zahtjev</button></div>
      </article>)}
      <h2>Oglasi na čekanju</h2>
      {!data.jobs.length&&<p>Nema oglasa na čekanju.</p>}
      {data.jobs.map(job=><article className="reviewCard" key={job.id}>
        <h3>{job.title}</h3><p>{job.company_name} · {job.city||"Lokacija nije navedena"} · {job.hours_per_day??"—"} sati dnevno</p>
        <p>{job.category} · {job.work_mode} · {job.employment_type}</p>
        <p>{compensationLabel(job)}</p><p>{workDatesLabel(job)}</p>
        <p className="jobDescription">{job.description}</p>
        <p>Istek: {job.expires_at||"Nije određen"}</p>
        <label htmlFor={`reason-${job.id}`}>Obrazloženje (obavezno za odbijanje)</label>
        <textarea id={`reason-${job.id}`} maxLength={1000} value={reasons[job.id]||""} onChange={event=>setReasons({...reasons,[job.id]:event.target.value})}/>
        <div className="reviewActions"><button className="btn primary" disabled={busy} onClick={()=>void review("job",job.id,true)}>Objavi oglas</button><button className="btn outline" disabled={busy} onClick={()=>void review("job",job.id,false)}>Odbij oglas</button></div>
      </article>)}
      <p>Prikazuje se do 100 najstarijih zahtjeva i oglasa. Nakon obrade osvježi popis.</p>
    </>}
  </main>;
}

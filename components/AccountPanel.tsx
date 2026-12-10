"use client";
import JobPostForm, { type EditableJob } from "./JobPostForm";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Account = {
  profile:{role:"job_seeker"|"employer"|"admin"};
  request:{company_name:string;status:string}|null;
  jobs:{id:string;title:string;status:string;source_type:string;review_reason:string}[];
};
const labels:Record<string,string> = {pending:"Na čekanju",published:"Objavljeno",rejected:"Odbijeno",expired:"Isteklo",approved:"Odobreno"};

export default function AccountPanel({onPost}:{onPost:()=>void}) {
  const [editing,setEditing] = useState<EditableJob|null>(null);
  const [notice,setNotice] = useState("");
  const [account,setAccount] = useState<Account|null>(null);
  const [open,setOpen] = useState(false);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/account",{cache:"no-store"});
      const data = await response.json();
      if (!response.ok) { setError(data.error || "Račun nije dostupan.");setAccount(null);return; }
      setAccount(data);setError("");
    } catch { setAccount(null);setError("Račun nije dostupan. Pokušaj ponovno."); }
  },[]);
  useEffect(()=>{
    void load();
    const refresh = () => { void load(); };
    window.addEventListener("focus",refresh);
    window.addEventListener("account-updated",refresh);
    return ()=>{window.removeEventListener("focus",refresh);window.removeEventListener("account-updated",refresh)};
  },[load]);
  async function submit(form:FormData) {
    setBusy(true);setError("");
    try {
      const response = await fetch("/api/employer-requests",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({company_name:String(form.get("company_name")||"").trim()})});
      const data = await response.json();
      if (!response.ok) {setError(data.error || "Zahtjev nije spremljen.");return;}
      await load();
    } catch {setError("Povezivanje nije uspjelo. Pokušaj ponovno.");}
    finally {setBusy(false);}
  }
  async function edit(id:string) {
    setError("");setBusy(true);
    try {
      const response=await fetch(`/api/jobs/${id}`,{cache:"no-store"});const result=await response.json();
      if(!response.ok){setError(result.error||"Oglas nije dostupan.");return;}
      setEditing(result);setOpen(false);
    }catch{setError("Oglas nije dostupan. Pokušaj ponovno.");}finally{setBusy(false);}
  }
  return <>
    {account?.profile.role==="employer"&&<button className="btn ghost" onClick={onPost}>Objavi oglas</button>}
    {account?.profile.role==="admin"&&<Link className="btn outline" href="/admin">Administracija</Link>}
    <button className="btn outline" onClick={()=>{setOpen(true);void load()}}>{account?.profile.role==="job_seeker"?(account.request?.status==="pending"?"Zahtjev poslodavca":"Postani poslodavac"):"Moj račun"}</button>
    {open&&<div className="modalBackdrop"><section className="modal wide" aria-label="Moj račun">
      <button className="close" aria-label="Zatvori račun" onClick={()=>setOpen(false)}>×</button>
      <h2>Moj račun</h2>
      {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
      {!account&&!error&&<p>Učitavanje računa…</p>}
      <button className="linkButton" onClick={()=>void load()}>Osvježi status</button>
      {account?.profile.role==="job_seeker"&&<>
        <p>Za objavljivanje oglasa potrebno je odobrenje poslodavačkog računa.</p>
        {account.request&&<p role="status">{account.request.company_name}: {labels[account.request.status]||account.request.status}</p>}
        {account.request?.status!=="pending"&&<form className="accountForm" onSubmit={event=>{event.preventDefault();if(!busy)void submit(new FormData(event.currentTarget))}}>
          <label htmlFor="employer-company">Naziv tvrtke</label>
          <input id="employer-company" name="company_name" required minLength={2} maxLength={200}/>
          <button className="btn primary" disabled={busy}>{busy?"Slanje…":"Pošalji zahtjev za poslodavački račun"}</button>
        </form>}
      </>}
      {account?.profile.role==="employer"&&<>
        <p>Poslodavački račun je odobren.</p><h3>Moji oglasi</h3>
        {!account.jobs.length&&<p>Još nemaš oglasa.</p>}
        {account.jobs.map(job=><div className="accountJob" key={job.id}><strong>{job.title}</strong><span>{labels[job.status]||job.status}</span>{job.status==="published"&&<Link href={`/poslovi/${job.id}`}>Detalji oglasa</Link>}{job.source_type==="platform"&&<button className="btn outline" disabled={busy} onClick={()=>void edit(job.id)}>Uredi oglas</button>}{job.status==="rejected"&&job.review_reason&&<p>{job.review_reason}</p>}</div>)}
        <p>Prikazuje se do 50 najnovijih oglasa.</p>
      </>}
      {account?.profile.role==="admin"&&<Link href="/admin">Otvori pregled zahtjeva i oglasa</Link>}
    </section></div>}
    {editing&&<JobPostForm key={editing.id} initial={editing} onClose={()=>{setEditing(null);setOpen(true)}} onPosted={()=>{setEditing(null);setOpen(true);setNotice("Izmjene su spremljene. Status oglasa nije promijenjen.");void load();window.dispatchEvent(new Event("account-updated"));}}/>}
  </>;
}

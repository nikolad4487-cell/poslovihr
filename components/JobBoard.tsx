"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Search, MapPin, Clock3, BriefcaseBusiness, UserRound, Plus, LogOut } from "lucide-react";

type Job = {
  id: string; title: string; company_name: string; city: string | null;
  hours_per_day: number | null; salary_min: number | null; salary_max: number | null;
  employment_type: string; work_mode: string; category: string; description: string;
  source_type: string; source_url: string | null; created_at: string;
};

const demoJobs: Job[] = [
  { id:"demo-1", title:"Administrativni djelatnik", company_name:"Primjer tvrtke", city:"Zagreb", hours_per_day:4, salary_min:650, salary_max:800, employment_type:"Ugovor o radu", work_mode:"U uredu", category:"Administracija", description:"Demonstracijski oglas. Nije stvarna ponuda za posao.", source_type:"platform", source_url:null, created_at:new Date().toISOString() },
  { id:"demo-2", title:"Korisnička podrška", company_name:"Primjer Digital", city:"Osijek", hours_per_day:6, salary_min:850, salary_max:1000, employment_type:"Ugovor o radu", work_mode:"Rad od kuće", category:"Korisnička podrška", description:"Demonstracijski oglas. Nije stvarna ponuda za posao.", source_type:"partner", source_url:"https://example.com", created_at:new Date().toISOString() },
  { id:"demo-3", title:"Prodajni asistent", company_name:"Primjer trgovine", city:"Split", hours_per_day:4, salary_min:600, salary_max:750, employment_type:"Ugovor o radu", work_mode:"Na lokaciji", category:"Trgovina", description:"Demonstracijski oglas. Nije stvarna ponuda za posao.", source_type:"platform", source_url:null, created_at:new Date().toISOString() }
];

export default function JobBoard() {
  const [jobs, setJobs] = useState<Job[]>(demoJobs);
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("Sve lokacije");
  const [hours, setHours] = useState("Sve");
  const [category, setCategory] = useState("Sve kategorije");
  const [user, setUser] = useState<{id:string; email?:string} | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [showPost, setShowPost] = useState(false);
  const [authMode, setAuthMode] = useState<"login"|"signup">("signup");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);

  const supabase = useMemo(() => {
    try { return createClient(); } catch { return null; }
  }, []);

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    let active = true;
    supabase.auth.getUser().then(({data}) => { if (active) setUser(data.user ? {id:data.user.id,email:data.user.email ?? undefined} : null); });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ? {id:session.user.id,email:session.user.email ?? undefined} : null));
    supabase.from("jobs").select("*").eq("status","published").order("created_at",{ascending:false}).then(({data,error}) => {
      if (!active) return;
      if (!error && data) setJobs(data as Job[]);
      setLoading(false);
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [supabase]);

  const filtered = jobs.filter(j =>
    [j.title,j.company_name,j.city ?? "",j.category].join(" ").toLowerCase().includes(query.toLowerCase()) &&
    (city === "Sve lokacije" || j.city === city) &&
    (hours === "Sve" || String(j.hours_per_day) === hours) &&
    (category === "Sve kategorije" || j.category === category)
  );

  async function submitAuth(form: FormData) {
    if (!supabase) return setNotice("Prvo poveži Supabase prema uputama u README datoteci.");
    const email = String(form.get("email") || "");
    const password = String(form.get("password") || "");
    const result = authMode === "signup"
      ? await supabase.auth.signUp({email,password})
      : await supabase.auth.signInWithPassword({email,password});
    if (result.error) setNotice(result.error.message);
    else setNotice(authMode === "signup" ? "Registracija je zaprimljena. Provjeri e-poštu ako je potvrda uključena." : "Uspješna prijava.");
  }

  async function submitJob(form: FormData) {
    if (!supabase || !user) return setNotice("Za objavu oglasa potrebno je povezati bazu i prijaviti se.");
    const payload = {
      employer_id:user.id,
      title:String(form.get("title") || ""),
      company_name:String(form.get("company") || ""),
      city:String(form.get("city") || ""),
      hours_per_day:Number(form.get("hours") || 0) || null,
      salary_min:Number(form.get("salary_min") || 0) || null,
      salary_max:Number(form.get("salary_max") || 0) || null,
      employment_type:String(form.get("employment_type") || "Ugovor o radu"),
      work_mode:String(form.get("work_mode") || "Na lokaciji"),
      category:String(form.get("category") || "Ostalo"),
      description:String(form.get("description") || ""),
      source_type:"platform",
      status:"pending"
    };
    const {error} = await supabase.from("jobs").insert(payload);
    setNotice(error ? error.message : "Oglas je poslan na provjeru administratoru.");
    if (!error) setShowPost(false);
  }

  async function logout() {
    if (supabase) await supabase.auth.signOut();
    setNotice("Odjavljeni ste.");
  }

  return <main className="shell">
    <header className="nav">
      <a className="brand" href="#"><span className="brandIcon"><BriefcaseBusiness size={22}/></span>Poslovi<span>HR</span></a>
      <div className="navActions">
        {user ? <><span className="userEmail">{user.email}</span><button className="btn ghost" onClick={()=>setShowPost(true)}><Plus size={16}/> Objavi oglas</button><button className="iconBtn" onClick={logout} aria-label="Odjava"><LogOut size={18}/></button></> :
          <button className="btn outline" onClick={()=>setShowAuth(true)}><UserRound size={16}/> Prijava / Registracija</button>}
      </div>
    </header>

    <section className="hero">
      <div className="heroText"><div className="eyebrow">HRVATSKA · SVI POSLOVI NA JEDNOM MJESTU</div>
        <h1>Pronađi posao koji <em>odgovara tvom životu.</em></h1>
        <p>Pretražuj prema radnom vremenu, lokaciji, plaći i uvjetima koji su tebi važni.</p>
      </div>
      <div className="searchPanel">
        <label><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Naziv posla, tvrtka ili ključna riječ"/></label>
        <label><MapPin size={18}/><select value={city} onChange={e=>setCity(e.target.value)}><option>Sve lokacije</option>{["Zagreb","Split","Rijeka","Osijek","Zadar","Gospić"].map(x=><option key={x}>{x}</option>)}</select></label>
      </div>
    </section>

    <section className="section">
      <div className="sectionHead"><div><span className="eyebrow">PREMA TVOJIM UVJETIMA</span><h2>Pronađi posao po radnom vremenu</h2></div></div>
      <div className="quickGrid">
        {[["4","4 sata dnevno","Idealno za skraćeno radno vrijeme"],["6","6 sati dnevno","Više vremena za sebe"],["8","Puno radno vrijeme","Standardni radni dan"],["flex","Fleksibilno","Prilagodljiv raspored"]].map(([value,title,sub])=><button key={value} className={`quickCard ${hours===value?"selected":""}`} onClick={()=>setHours(value==="flex"?"Sve":value)}><Clock3/><b>{title}</b><small>{sub}</small></button>)}
      </div>
    </section>

    <section className="section resultsSection">
      <div className="sectionHead"><div><span className="eyebrow">ISTRAŽI PRILIKE</span><h2>Oglasi za posao</h2><p>{loading?"Učitavanje oglasa…":`${filtered.length} oglasa odgovara tvojim filterima`}</p></div></div>
      <div className="filters">
        <label>Radno vrijeme<select value={hours} onChange={e=>setHours(e.target.value)}><option value="Sve">Sve</option><option value="4">4 sata dnevno</option><option value="6">6 sati dnevno</option><option value="8">8 sati dnevno</option></select></label>
        <label>Područje rada<select value={category} onChange={e=>setCategory(e.target.value)}><option>Sve kategorije</option>{["Administracija","Trgovina","Korisnička podrška","Logistika","Ugostiteljstvo","Turizam","Ostalo"].map(x=><option key={x}>{x}</option>)}</select></label>
        <button className="btn textBtn" onClick={()=>{setQuery("");setCity("Sve lokacije");setHours("Sve");setCategory("Sve kategorije")}}>Poništi filtere</button>
      </div>
      <div className="jobGrid">{filtered.map(job=><article className="jobCard" key={job.id}>
        <div className="jobTop"><div className="companyMark">{job.company_name.slice(0,1).toUpperCase()}</div><span className="tag">{job.hours_per_day ? `${job.hours_per_day} h dnevno` : "Radno vrijeme po dogovoru"}</span></div>
        <h3>{job.title}</h3><p className="company">{job.company_name}</p>
        <div className="jobMeta"><span><MapPin size={14}/>{job.city || "Hrvatska"}</span><span>{job.work_mode}</span></div>
        <div className="salary">{job.salary_min || job.salary_max ? `${job.salary_min ?? "—"} – ${job.salary_max ?? "—"} €` : "Plaća po dogovoru"}</div>
        <div className="cardBottom"><span className="source">{job.source_type==="platform"?"PosloviHR":"Vanjski izvor"}</span>{job.source_url?<a href={job.source_url} target="_blank" rel="noreferrer">Prijavi se ↗</a>:<button onClick={()=>setNotice("Prijava unutar PosloviHR-a bit će omogućena u sljedećoj fazi.")}>Detalji oglasa</button>}</div>
      </article>)}</div>
      {filtered.length===0&&<div className="empty">Nema oglasa za odabrane kriterije. Pokušaj promijeniti filtere.</div>}
    </section>

    <footer>© {new Date().getFullYear()} PosloviHR · Pronađi posao koji odgovara tvom životu.</footer>

    {notice&&<div className="notice" role="status">{notice}<button onClick={()=>setNotice("")}>×</button></div>}
    {showAuth&&<div className="modalBackdrop"><form className="modal" action={submitAuth}><button type="button" className="close" onClick={()=>setShowAuth(false)}>×</button><h2>{authMode==="signup"?"Otvori račun":"Dobro došao natrag"}</h2><p>Prijavi se ili izradi korisnički račun na PosloviHR-u.</p><input name="email" type="email" required placeholder="E-mail adresa"/><input name="password" type="password" minLength={8} required placeholder="Lozinka (najmanje 8 znakova)"/><button className="btn primary">{authMode==="signup"?"Registriraj se":"Prijavi se"}</button><button type="button" className="linkButton" onClick={()=>setAuthMode(authMode==="signup"?"login":"signup")}>{authMode==="signup"?"Već imaš račun? Prijava":"Nemaš račun? Registracija"}</button></form></div>}
    {showPost&&<div className="modalBackdrop"><form className="modal wide" action={submitJob}><button type="button" className="close" onClick={()=>setShowPost(false)}>×</button><h2>Objavi oglas za posao</h2><p>Oglas će biti poslan administratoru na provjeru prije objave.</p><div className="formGrid"><input name="title" required placeholder="Naziv radnog mjesta"/><input name="company" required placeholder="Naziv tvrtke"/><input name="city" placeholder="Grad"/><input name="hours" type="number" min="1" max="12" placeholder="Sati dnevno"/><input name="salary_min" type="number" min="0" placeholder="Minimalna plaća (€)"/><input name="salary_max" type="number" min="0" placeholder="Maksimalna plaća (€)"/><select name="category"><option>Administracija</option><option>Trgovina</option><option>Ugostiteljstvo</option><option>IT</option><option>Ostalo</option></select><select name="work_mode"><option>Na lokaciji</option><option>Hibridno</option><option>Rad od kuće</option></select></div><textarea name="description" required placeholder="Opis posla, uvjeti i način prijave"/><button className="btn primary">Pošalji oglas na provjeru</button></form></div>}
  </main>;
}

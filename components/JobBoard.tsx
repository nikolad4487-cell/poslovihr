"use client";

import { useEffect, useMemo, useState } from "react";
import AccountPanel from "@/components/AccountPanel";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { Search, MapPin, Clock3, BriefcaseBusiness, UserRound, LogOut } from "lucide-react";

type Job = {
  id: string; title: string; company_name: string; city: string | null;
  hours_per_day: number | null; salary_min: number | null; salary_max: number | null;
  employment_type: string; work_mode: string; category: string; description: string;
  source_type: string; source_url: string | null; created_at: string;
};

function accountFromUser(user: User) {
  const name = user.user_metadata?.full_name;
  return { id: user.id, fullName: typeof name === "string" ? name.trim() : "" };
}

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
  const [user, setUser] = useState<{id:string; fullName:string} | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profilePending, setProfilePending] = useState(false);
  const [showPost, setShowPost] = useState(false);
  const [authMode, setAuthMode] = useState<"login"|"signup">("signup");
  const [registrationType, setRegistrationType] = useState<"job_seeker"|"employer">("job_seeker");
  const [authPending, setAuthPending] = useState(false);
  const [authMessage, setAuthMessage] = useState<{text:string; error:boolean} | null>(null);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);

  const supabase = useMemo(() => {
    try { return createClient(); } catch { return null; }
  }, []);

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    let active = true;
    let authVersion = 0;
    supabase.auth.getUser().then(({data}) => {
      if (active && authVersion === 0) setUser(data.user ? accountFromUser(data.user) : null);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      authVersion++;
      setUser(current => {
        if (!session?.user) return null;
        const account = accountFromUser(session.user);
        return current?.id === account.id ? {...account, fullName:current.fullName || account.fullName} : account;
      });
      if (event === "SIGNED_IN" && session) setShowAuth(false);
    });
    supabase.from("jobs").select("*").eq("status","published").order("created_at",{ascending:false}).then(({data,error}) => {
      if (!active) return;
      if (!error && data) setJobs(data as Job[]);
      setLoading(false);
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [supabase]);

  const userId = user?.id;
  useEffect(() => {
    if (!supabase || !userId) return;
    let active = true;
    // Outside the auth callback to avoid blocking Supabase's auth lock.
    supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle().then(({data}) => {
      const name = data?.full_name;
      if (active && typeof name === "string" && name.trim()) {
        setUser(current => current?.id === userId ? {...current, fullName:name.trim()} : current);
      }
    });
    return () => { active = false; };
  }, [supabase, userId]);

  const filtered = jobs.filter(j =>
    [j.title,j.company_name,j.city ?? "",j.category].join(" ").toLowerCase().includes(query.toLowerCase()) &&
    (city === "Sve lokacije" || j.city === city) &&
    (hours === "Sve" || String(j.hours_per_day) === hours) &&
    (category === "Sve kategorije" || j.category === category)
  );

  async function submitAuth(form: FormData) {
    setAuthMessage(null);
    if (!supabase) {
      setAuthMessage({text:"Prvo poveži Supabase prema uputama u README datoteci.", error:true});
      return;
    }
    const email = String(form.get("email") || "").trim();
    const password = String(form.get("password") || "");
    const firstName = String(form.get("first_name") || "").trim();
    const lastName = String(form.get("last_name") || "").trim();
    const companyName = String(form.get("company_name") || "").trim();
    if (authMode === "signup") {
      if (!firstName || !lastName) {
        setAuthMessage({text:"Unesi ime i prezime.", error:true});
        return;
      }
      if (registrationType === "employer" && (companyName.length < 2 || companyName.length > 200)) {
        setAuthMessage({text:"Unesi naziv tvrtke od 2 do 200 znakova.", error:true});
        return;
      }
      if (password !== String(form.get("password_confirm") || "")) {
        setAuthMessage({text:"Lozinke se ne podudaraju.", error:true});
        return;
      }
    }
    setAuthPending(true);
    try {
      const result = authMode === "signup"
        ? await supabase.auth.signUp({email,password,options:{data:{
          first_name:firstName, last_name:lastName, full_name:`${firstName} ${lastName}`,
          account_type:registrationType, ...(registrationType === "employer" ? {company_name:companyName} : {})
        }}})
        : await supabase.auth.signInWithPassword({email,password});
      if (result.error) {
        setAuthMessage({text:result.error.message, error:true});
      } else if (result.data.session) {
        setUser(accountFromUser(result.data.session.user));
        setShowAuth(false);
        setNotice(authMode === "signup" && registrationType === "employer" ? "Račun je izrađen. Zahtjev poslodavca čeka odobrenje administratora." : "Uspješna prijava.");
      } else {
        setAuthMessage({text:registrationType === "employer" ? "Registracija je zaprimljena. Potvrdi e-mail i prijavi se. Zahtjev poslodavca čeka odobrenje administratora." : "Registracija je zaprimljena. Provjeri e-poštu za potvrdu računa, zatim se prijavi.", error:false});
      }
    } catch {
      setAuthMessage({text:"Povezivanje nije uspjelo. Pokušaj ponovno.", error:true});
    } finally {
      setAuthPending(false);
    }
  }

  async function saveName(form: FormData) {
    if (!supabase || !user) return;
    const firstName = String(form.get("first_name") || "").trim();
    const lastName = String(form.get("last_name") || "").trim();
    if (!firstName || !lastName) { setProfileError("Unesi ime i prezime."); return; }
    const accountId = user.id;
    setProfilePending(true);
    setProfileError("");
    try {
      const fullName = `${firstName} ${lastName}`;
      const {data,error} = await supabase.from("profiles").update({full_name:fullName}).eq("id",accountId).select("full_name").maybeSingle();
      if (error || !data) { setProfileError("Ime nije spremljeno. Pokušaj ponovno."); return; }
      setUser(current => current?.id === accountId ? {...current, fullName:data.full_name} : current);
      setShowProfile(false);
      setNotice("Ime i prezime su spremljeni.");
    } catch { setProfileError("Povezivanje nije uspjelo. Pokušaj ponovno."); }
    finally { setProfilePending(false); }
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
    if (!error) {setShowPost(false);window.dispatchEvent(new Event("account-updated"));}
  }

  async function logout() {
    if (supabase) await supabase.auth.signOut();
    setNotice("Odjavljeni ste.");
  }

  return <main className="shell">
    <header className="nav">
      <a className="brand" href="#"><span className="brandIcon"><BriefcaseBusiness size={22}/></span>Poslovi<span>HR</span></a>
      <div className="navActions">
        {user ? <><span className="userEmail">{user.fullName || <button className="linkButton" onClick={()=>{setProfileError("");setShowProfile(true)}}>Dodaj ime i prezime</button>}</span><AccountPanel key={user.id} onPost={()=>setShowPost(true)}/><button className="iconBtn" onClick={logout} aria-label="Odjava"><LogOut size={18}/></button></> :
          <>
            <button className="btn outline" onClick={()=>{setAuthMessage(null);setAuthMode("login");setShowAuth(true)}}><UserRound size={16}/> Prijava</button>
            <button className="btn outline" onClick={()=>{setAuthMessage(null);setRegistrationType("job_seeker");setAuthMode("signup");setShowAuth(true)}}>Tražim posao</button>
            <button className="btn primary" onClick={()=>{setAuthMessage(null);setRegistrationType("employer");setAuthMode("signup");setShowAuth(true)}}>Za poslodavce</button>
          </>}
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
    {showAuth&&<div className="modalBackdrop">
      <form className="modal" onSubmit={event=>{event.preventDefault(); if (!authPending) void submitAuth(new FormData(event.currentTarget));}}>
        <button type="button" className="close" aria-label="Zatvori prijavu" onClick={()=>setShowAuth(false)}>×</button>
        <h2>{authMode==="login"?"Dobro došao natrag":registrationType==="employer"?"Registracija poslodavca":"Registracija tražitelja posla"}</h2>
        <p>{authMode==="login"?"Prijava za sve korisničke račune.":registrationType==="employer"?"Izradi račun kontakt osobe i pošalji tvrtku na provjeru. Objavljivanje oglasa dostupno je nakon odobrenja administratora.":"Izradi račun i pronađi posao prema svojim uvjetima."}</p>
        {authMode==="signup"&&<div className="registrationChoice" aria-label="Vrsta registracije">
          <button type="button" className="btn outline" aria-pressed={registrationType==="job_seeker"} disabled={authPending} onClick={()=>{setRegistrationType("job_seeker");setAuthMessage(null)}}>Tražitelj posla</button>
          <button type="button" className="btn outline" aria-pressed={registrationType==="employer"} disabled={authPending} onClick={()=>{setRegistrationType("employer");setAuthMessage(null)}}>Poslodavac</button>
        </div>}
        {authMode==="signup"&&<>
          <label htmlFor="auth-first-name">Ime</label>
          <input id="auth-first-name" name="first_name" autoComplete="given-name" required maxLength={100}/>
          <label htmlFor="auth-last-name">Prezime</label>
          <input id="auth-last-name" name="last_name" autoComplete="family-name" required maxLength={100}/>
        </>}
        {authMode==="signup"&&registrationType==="employer"&&<>
          <label htmlFor="auth-company">Naziv tvrtke</label>
          <input id="auth-company" name="company_name" autoComplete="organization" required minLength={2} maxLength={200}/>
        </>}
        <label htmlFor="auth-email">E-mail</label>
        <input id="auth-email" name="email" type="email" autoComplete="email" required placeholder="E-mail adresa"/>
        <label htmlFor="auth-password">Lozinka</label>
        <input id="auth-password" name="password" type="password" autoComplete={authMode==="signup"?"new-password":"current-password"} minLength={authMode==="signup"?8:undefined} required placeholder="Lozinka"/>
        {authMode==="signup"&&<>
          <label htmlFor="auth-confirm">Potvrda lozinke</label>
          <input id="auth-confirm" name="password_confirm" type="password" autoComplete="new-password" minLength={8} required/>
        </>}
        {authMessage&&<p role={authMessage.error?"alert":"status"}>{authMessage.text}</p>}
        <button className="btn primary" disabled={authPending}>{authPending?"Pričekaj…":authMode==="signup"?"Registriraj se":"Prijavi se"}</button>
        <button type="button" className="linkButton" disabled={authPending} onClick={()=>{setAuthMessage(null);setAuthMode(authMode==="signup"?"login":"signup")}}>{authMode==="signup"?"Već imaš račun? Prijava":"Nemaš račun? Registracija"}</button>
      </form>
    </div>}
    {showProfile&&user&&<div className="modalBackdrop">
      <form className="modal" onSubmit={event=>{event.preventDefault(); if (!profilePending) void saveName(new FormData(event.currentTarget));}}>
        <button type="button" className="close" aria-label="Zatvori profil" onClick={()=>setShowProfile(false)}>×</button>
        <h2>Dodaj ime i prezime</h2>
        <label htmlFor="profile-first-name">Ime</label>
        <input id="profile-first-name" name="first_name" autoComplete="given-name" required maxLength={100}/>
        <label htmlFor="profile-last-name">Prezime</label>
        <input id="profile-last-name" name="last_name" autoComplete="family-name" required maxLength={100}/>
        {profileError&&<p role="alert">{profileError}</p>}
        <button className="btn primary" disabled={profilePending}>{profilePending?"Spremanje…":"Spremi ime i prezime"}</button>
      </form>
    </div>}
    {showPost&&<div className="modalBackdrop"><form className="modal wide" action={submitJob}><button type="button" className="close" onClick={()=>setShowPost(false)}>×</button><h2>Objavi oglas za posao</h2><p>Oglas će biti poslan administratoru na provjeru prije objave.</p><div className="formGrid"><input name="title" required placeholder="Naziv radnog mjesta"/><input name="company" required placeholder="Naziv tvrtke"/><input name="city" placeholder="Grad"/><input name="hours" type="number" min="1" max="12" placeholder="Sati dnevno"/><input name="salary_min" type="number" min="0" placeholder="Minimalna plaća (€)"/><input name="salary_max" type="number" min="0" placeholder="Maksimalna plaća (€)"/><select name="category"><option>Administracija</option><option>Trgovina</option><option>Ugostiteljstvo</option><option>IT</option><option>Ostalo</option></select><select name="work_mode"><option>Na lokaciji</option><option>Hibridno</option><option>Rad od kuće</option></select></div><textarea name="description" required placeholder="Opis posla, uvjeti i način prijave"/><button className="btn primary">Pošalji oglas na provjeru</button></form></div>}
  </main>;
}

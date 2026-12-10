"use client";
import type { Job } from "@/lib/jobs";
export type EditableJob=Job & {updated_at:string};
import { useState } from "react";
import { employmentTypes, isHourly, parseJobTerms } from "@/lib/job-terms";
export default function JobPostForm({onClose,onPosted,initial}:{onClose:()=>void;onPosted:()=>void;initial?:EditableJob}) {
  const [type,setType]=useState<string>(initial?.employment_type||employmentTypes[0]);
  const [start,setStart]=useState(initial?.work_start_date||"");
  const [error,setError]=useState("");
  const [pending,setPending]=useState(false);
  async function submit(form:FormData) {
    const body=Object.fromEntries(form.entries());
    const terms=parseJobTerms(body);if(terms.error){setError(terms.error);return;}
    setError("");setPending(true);
    try{
      const response=await fetch(initial?`/api/jobs/${initial.id}`:"/api/jobs",{method:initial?"PATCH":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...body,...(initial?{expected_updated_at:initial.updated_at}:{})})});
      const result=await response.json();if(!response.ok){setError(result.error||"Oglas nije spremljen.");return;}
      onPosted();
    }catch{setError("Povezivanje nije uspjelo. Pokušaj ponovno.")}finally{setPending(false)}
  }
  return <div className="modalBackdrop"><form className="modal wide" onSubmit={event=>{event.preventDefault();if(!pending)void submit(new FormData(event.currentTarget))}}>
    <button type="button" className="close" aria-label="Zatvori objavu oglasa" onClick={onClose}>×</button>
    <h2>{initial?"Uredi oglas":"Objavi oglas za posao"}</h2><p>{initial?"Izmjene se spremaju odmah i ne mijenjaju status oglasa. Objavljeni oglas ostaje objavljen.":"Oglas će biti poslan administratoru na provjeru prije objave."}</p>
    <div className="formGrid">
      <label>Naziv radnog mjesta<input name="title" defaultValue={initial?.title??""} required maxLength={200}/></label>
      <label>Naziv tvrtke<input name="company_name" defaultValue={initial?.company_name??""} required maxLength={200}/></label>
      <label>Grad<input name="city" defaultValue={initial?.city??""} maxLength={200}/></label>
      <label>Sati dnevno<input name="hours_per_day" defaultValue={initial?.hours_per_day??""} type="number" min="0.1" max="24" step="0.1"/></label>
      <label>Vrsta angažmana<select name="employment_type" value={type} onChange={event=>{setType(event.target.value);setError("")}}>{employmentTypes.map(t=><option key={t}>{t}</option>)}</select></label>
      {isHourly(type)?<label>Satnica (€/sat)<input key="hourly" name="hourly_rate" defaultValue={initial?.hourly_rate??""} type="number" min="0" max="99999999.99" step="0.01" required/></label>:<>
        <label>Minimalna mjesečna plaća (€)<input key="min" name="salary_min" defaultValue={initial?.salary_min??""} type="number" min="0" max="99999999.99" step="0.01"/></label>
        <label>Maksimalna mjesečna plaća (€)<input name="salary_max" defaultValue={initial?.salary_max??""} type="number" min="0" max="99999999.99" step="0.01"/></label>
      </>}
      <label>Datum početka rada<input name="work_start_date" type="date" min="1900-01-01" max="9999-12-31" required value={start} onChange={event=>setStart(event.target.value)}/></label>
      <label>Datum završetka rada (opcionalno)<input name="work_end_date" defaultValue={initial?.work_end_date??""} type="date" min={start||"1900-01-01"} max="9999-12-31"/></label>
      <label>Područje rada<select name="category" defaultValue={initial?.category||"Administracija"}>{initial?.category&&!["Administracija","Trgovina","Ugostiteljstvo","IT","Ostalo"].includes(initial.category)&&<option>{initial.category}</option>}<option>Administracija</option><option>Trgovina</option><option>Ugostiteljstvo</option><option>IT</option><option>Ostalo</option></select></label>
      <label>Način rada<select name="work_mode" defaultValue={initial?.work_mode||"Na lokaciji"}>{initial?.work_mode&&!["Na lokaciji","Hibridno","Rad od kuće"].includes(initial.work_mode)&&<option>{initial.work_mode}</option>}<option>Na lokaciji</option><option>Hibridno</option><option>Rad od kuće</option></select></label>
    </div>
    <label>Opis posla<textarea name="description" defaultValue={initial?.description||""} required maxLength={20000}/></label>
    {error&&<p role="alert">{error}</p>}
    <button className="btn primary" disabled={pending}>{pending?"Spremanje…":initial?"Spremi izmjene":"Pošalji oglas na provjeru"}</button>
  </form></div>;
}

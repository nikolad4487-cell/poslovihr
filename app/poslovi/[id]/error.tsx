"use client";
import Link from "next/link";
export default function JobError({reset}:{reset:()=>void}){return <main className="shell jobDetails"><h1>Detalji trenutačno nisu dostupni</h1><p role="alert">Oglas nije moguće učitati. Pokušaj ponovno.</p><button className="btn primary" onClick={reset}>Pokušaj ponovno</button><Link className="backLink" href="/">Povratak na oglase</Link></main>;}

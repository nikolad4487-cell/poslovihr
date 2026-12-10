import Link from "next/link";
export default function MissingJob(){return <main className="shell jobDetails"><h1>Oglas nije dostupan</h1><p>Oglas ne postoji, nije objavljen ili je istekao.</p><Link className="btn primary" href="/">Povratak na oglase</Link></main>;}

# PosloviHR – početni MVP

Ovo je početni kodni temelj za PosloviHR: Next.js web aplikacija, Supabase autentifikacija i SQL model baze podataka.

## Stanje dostavljenog projekta

Početni pregled vidi u [ANALIZA.md](./ANALIZA.md), a aktualnu bazu i pravila pristupa u [supabase/README.md](./supabase/README.md). Migracija i service-only RPC-jevi sada postoje i lokalno su testirani; nisu primijenjeni na udaljeni Supabase. Administratorske server rute i sučelje su dodani; za aktivaciju slijedi aktualne upute u `supabase/README.md`. Produkcijsku bazu ne povezivati prije provjere na odvojenom razvojnom projektu.

Za provjereno lokalno pokretanje bez pristupa Supabaseu (Bash, Node.js 22+):

```bash
npm ci
NEXT_PUBLIC_SUPABASE_URL= NEXT_PUBLIC_SUPABASE_ANON_KEY= npm run dev
```

Za produkcijsku provjeru demo načina:

```bash
npm run lint
NEXT_PUBLIC_SUPABASE_URL= NEXT_PUBLIC_SUPABASE_ANON_KEY= npm run build
NEXT_PUBLIC_SUPABASE_URL= NEXT_PUBLIC_SUPABASE_ANON_KEY= npm run start
```

Prazne procesne varijable privremeno nadjačavaju `.env.local`; sama datoteka ostaje sačuvana. Demo način ne provjerava autentifikaciju ni rad stvarne baze.

## Što je uključeno
- responzivna početna stranica na hrvatskom jeziku
- pretraživanje demonstracijskih i objavljenih oglasa te zasebne stranice detalja
- uređivanje vlastitih platformnih oglasa uz zadržavanje statusa, bez ponovnog odobravanja
- filteri po lokaciji, kategoriji i satima rada
- objava s vrstom angažmana, studentskom/učeničkom satnicom ili mjesečnom plaćom te datumima rada
- odvojena registracija tražitelja posla i poslodavaca, s imenom, prezimenom, e-mailom, lozinkom i potvrdom lozinke
- poslodavačka registracija dodatno traži naziv tvrtke; svi računi koriste zajedničku prijavu e-mailom/lozinkom
- prikaz imena i prezimena nakon prijave i zatvaranje obrasca nakon stvaranja sesije
- dopuna imena i prezimena za postojeće račune preko gumba „Dodaj ime i prezime”
- obrazac za poslodavce; novi oglasi ulaze u status `pending`
- Supabase SQL shema s profilima, oglasima, favoritima, prijavama i pretplatama
- osnovna Row Level Security pravila

## Važno
Ovo još nije javno postavljena aplikacija niti su spojeni stvarni portali. Prikazani demo oglasi su izmišljeni. Za stvarni rad potrebno je otvoriti Supabase projekt, primijeniti SQL shemu, dodati ključeve i postaviti hosting. Integracije s vanjskim portalima zahtijevaju službeni feed/API ili ugovoreno dopuštenje.

## 1. Preduvjeti
- Node.js 22 ili noviji (za zaključanu verziju Supabase klijenta)
- npm
- Supabase račun

## 2. Lokalno pokretanje
1. Raspakiraj ZIP.
2. U terminalu, u mapi projekta, pokreni `npm install`.
3. Kopiraj `.env.example` u `.env.local` ako `.env.local` još ne postoji.
4. U `.env.local` unesi Project URL i publishable/anon key iz Supabase projekta.
5. U Supabase Dashboardu otvori SQL Editor. Ako osnovne tablice još ne postoje, jednom izvrši `supabase/schema.sql`, zatim izvrši novu migraciju `supabase/migrations/20261209120000_auth_profiles_employer_requests.sql`.
6. U Authentication → URL Configuration postavi `http://localhost:3000` kao Site URL i dopusti `http://localhost:3000/auth/callback` za lokalne redirecte.
7. Pokreni `npm run dev`.
8. Otvori `http://localhost:3000`.

Bez Supabase konfiguracije stranica se može otvoriti u demo načinu, ali registracija i objavljivanje neće raditi.

## 3. Supabase postavke
Klijentske varijable su `NEXT_PUBLIC_SUPABASE_URL` i `NEXT_PUBLIC_SUPABASE_ANON_KEY`. `.env.local` je ignoriran u Gitu; `.env.example` sadrži samo primjere. Nikada ne stavljaj service-role key u `NEXT_PUBLIC_*` varijable ili frontend. U produkciji podesi SMTP i domenu za potvrdu e-pošte.

## 4. Uloge i objavljivanje
Novi računi uvijek dobivaju ulogu `job_seeker`. Poslodavačka registracija automatski stvara zahtjev na čekanju nakon primjene migracije `20261210190000_registration_intent.sql`. Postojeći tražitelj posla može ga poslati i preko gumba „Postani poslodavac”. Migracija dodaje privatne zahtjeve, javne podatke tvrtke u odvojenu tablicu, `bootstrap_first_admin` (jednokratno) i `review_employer_account_request` RPC-jeve; oba mogu pozvati samo `service_role`. Zahtjev poslodavca dodatno provjerava administratorski profil recenzenta. Administratorsko sučelje `/admin` i serverske rute koriste te RPC-jeve nakon provjere sesije i uloge. Aktivacija zahtijeva postavke opisane u `supabase/README.md`. Oglas koji poslodavac pošalje ima status `pending` i mora ga administrator odobriti prije objave.

## 5. Što još treba dovršiti prije produkcije
- aktivacija i provjera administracije na hostingu: nova migracija, serverski ključ i prvi administrator
- provjera poslodavaca i verifikacija e-maila/tvrtke
- interna prijava s uploadom životopisa u privatni Storage bucket
- spremanje favorita povezano s bazom (UI trenutno samo demonstrira osnovni prikaz)
- sigurno upravljanje ulogama i administracijom na serveru
- pretplate i naplata (npr. Stripe ili drugi pružatelj, tek nakon odabira i pravne provjere)
- integracije s vanjskim portalima uz dopuštenje, mapiranje kategorija, deduplikacija i provjera isteka oglasa
- GDPR dokumentacija, uvjeti korištenja, politika privatnosti, kolačići i rokovi čuvanja podataka
- testovi, sigurnosna provjera i produkcijsko postavljanje

## 6. Poslovni model
Predloženi freemium/premium model:
- osnovni oglas: besplatan
- istaknuti oglas: plaćena promocija
- kasnije paketi za poslodavce s više aktivnih oglasa i analitikom

Naplate ne uključivati dok ne budu definirani uvjeti, cijene, porezni tretman i pružatelj plaćanja.

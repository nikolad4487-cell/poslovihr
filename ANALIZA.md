# PosloviHR — analiza i provjere, 10. prosinca 2026.

## Naknadna faza: poslodavci i moderacija

Dodani su zahtjevi poslodavaca, prikaz vlastitih oglasa, `/admin`, sigurne serverske rute i migracija moderacije oglasa. Lokalni testovi i konfiguracija opisani su u `supabase/README.md`. Povijesni nalazi u nastavku nisu popis aktualno implementiranih mogućnosti. Produkcijska aktivacija još traži novu migraciju, serverski ključ i prvog administratora.

## Naknadna faza: baza i RLS

Dodana je ranije nedostajuća migracija, kontrola zahtjeva i uloga te izolirani PostgreSQL testovi. Aktualni opis nalazi se u `supabase/README.md`. Donji nalazi predstavljaju početno stanje prije te faze; navodi o nedostajućoj migraciji i njezinim pravilima više nisu aktualni. Udaljena baza i autentifikacija i dalje nisu provjereni.

## Opseg i podrijetlo

Prazan checkout dopunjen je ranije priloženim konfiguracijskim datotekama i nedostajućim datotekama iz ZIP-a. Konfiguracijske datoteke iz ZIP-a razlikuju se od ranijih priloga; raniji prilozi su sačuvani. Git repozitorij nema početni commit. Produkcijska baza nije kontaktirana niti je SQL izvršen.

## Struktura

- `app/`: App Router, osnovni layout, početna stranica i CSS.
- `components/JobBoard.tsx`: prikaz, filteri, autentifikacija i unos oglasa u jednoj klijentskoj komponenti.
- `lib/supabase/client.ts`: browser klijent preko javnih varijabli.
- `middleware.ts`: osvježavanje autentifikacije preko cookies; ne provjerava uloge.
- `supabase/schema.sql`: početni model i RLS.
- Nema admin ruta, auth callback rute, testne konfiguracije ni migracije navedene u README-u.

## Stanje funkcionalnosti

| Područje | Nalaz iz koda |
| --- | --- |
| Oglasi | Tri demo oglasa; konfigurirani klijent učitava objavljene oglase. Učitavanje stvarnih podataka nije provjereno. |
| Filteri | Tekst, grad, kategorija i 4/6/8 sati postoje. Fleksibilno samo poništava filter sati. IT se može objaviti, ali nije u izborniku kategorija za filtriranje. |
| Studentski poslovi i rad od kuće | Nema zasebnih filtera. Rad od kuće može se odabrati u unosu oglasa. Nema studentskog odabira ni odabira vrste zaposlenja u obrascu. |
| Korisnici | Postoje pozivi signUp, signInWithPassword i signOut. Nisu provjereni stvarna registracija, e-mail potvrde ni reset lozinke. |
| Poslodavci | Nema zahtjeva za poslodavački račun ni obrade odobrenja. Trigger stvara samo job_seeker profil. |
| Objavljivanje | Obrazac šalje pending oglas. Sučelje ga nudi svakom prijavljenom korisniku, ali SQL insert dopušta samo employer ulozi. |
| Administracija | Nema sučelja, autoriziranih server ruta ni RPC-ja za odobravanje poslodavaca ili oglasa. |
| Prijave | Vanjski link postoji; interna prijava prikazuje obavijest o budućoj fazi. Nema predaje životopisa. |
| Favoriti | SQL tablica postoji; nema funkcionalnog sučelja ni spremanja. Uklonjen je samo neiskorišteni lokalni state. |
| Premium i naplata | Postoji tablica pretplata; nema plaćanja, webhookova ni promocije oglasa. |
| Agregiranje | Nema uvoza oglasa ni integracija portala. |

## SQL i sigurnost — statički pregled, bez izvršavanja

Postoje profiles, jobs, saved_jobs, applications i employer_subscriptions; RLS je uključen na svih pet tablica. Korisnik se ne može sam promovirati izmjenom profila: trigger dopušta promjenu uloge samo service_role kontekstu. Objavljene oglase svi čitaju, vlasnik čita i svoje neobjavljene oglase. Za unos je potrebna employer uloga i pending status.

Prije rada sa stvarnim podacima potrebno je riješiti:

1. Nedostaje migracija `supabase/migrations/20261209120000_auth_profiles_employer_requests.sql` i funkcije koje README opisuje. Ne slijediti taj dio README-a dok migracija nije dostupna i pregledana.
2. Nema administratorskog postupka za početnu dodjelu uloge ni moderaciju. Admin uloga sama po sebi u postojećim RLS pravilima ne daje pregled svih pending oglasa.
3. UPDATE pravilo za vlastiti pending oglas ne provjerava aktualnu employer ulogu niti ograničava sve izmjenjive atribute kao INSERT. Potrebna je provjera ponašanja nakon oduzimanja uloge i dozvoljenih polja.
4. INSERT prijave provjerava identitet kandidata, ali ne zahtijeva objavljen, aktivan oglas s internom prijavom. Favoriti također nemaju provjeru dostupnosti ciljnog oglasa.
5. Javni SELECT na jobs izlaže cijeli red objavljenog oglasa prema dodijeljenim privilegijama. Definirati koji su kontaktni podaci javni.
6. Ne postoji privatni Storage bucket ni pravila pristupa životopisima.
7. Nedostaju provjere nenegativnih plaća, dopuštenih vrijednosti pojedinih tekstualnih polja i tjednih sati, kao i automatsko održavanje updated_at. Istek oglasa ne ulazi u uvjet javnog čitanja.
8. Shema nije ponovljivo izvršiva migracija: ponovno stvaranje enumova, tablica i pravila može pasti. Testirati na odvojenoj lokalnoj bazi, uz testove svake uloge.

Ovo nisu potvrđene postavke udaljene baze. Nije provjerena stvarna konfiguracija Autha, privilegija, tablica ili RLS-a.

## Instalacija i promjene

`npm ci` uspješno je instalirao 317 paketa. Next.js 15.5.29 i React 19.3.1 dolaze iz dostavljenog lockfilea. Node.js 24.22.3 zadovoljava instalirane pakete; Supabase JS 2.120.0 zahtijeva Node.js 22+, pa su engines i README usklađeni s tim zahtjevom. Lockfile je osvježen za engines metapodatak.

Uklonjeni su neiskorišteni Heart import i favorites state bez funkcionalnog ponašanja. Dvije flex deklaracije align-items:end zamijenjene su s flex-end. Demo podaci i postojeće funkcionalnosti su sačuvani. Nisu dodane poslovne funkcionalnosti.

## Rezultati provjera

- Lint nakon izmjena: uspješan, bez upozorenja.
- Produkcijski build nakon izmjena: uspješan, uključujući TypeScript provjeru. Ostaju Webpack obavijesti o učinkovitosti cachea.
- Build i poslužitelji pokrenuti su s praznim NEXT_PUBLIC_SUPABASE_URL i NEXT_PUBLIC_SUPABASE_ANON_KEY kao procesnim overrideom; .env.local nije mijenjan.
- Produkcijski HTTP i headless Chromium: HTTP 200; tri demo oglasa; filteri 4/6/8 sati, reset, tekst i grad; otvaranje i prebacivanje auth obrasca; bez horizontalnog prelijevanja na širini 390 px i bez pageerror događaja. Vanjski browser zahtjevi blokirani su tijekom provjere.
- Autentifikacija, SQL, objava u bazu, moderacija i naplata nisu funkcionalno provjereni. Ne postoji projektni automatizirani testni paket.

## Predloženi redoslijed razvoja

1. Uskladiti verzije priloga i dokumentaciju, spremiti početni Git commit te uvesti CI za npm ci, lint i build.
2. Na odvojenom razvojnom Supabaseu dovršiti migracije, RLS i testove pristupa za anonimnog korisnika, kandidata, poslodavca i administratora.
3. Dovršiti registraciju, potvrdu e-maila, reset lozinke i siguran proces odobravanja poslodavaca.
4. Dovršiti objavljivanje, server validaciju, administrativno odobravanje i istek oglasa.
5. Uskladiti model i filtre za sate, fleksibilno, studentske poslove i način rada; dodati detalje oglasa i straničenje.
6. Uvesti trajne favorite i interne prijave s privatnim životopisima i kontrolom pristupa.
7. Dovršiti privatnost, pristupačnost, obradu grešaka i reprezentativne integracijske testove.
8. Tek potom premium oglase, naplatu i provjerene webhookove; vanjske izvore uključivati uz dogovorene dozvole, deduplikaciju i praćenje isteka.

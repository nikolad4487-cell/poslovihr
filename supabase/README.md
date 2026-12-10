# Razvoj baze i provjera RLS-a

## Što je implementirano

Početna shema ostaje u `schema.sql`. Migracija `migrations/20261209120000_auth_profiles_employer_requests.sql` dodaje zahtjeve za poslodavački račun, javne podatke tvrtke, dopunu nedostajućih profila i kontrolu uloga. Privatni podaci profila i zahtjeva nisu javni.

Svi novi i prethodno postojeći računi bez profila dobivaju `job_seeker`; korisnički metapodaci ne određuju ulogu. Kandidat može poslati jedan zahtjev na čekanju. Zahtjev ne daje ovlasti poslodavca. Odluka administratora bilježi se zajedno s vremenom i recenzentom; ponovna obrada istog zahtjeva nije dopuštena.

`bootstrap_first_admin(target_user_id)` jednom dodjeljuje ulogu prvom administratoru, uz zaključavanje tablice radi konkurentnih poziva. `review_employer_account_request(request_id, reviewer_id, approve)` provjerava da recenzent ima administratorsku ulogu i zaključava zahtjev/profil tijekom obrade. Obje funkcije smije pozivati samo pouzdani server sa `service_role` autentifikacijom. Server mora iz provjerene sesije izvesti `reviewer_id`, nikad ga prihvatiti kao dokaz ovlasti iz korisničkog zahtjeva. Service-role ključ nikad ne stavljati u browser ili NEXT_PUBLIC varijablu.

Administratorske server rute i sučelje sada su implementirani. Sama administratorska sesija može čitati zahtjeve i sve oglase, ali odluke prolaze kroz provjereni server i service-only RPC. Postupak aktivacije opisan je u nastavku.

## Lokalno testiranje bez pristupa udaljenoj bazi

Preduvjeti: Docker, Bash i pristup službenoj slici PostgreSQL-a prilikom prvog preuzimanja.

```bash
npm run test:db
```

Skripta stvara privremeni PostgreSQL 17 spremnik bez mreže i bez objavljenih portova. Slika je vezana uz digest. SQL se izvršava s `ON_ERROR_STOP`; bilo koja neuspjela tvrdnja zaustavlja test s nenultim izlaznim kodom. Spremnik se uklanja na izlazu, bez diranja drugih spremnika ili baza. Testni podaci obuhvaćaju kandidata, drugog korisnika, poslodavca, administratora i anonimni pristup.

`tests/auth_stub.sql` minimalno simulira `auth.users`, `auth.uid()` i `auth.role()` te Supabaseove SQL uloge. To je testni adapter za izolirani PostgreSQL, a ne implementacija autentifikacije. NIKADA ga ne primjenjivati u Supabase projektu. Testira se stvarno PostgreSQL ponašanje RLS-a, privilegija, triggera, ograničenja i RPC-ja. Ne testiraju se GoTrue, PostgREST, JWT verifikacija, e-mail potvrde ni Storage. Ti testovi slijede na odvojenom razvojnom Supabaseu.

## Primjena na zaseban razvojni Supabase

1. Koristiti novi razvojni projekt bez stvarnih korisničkih podataka. Ova faza ne koristi produkcijski projekt ni njegove ključeve.
2. Ako osnovne tablice ne postoje, jednom primijeniti `schema.sql`. Ako već postoje, prvo usporediti njihovu strukturu s repozitorijem; ne pokretati shemu ponovno.
3. Nakon osnovne sheme jednom primijeniti migraciju iz `migrations/`. Ona je transakcijska; neispravne postojeće plaće/sati uzrokuju rollback, a ne brisanje podataka. Prvo ispraviti uzrok i tek onda ponoviti neuspjelu migraciju.
4. Zabilježiti primijenjenu migraciju. Datoteke nisu namijenjene slijepom ponavljanju nad istom bazom.
5. Na tom projektu napraviti zasebne razvojne račune i provjeriti anon/authenticated pristup kroz Supabase API prije povezivanja aplikacije. Potvrditi JWT, e-mail postavke i stvarne privilegije.

Ova migracija nije daljinski izvršena. Za lokalne testove nisu potrebne tajne ni `.env.local`.

## Granice prava

- Anonimno: samo aktivni objavljeni oglasi i javni podaci tvrtki.
- Kandidat: svoj profil, svoje prijave i favorite; prijava samo na aktivan interni oglas. Ne može odabrati status prijave ili pretplate, promovirati se ili čitati tuđe prijave.
- Poslodavac: unos oglasa u pending statusu i izmjena/brisanje vlastitih pending oglasa. Ne može odobriti oglas. Prijave na njegove oglase dostupne su samo dok ima ulogu poslodavca.
- Administrator: pregled svih oglasa i zahtjeva. Server kontrolira odluke o ulogama i moderaciju oglasa.
- Service role: pouzdana serverska granica koja zaobilazi RLS. Zahtijeva zasebnu provjeru sesije i ovlasti u budućim server rutama.

SQL ne zamjenjuje validaciju, ograničavanje učestalosti zahtjeva i provjeru poslodavaca u aplikaciji. Životopisi još nemaju Storage pravila; ne spremati stvarne datoteke u javni bucket. Naplata, agregiranje i promjene poslovnih funkcionalnosti nisu dio ove faze.

## Aktualno: zahtjevi i administracija

Aplikacija sada ima **Postani poslodavac**, pregled vlastitih oglasa i `/admin`. Server provjerava stvarnu Supabase sesiju i ulogu iz `profiles` pri svakom zahtjevu; korisnički metapodaci nisu dokaz administratorske uloge. Kandidat ne može sam odabrati podnositelja zahtjeva. Recenzent se izvodi iz provjerene serverske sesije, bez obzira na podatke poslane iz browsera.

Za ovaj korak na postojećoj bazi primjenjuje se **samo nova** migracija `migrations/20261210180000_job_moderation.sql`, jednom, nakon ranije migracije. Ona dodaje `job_reviews` i service-only `review_job` RPC. Nemoj ponovno izvršavati `schema.sql` ili staru migraciju. Napravi sigurnosnu kopiju postojeće baze prije primjene u projektu sa stvarnim podacima. U ovom radu nisu izvršene promjene udaljene baze.

Odobravanje oglasa zahtijeva aktivnu employer ulogu vlasnika, valjan sadržaj i oglas koji nije istekao. Odluka i recenzent zapisuju se transakcijski; ponovna obrada istog oglasa nije dopuštena. Za odbijanje oglasa potrebno je obrazloženje; poslodavac ga vidi uz svoj oglas. Provjera stvarne tvrtke i podnositelja ostaje ručni posao administratora.

### Potrebne postavke na Vercelu

Uz postojeće javne Supabase varijable postavi **`SUPABASE_SERVICE_ROLE_KEY`** kao serversku, osjetljivu varijablu za Production. Vrijednost upiši izravno u postavke hostinga; nemoj je slati u chat ili spremati u repozitorij. Ne dodavati prefiks NEXT_PUBLIC. Preview deployment ne povezivati s produkcijskom bazom i njezinim service-role ključem. Nakon promjene varijabli pokreni novi deployment.

Ako ključ nedostaje, serverski endpoint odbija odluke sa statusom 503; administratorski pregled i dalje može raditi. Pristup `/admin` sam po sebi ne daje ovlasti.

### Prvi administrator

Vlasnik projekta prvo identificira vlastiti račun u Supabase Authentication → Users i njegov UUID. Ne koristiti tuđi račun. U pouzdanom serverskom terminalu s već sigurno postavljenim varijablama može jednom pokrenuti:

```bash
node scripts/bootstrap-admin.mjs VLASTITI_AUTH_USER_UUID
```

Skripta ne učitava `.env.local` automatski i ne ispisuje tajne. Ako administrator već postoji, bootstrap se neće ponoviti. Ne postoji javni HTTP endpoint za stvaranje prvog administratora. Nakon postavljanja uloge osvježi aplikaciju i otvori `/admin`.

Alternativa za vlasnika bez serverskog terminala jest vlastiti Supabase SQL Editor. Zamijeni UUID isključivo ID-jem svojeg postojećeg računa pa pokreni samo ovu kratku transakciju:

```sql
begin;
set local request.jwt.claim.role = 'service_role';
select public.bootstrap_first_admin('VLASTITI_AUTH_USER_UUID'::uuid);
commit;
```

To je jednokratna administratorska operacija u SQL Editoru, ne kod za browser ili javnu API rutu. Ne pokreći shemu ponovno.

### Provjere

```bash
npm run test:db
npm run test:api
```

Testovi baze pokrivaju stvarni izolirani PostgreSQL/RLS, uključujući moderaciju. HTTP testovi pokreću privremeni Next server i lokalnu simulaciju Supabasea te provjeravaju autentifikaciju, uloge, validaciju, podmetanje recenzenta, zabranu zahtjeva s drugog origina i ponašanje bez serverskog ključa. Ne koriste udaljenu bazu ni stvarne tajne. Ne pokretati paralelno s buildom ili drugim dev procesom iz istog checkouta jer dijele `.next`.

Lokalni testovi nisu potvrda da su migracija, ključ i prvi administrator postavljeni na Vercelu/Supabaseu. Na stvarnom projektu još treba potvrditi cijeli postupak testnim računima. SMTP, stvarni dokumenti tvrtki i produkcijska autentifikacija nisu obuhvaćeni simulacijom.


## Odvojene registracije

Na početnoj stranici „Tražim posao” otvara registraciju za sve tražitelje posla, a „Za poslodavce” registraciju kontakt osobe tvrtke. Obje traže ime, prezime, e-mail, lozinku i potvrdu lozinke. Poslodavac unosi i naziv tvrtke. „Prijava” je zajednička za sve postojeće račune.

Za automatsko stvaranje poslodavačkog zahtjeva potrebno je jednom primijeniti **samo novu** migraciju `migrations/20261210190000_registration_intent.sql`, nakon prethodnih migracija. Ona zamjenjuje postojeću funkciju triggera; ne briše tablice ili korisnike i ne mijenja postojeće uloge. Nemoj ponovno pokretati shemu ili ranije migracije.

`account_type` iz registracijskih metapodataka predstavlja samo namjeru. Svaki novi profil i dalje dobiva `job_seeker`, bez obzira na poslanu ulogu. Za `account_type=employer` trigger u istoj transakciji stvara pending zahtjev uz provjeren naziv tvrtke. Neispravan naziv prekida registraciju bez djelomično stvorenog profila. Samo postojeći administratorski postupak može odobriti zahtjev i dodijeliti employer ovlasti. Naknadna promjena korisničkih metapodataka ne mijenja ulogu.

Ako Supabase traži potvrdu e-maila, obrazac prikazuje upute za potvrdu i ne tvrdi da je korisnik prijavljen. Nakon stvaranja sesije obrazac se zatvara, a poslodavcu se prikazuje status zahtjeva. Ovi obrasci ne potvrđuju automatski identitet ili pravni status tvrtke.

Lokalne provjere nakon ove izmjene: 78 PostgreSQL provjera te provjere obrazaca u pregledniku sa simuliranim Supabase odgovorima. Udaljena migracija i prava registracija na hostingu provjeravaju se zasebno.


## Satnica, plaća i datumi rada

Za nova polja jednom primijeni **samo novu** migraciju `migrations/20261210200000_job_pay_and_dates.sql`, nakon prethodnih migracija. Ona dodaje `hourly_rate`, `work_start_date` i `work_end_date`, odgovarajuće privilegije i provjere. Ne pokretati shemu ili ranije migracije ponovno.

Objava ide kroz `/api/jobs`: server provjerava sesiju i employer ulogu, sam određuje vlasnika i pending status te validira iznose i datume. Nova objava zahtijeva datum početka rada, dok završetak može ostati prazan. Završetak ne smije prethoditi početku; isti dan je dopušten. Autentificirani izravni INSERT također zahtijeva datum početka kroz RLS.

Za Studentski ugovor i Učenički ugovor satnica je obavezna i sprema se odvojeno od raspona mjesečne plaće. Za Ugovor o radu mogu se navesti minimalna i maksimalna mjesečna plaća; ako nisu navedene, prikazuje se plaća po dogovoru. Iznosi su nenegativni i imaju najviše dvije decimale. Sustav ne određuje zakonsku minimalnu satnicu niti bruto/neto tretman.

Postojeći oglasi dobivaju NULL u novim poljima, bez izmišljanja datuma ili pretvaranja plaća u satnice. Postojeći podaci se ne brišu. Ograničenje studentskog obračuna dodano je kao NOT VALID radi očuvanja mogućih starih redaka; ono se ipak provjerava pri novim INSERT/UPDATE operacijama. Stare studentske oglase bez satnice treba zasebno pregledati i dopuniti prije izmjene ili moderacije. Service-role uvoz i dalje može imati stare oglase bez početnog datuma; taj ključ nije dostupan običnim korisnicima.

Satnica/plaća i datumi vide se na javnim karticama i u administratorskom pregledu. Početak rada razlikuje se od `expires_at`, koji označava istek oglasa.

`npm run test:terms` provjerava validaciju i formatiranje iznosa/datuma. `npm run test:db` provjerava stvarna SQL ograničenja i RLS, a `npm run test:api` provjerava serversku validaciju i vlasništvo. Testovi ne kontaktiraju produkcijsku bazu.

## Detalji i uređivanje oglasa

Svaka kartica vodi na `/poslovi/ID`. Javna stranica prikazuje samo aktivne objavljene oglase, preko javnog ključa i bez nasljeđivanja vlasničkih ili administratorskih ovlasti. Nepostojeći, neobjavljeni i istekli oglasi vraćaju 404. Greška baze prikazuje zasebno stanje s mogućnošću ponovnog učitavanja. Demo oglasi imaju vlastite označene stranice. Opisi se prikazuju kao tekst, a vanjske poveznice dopuštaju samo HTTP/HTTPS bez ugrađenih korisničkih podataka. Interna predaja prijave još nije implementirana i nije prikazana kao dovršena funkcionalnost.

Za uređivanje vlastitih oglasa jednom primijeni **samo novu** migraciju `migrations/20261210210000_employer_edit_jobs.sql`, nakon prethodnih migracija. Ne pokretati shemu ili ranije migracije ponovno. Ona proširuje UPDATE pravilo na vlastite platformne oglase odobrenog poslodavca. Vlasnik, izvor i status ostaju zaštićeni postojećim privilegijama stupaca. Brisanje je i dalje dopušteno samo za vlastite oglase na čekanju.

Poslodavac u „Moj račun → Moji oglasi → Uredi oglas” može spremiti izmjene bez ponovnog odobravanja. Objavljen oglas ostaje objavljen; izmjena pending/rejected/expired oglasa sama po sebi ga ne objavljuje. Uvezeni oglasi nisu obuhvaćeni tim uređivanjem. Novi datum početka i valjani uvjeti plaćanja potrebni su i pri uređivanju starih oglasa.

GET/PATCH `/api/jobs/ID` provjeravaju sesiju, employer ulogu i vlasništvo. PATCH prihvaća samo sadržajna polja, uz istu validaciju kao pri objavi. Poslani status ili vlasnik se ignoriraju. `expected_updated_at` štiti od prepisivanja paralelnih izmjena: zastarjeli obrazac dobiva 409 i treba ga ponovno otvoriti. Nakon spremanja osvježavaju se vlastiti oglasi i javni popis, a detalji se dohvaćaju bez trajnog cachea.

Testovi zasebno pokrivaju javnu dostupnost detalja i HTML escaping, zabranu pristupa tuđem editoru, zadržavanje published statusa, nedopuštene promjene vlasništva i konflikt zastarjele verzije. Udaljena baza nije promijenjena tijekom razvoja.

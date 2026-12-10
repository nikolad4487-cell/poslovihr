# Razvoj baze i provjera RLS-a

## Što je implementirano

Početna shema ostaje u `schema.sql`. Migracija `migrations/20261209120000_auth_profiles_employer_requests.sql` dodaje zahtjeve za poslodavački račun, javne podatke tvrtke, dopunu nedostajućih profila i kontrolu uloga. Privatni podaci profila i zahtjeva nisu javni.

Svi novi i prethodno postojeći računi bez profila dobivaju `job_seeker`; korisnički metapodaci ne određuju ulogu. Kandidat može poslati jedan zahtjev na čekanju. Zahtjev ne daje ovlasti poslodavca. Odluka administratora bilježi se zajedno s vremenom i recenzentom; ponovna obrada istog zahtjeva nije dopuštena.

`bootstrap_first_admin(target_user_id)` jednom dodjeljuje ulogu prvom administratoru, uz zaključavanje tablice radi konkurentnih poziva. `review_employer_account_request(request_id, reviewer_id, approve)` provjerava da recenzent ima administratorsku ulogu i zaključava zahtjev/profil tijekom obrade. Obje funkcije smije pozivati samo pouzdani server sa `service_role` autentifikacijom. Server mora iz provjerene sesije izvesti `reviewer_id`, nikad ga prihvatiti kao dokaz ovlasti iz korisničkog zahtjeva. Service-role ključ nikad ne stavljati u browser ili NEXT_PUBLIC varijablu.

Administratorske server rute i sučelje još nisu implementirani. Sama administratorska sesija može čitati zahtjeve i sve oglase, ali ne može iz browsera dodjeljivati uloge ili objavljivati oglase. Moderacija oglasa ostaje sljedeći zasebni korak.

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
- Administrator: pregled svih oglasa i zahtjeva. Server kontrolira odluke o ulogama; još nema aplikacijskog postupka moderacije oglasa.
- Service role: pouzdana serverska granica koja zaobilazi RLS. Zahtijeva zasebnu provjeru sesije i ovlasti u budućim server rutama.

SQL ne zamjenjuje validaciju, ograničavanje učestalosti zahtjeva i provjeru poslodavaca u aplikaciji. Životopisi još nemaju Storage pravila; ne spremati stvarne datoteke u javni bucket. Naplata, agregiranje i promjene poslovnih funkcionalnosti nisu dio ove faze.

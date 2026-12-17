# Planul de testare CacheFlow

Acest document stabilește ce testăm, pe ce dispozitive și cum raportăm bug-urile în MVP 1 (tichetul #38).

Responsabil QA: Mranovatz Brigitte.

## Ce testăm

| Zonă                   | Tichete  | Ce verificăm                                                    |
| ---------------------- | -------- | --------------------------------------------------------------- |
| Skill tree             | #4       | Cele 4 niveluri, starea blocat/deblocat, deschiderea nivelului  |
| Lecții video           | #5       | Încărcarea din conținut, redarea, marcarea ca vizionată         |
| Deblocare și progres   | #6, #7   | Deblocarea validată pe server, progresul păstrat între sesiuni  |
| Chestionar de exersare | #9, #10  | Feedback imediat, scor final, răspunsuri multiple               |
| Test de nivel          | #11      | 10 întrebări aleatorii, explicații la final, prag de 9/10       |
| Simulator de buget     | #15      | Calculul soldului, sold negativ, cheltuială neprevăzută         |
| Conținut Nivelul 1     | #21, #41 | Răspunsuri marcate corect, explicații clare, informații corecte |

Nu intră în MVP 1: testele automate și testele de încărcare.

## Dispozitive și browsere

Lista trebuie confirmată în funcție de dispozitivele reale ale echipei.

| Prioritate  | Platformă           | Browser | Lățime de verificat |
| ----------- | ------------------- | ------- | ------------------- |
| Obligatoriu | Telefon Android     | Chrome  | 375 px              |
| Obligatoriu | iPhone              | Safari  | 375 px              |
| Obligatoriu | Laptop/PC           | Chrome  | 1440 px             |
| Secundar    | Laptop/PC           | Firefox | 1440 px             |
| Secundar    | Tabletă sau emulare | Chrome  | 768 px              |

Emularea din DevTools e bună pentru verificări rapide, dar înainte de „Done” fiecare funcționalitate se verifică pe cel puțin un telefon real.

## Unde testăm

- **Implicit:** pe link-ul de test publicat din `main` (#56).
- **Până există link-ul:** local, după pașii din README.
- **Conturi:** se folosesc doar conturi de test, niciodată date personale reale.

## Cum decurge testarea unui tichet

1. Developerul mută cardul în `Review` și deschide PR-ul.
2. După merge, testerul rulează cazurile de test din comentariul de pe issue.
3. Dacă toate trec, testerul mută cardul în `Done`.
4. Dacă un caz pică, testerul deschide un bug și îl leagă de tichet, iar cardul rămâne deschis până la re-test.

Un card ajunge în `Done` doar după aprobarea QA (vezi [CONTRIBUTING.md](CONTRIBUTING.md)).

## Teste automate

Testele automate rulează pe un **Supabase local, în Docker**. Nu ating baza de producție și nu au nevoie de chei reale.

| Nivel     | Unde                | Ce verifică                                                                               |
| --------- | ------------------- | ----------------------------------------------------------------------------------------- |
| Unit      | `lib/*.test.mjs`    | Calculul soldului, răspunsul exact, rutele publice, conținutul din `content/`             |
| Integrare | `tests/integration` | Migrațiile de la zero, RLS pe toate tabelele, `questions_public`, înregistrarea, importul |
| E2E       | `tests/e2e`         | Fluxurile din browser (Python + Playwright, Page Object Model în `tests/e2e/pages`)       |

### O singură comandă

Ai nevoie de Docker pornit, Node 24 și Python 3. Apoi:

```bash
npm ci
npm run test:all
```

Comanda face totul, de la zero:

1. rulează testele unitare;
2. pornește Supabase local, rulează toate migrațiile și importă conținutul;
3. construiește aplicația și o pornește pe `http://localhost:3100`;
4. rulează testele de integrare și E2E pe desktop (Chrome, 1440 px și 375 px), Pixel 7 și iPhone 13 (Safari/WebKit);
5. oprește aplicația, chiar dacă un test pică.

Rapoartele ajung în `test-results/`. Pentru testele picate se salvează și capturi de ecran și trace-uri Playwright, care se deschid cu `tests/.venv/bin/playwright show-trace <fișier>`.

### Pe bucăți

| Comandă                    | Ce face                                                     |
| -------------------------- | ----------------------------------------------------------- |
| `npm test`                 | Doar testele unitare                                        |
| `npm run db:test:start`    | Pornește Supabase local                                     |
| `npm run db:test:reset`    | Rulează toate migrațiile de la zero (șterge datele locale)  |
| `npm run db:test:seed`     | Importă lecțiile și întrebările din `content/`              |
| `npm run test:e2e:server`  | Construiește și pornește aplicația de test pe portul 3100   |
| `npm run test:integration` | Testele de integrare                                        |
| `npm run test:e2e`         | Testele E2E; ex. `npm run test:e2e -- -k practice --headed` |
| `npm run db:test:stop`     | Oprește Supabase local                                      |

### În GitHub

Workflow-ul `.github/workflows/tests.yml` rulează `npm run test:all` la fiecare PR și la fiecare push în `main`. Rapoartele se descarcă din pagina rulării, la **Artifacts**.

### Ce rămâne manual

- redarea efectivă a clipurilor YouTube; automat se verifică doar că playerul e `youtube-nocookie` și că fiecare clip există;
- verificarea pe un telefon real, înainte de `Done`; automat se folosește emularea Pixel 7 și iPhone 13;
- corectitudinea financiară a conținutului, verificată de tester și aprobată de PO.

Testele pentru testul de nivel (#87) sunt scrise, dar sunt sărite cât timp ecranul nu există. Pornesc singure când apare.

## Raportarea unui bug

Bug-urile se raportează pe GitHub: **Issues → New issue**, cu șablonul din `.github/ISSUE_TEMPLATE/`. Autorul atribuie issue-ul developerului sau perechii responsabile.

| Câmp                  | Ce se completează                            |
| --------------------- | -------------------------------------------- |
| Title                 | `[UNDE APARE] - descriere scurtă`            |
| Description           | Ce s-a întâmplat, pe larg                    |
| Visual proof          | Captură de ecran sau înregistrare            |
| Expected result       | Ce ar fi trebuit să se întâmple              |
| Actual result         | Ce s-a întâmplat greșit                      |
| Steps to reproduce    | Pașii numerotați care duc la bug             |
| Environment           | Dispozitiv, sistem de operare, browser       |
| Console logs          | Erorile din consola browserului, dacă există |
| Network requests      | Cererile eșuate și codul lor, dacă există    |
| Source URL            | Pagina pe care apare bug-ul                  |
| Severity and priority | Valorile din secțiunea următoare             |

### Severitate

Severitatea arată cât de grav e efectul bug-ului.

| Severitate | Când se folosește                                       | Exemplu                                      |
| ---------- | ------------------------------------------------------- | -------------------------------------------- |
| Critică    | Aplicația nu poate fi folosită sau datele sunt afectate | Progresul se pierde, autentificarea nu merge |
| Majoră     | O funcționalitate importantă e greșită                  | Testul trece cu 8/10                         |
| Minoră     | Funcționalitatea merge, dar are un defect mic           | Text tăiat pe telefon, greșeală de scriere   |

### Prioritate

Prioritatea arată cât de repede trebuie rezolvat bug-ul. Termenele sunt o propunere de confirmat cu echipa.

| Prioritate | Termen propus      |
| ---------- | ------------------ |
| P1         | În aceeași zi      |
| P2         | În sprintul curent |
| P3         | Când există timp   |

### Închiderea unui bug

Developerul leagă rezolvarea cu `Closes #nr` în PR. După merge, testerul refolosește pașii din raport și, dacă bug-ul apare din nou, redeschide issue-ul.

## Criterii pentru MVP 1


## Verificare Securitate și Row Level Security (RLS)

Acest ghid verifică faptul că utilizatorii au acces strict la propriile date și că răspunsurile corecte sau progresul nu pot fi citite sau manipulate din browser.

### Pregătire (2 utilizatori de test)
1. Creează sau folosește două conturi diferite în aplicație: **User A** și **User B**.
2. Autentifică-te cu **User A**, parcurge o lecție și finalizează o sesiune de exersare (astfel încât să existe rânduri în `profiles`, `user_progress`, `level_progress`, `quiz_attempts`, `attempt_answers` și `wrong_answers`). Notează UUID-ul lui **User A** din Supabase (`Authentication > Users`).
3. Deconectează-te și autentifică-te cu **User B**.
4. Deschide **Developer Tools (`F12`) -> Console** în browser (în tab-ul aplicației).

---

### Test 1: Izolarea datelor între utilizatori (User B nu vede datele lui User A)

Autentificat ca **User B**, rulează în consola browserului pentru a verifica citirea din toate tabelele protejate:

```javascript
const SUPABASE_URL = 'URL_PROIECT_SUPABASE';
const ANON_KEY = 'CHEA_ANON_PUBLICA';
const session = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.includes('auth-token'))));
const token = session.access_token;

const headers = {
  'apikey': ANON_KEY,
  'Authorization': `Bearer ${token}`,
  'Content-Type': 'application/json'
};

const tables = ['profiles', 'user_progress', 'level_progress', 'quiz_attempts', 'attempt_answers', 'wrong_answers'];
for (const table of tables) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?select=*`, { headers });
  const data = await res.json();
  console.log(`Tabel ${table}:`, data);
}

const UUID_USER_A = 'pune-uuid-user-a-aici';

const resUpdateOther = await fetch(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${UUID_USER_A}`, {
  method: 'PATCH',
  headers: { ...headers, 'Prefer': 'return=representation' },
  body: JSON.stringify({ full_name: 'Hacked Name' })
});
console.log('Update profil User A:', await resUpdateOther.json());

// 1. Încercare citire directă din tabela questions
const resQuestions = await fetch(`${SUPABASE_URL}/rest/v1/questions?select=*`, { headers });
console.log('Direct questions:', await resQuestions.json());

// 2. Citire din view-ul public questions_public
const resPublic = await fetch(`${SUPABASE_URL}/rest/v1/questions_public?select=*`, { headers });
console.log('View questions_public:', await resPublic.json());

// 1. Încercare INSERT în quiz_attempts
const resInsertQuiz = await fetch(`${SUPABASE_URL}/rest/v1/quiz_attempts`, {
  method: 'POST',
  headers: { ...headers, 'Prefer': 'return=representation' },
  body: JSON.stringify({
    user_id: session.user.id,
    type: 'final_exam',
    score: 100,
    total_questions: 10,
    passed: true
  })
});
console.log('Insert fals quiz_attempts (status):', resInsertQuiz.status, await resInsertQuiz.json());

// 2. Încercare UPDATE pe level_progress
const resUpdateProgress = await fetch(`${SUPABASE_URL}/rest/v1/level_progress?user_id=eq.${session.user.id}`, {
  method: 'PATCH',
  headers: { ...headers, 'Prefer': 'return=representation' },
  body: JSON.stringify({ studied_at: new Date().toISOString() })
});
console.log('Update fals level_progress:', await resUpdateProgress.json());

MVP 1 e gata de prezentare când:

- toate cazurile de test obligatorii au trecut;
- nu există bug-uri critice sau majore deschise;
- banca de întrebări a Nivelului 1 e verificată de tester și aprobată de PO.

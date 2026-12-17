// Teste unitare pentru validarea fișierelor de conținut (#2, #47). Rulare: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { validateLevel } from "./content.ts";

function validLevel() {
  return {
    position: 1,
    title: "Bugetul personal",
    description: "Descriere",
    tool: "buget-personal",
    lessons: [
      {
        position: 1,
        title: "Lecția 1",
        video_url: "https://www.youtube.com/watch?v=FtP-S4mmidQ",
        duration_sec: 91,
        description: "Descriere",
      },
    ],
    questions: [
      {
        id: "L1-Q01",
        text: "Întrebare?",
        options: ["A", "B", "C"],
        correct: [0, 2],
        explanation: "Explicație",
      },
    ],
  };
}

test("un nivel complet e valid", () => {
  assert.deepEqual(validateLevel(validLevel()), []);
});

test("un răspuns corect care nu corespunde unei variante e respins", () => {
  const level = validLevel();
  level.questions[0].correct = [3];
  assert.match(validateLevel(level).join("\n"), /L1-Q01: indicele 3/);
});

test("o întrebare fără răspuns corect e respinsă", () => {
  const level = validLevel();
  level.questions[0].correct = [];
  assert.match(validateLevel(level).join("\n"), /cel puțin un răspuns corect/);
});

test("o întrebare cu o singură variantă e respinsă", () => {
  const level = validLevel();
  level.questions[0].options = ["A"];
  level.questions[0].correct = [0];
  assert.match(validateLevel(level).join("\n"), /cel puțin 2 variante/);
});

test("același răspuns corect trecut de două ori e respins", () => {
  const level = validLevel();
  level.questions[0].correct = [0, 0];
  assert.match(validateLevel(level).join("\n"), /același indice/);
});

test("id-urile dublate în același fișier sunt respinse", () => {
  const level = validLevel();
  level.questions.push({ ...level.questions[0] });
  assert.match(validateLevel(level).join("\n"), /apare de mai multe ori/);
});

test("câmpurile lipsă și nivelul în afara 1–4 sunt raportate", () => {
  const errors = validateLevel({ position: 5, lessons: [], questions: [] }).join("\n");
  assert.match(errors, /position trebuie să fie un număr între 1 și 4/);
  assert.match(errors, /title lipsește/);
  assert.match(errors, /tool lipsește/);
});

test("un fișier care nu e obiect e respins", () => {
  assert.deepEqual(validateLevel([]), ["fișierul trebuie să conțină un obiect JSON."]);
});

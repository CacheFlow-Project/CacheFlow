import type { Status } from "@/components/StatusBadge";

export type LevelState = "locked" | "open" | "studied";

export type LevelSteps = {
  lessons: boolean;
  practice: boolean;
  tool: boolean;
};

export type Level = {
  id: number;
  name: string;
  state: LevelState;
  steps: LevelSteps;
};

// DATE TEMPORARE (#4). Ecranele din Studiu citesc starea reală cu getStudyTree (#114).
// Lista mai e folosită de pagina Acasă (până la #62) și pentru adresele /nivel/[id].
export const LEVELS: Level[] = [
  {
    id: 1,
    name: "Bugetul personal",
    state: "studied",
    steps: { lessons: true, practice: true, tool: true },
  },
  {
    id: 2,
    name: "Economii și urgențe",
    state: "open",
    steps: { lessons: true, practice: false, tool: false },
  },
  {
    id: 3,
    name: "Taxe și salariu",
    state: "locked",
    steps: { lessons: false, practice: false, tool: false },
  },
  {
    id: 4,
    name: "Investiții și dobândă",
    state: "locked",
    steps: { lessons: false, practice: false, tool: false },
  },
];

export const LEVEL_BADGE: Record<LevelState, { status: Status; label: string }> = {
  locked: { status: "locked", label: "Blocat" },
  open: { status: "available", label: "Deschis" },
  studied: { status: "passed", label: "Studiat" },
};

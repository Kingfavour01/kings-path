import type { Cadence, Difficulty, AttrWeight, Quest } from "./types";

/**
 * The five starter quests (authored for this build; 10-STARTER-QUESTS.json was not supplied).
 * They arrive as Coach suggestions at registration. Nothing is awarded until the user accepts
 * and completes one, and the server computes every XP number.
 */
export interface StarterDef {
  id: string;
  title: string;
  description: string;
  cadence: Cadence;
  difficulty: Difficulty;
  durationMinutes: number;
  sessions: number;
  attributes: AttrWeight[];
  coachNote: string;
}

export const STARTER_QUESTS: StarterDef[] = [
  {
    id: "starter-cold-open",
    title: "Cold Open",
    description: "Speak first in a class, meeting or group conversation instead of waiting to be called on. Say the sentence while your heart is still knocking.",
    cadence: "daily",
    difficulty: "light",
    durationMinutes: 10,
    sessions: 1,
    attributes: [{ key: "CONF", weight: 1 }],
    coachNote: "Confidence is built in small public choices. Ten minutes is enough to count.",
  },
  {
    id: "starter-iron-body",
    title: "Iron Body",
    description: "Complete one focused workout with proper form, then finish with five minutes of stretching. Stop if something hurts sharply.",
    cadence: "daily",
    difficulty: "standard",
    durationMinutes: 30,
    sessions: 1,
    attributes: [{ key: "STR", weight: 1 }],
    coachNote: "The body is trained as a duty, not punished. Rest days are part of the plan.",
  },
  {
    id: "starter-deep-work",
    title: "Deep Work Block",
    description: "One phone-free block of study or deliberate practice with a single clear deliverable you can show afterwards.",
    cadence: "daily",
    difficulty: "standard",
    durationMinutes: 45,
    sessions: 1,
    attributes: [{ key: "SKL", weight: 1 }],
    coachNote: "Skill grows from focused reps that leave something behind.",
  },
  {
    id: "starter-feed-the-mind",
    title: "Feed the Mind",
    description: "Read or study for twenty minutes, then write down three things you learned in your own words.",
    cadence: "daily",
    difficulty: "light",
    durationMinutes: 20,
    sessions: 1,
    attributes: [{ key: "KNO", weight: 1 }],
    coachNote: "Renewal of the mind starts with a little honest reading and a little honest writing.",
  },
  {
    id: "starter-check-in",
    title: "Check on Someone",
    description: "Reach out to one person who matters and ask how they are really doing. Listen longer than you talk.",
    cadence: "weekly",
    difficulty: "standard",
    durationMinutes: 30,
    sessions: 1,
    attributes: [
      { key: "CHA", weight: 0.7 },
      { key: "CONF", weight: 0.3 },
    ],
    coachNote: "Character shows up in who you remember and how carefully you listen.",
  },
];

export function starterQuests(nowIso: string): Quest[] {
  return STARTER_QUESTS.map((s) => ({
    id: s.id,
    title: s.title,
    description: s.description,
    origin: "starter" as const,
    cadence: s.cadence,
    difficulty: s.difficulty,
    durationMinutes: s.durationMinutes,
    sessions: s.sessions,
    attributes: s.attributes,
    status: "suggested" as const,
    coachNote: s.coachNote,
    verdict: "approved" as const,
    createdAt: nowIso,
  }));
}

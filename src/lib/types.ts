export const ATTRIBUTES = ["CONF", "STR", "SKL", "KNO", "CHA"] as const;
export type AttributeKey = (typeof ATTRIBUTES)[number];

export const ATTR_META: Record<AttributeKey, { name: string; virtue: string; blurb: string }> = {
  CONF: { name: "Confidence", virtue: "Courage", blurb: "Acting before the fear finishes talking." },
  STR: { name: "Strength", virtue: "Temperance", blurb: "The body kept fit as a duty, never as punishment." },
  SKL: { name: "Skill", virtue: "Craft", blurb: "Deliberate practice that leaves something real behind." },
  KNO: { name: "Knowledge", virtue: "Wisdom", blurb: "Reading, research and thinking that renew the mind." },
  CHA: { name: "Character", virtue: "Integrity", blurb: "Keeping your word, telling the truth, loving people well." },
};

export type Difficulty = "light" | "standard" | "hard" | "severe" | "legendary";
export type Cadence = "daily" | "weekly" | "long_term" | "challenge" | "special";
export type SpecialTier = "special" | "legendary" | "mythic" | "god";
export type QuestOrigin = "starter" | "proposal" | "coach" | "roll";
export type QuestStatus = "suggested" | "active" | "completed" | "expired" | "dismissed";

export interface AttrWeight {
  key: AttributeKey;
  weight: number;
}

export interface XpShare {
  attribute: AttributeKey;
  amount: number;
}

export interface Quest {
  id: string;
  title: string;
  description: string;
  origin: QuestOrigin;
  cadence: Cadence;
  difficulty: Difficulty;
  durationMinutes: number;
  sessions: number;
  attributes: AttrWeight[];
  specialTier?: SpecialTier;
  status: QuestStatus;
  coachNote?: string;
  verdict?: Verdict;
  createdAt: string;
  acceptedAt?: string;
  /** Timezone active when the quest was accepted; its reset window stays anchored to this. */
  timezone?: string;
  expiresAt?: string;
  completedAt?: string;
  completedPeriodKey?: string;
  xpAwarded?: number;
  split?: XpShare[];
}

export type Verdict = "approved" | "adjusted" | "rejected" | "needs_detail";

export type LedgerKind = "quest" | "activity" | "research" | "research_bonus" | "reversal";

export interface LedgerEntry {
  id: string;
  at: string;
  kind: LedgerKind;
  refId: string;
  attribute: AttributeKey;
  delta: number;
  note: string;
  actionId: string;
}

export type ActivityCategory = "training" | "study" | "work" | "social" | "character" | "rest" | "setback";

export interface Activity {
  id: string;
  at: string;
  localDate: string;
  description: string;
  category: ActivityCategory;
  durationMinutes: number;
  effort: number;
  verdict: Verdict;
  coachNote: string;
  xpAwarded: number;
  split: XpShare[];
  actionId: string;
}

export interface ExternalLink {
  id: string;
  url: string;
  label: string;
  addedAt: string;
}

export type InvestigationStatus = "open" | "active" | "concluded" | "abandoned";

export interface Investigation {
  id: string;
  title: string;
  question: string;
  status: InvestigationStatus;
  createdAt: string;
  concludedAt?: string;
  externalLinks: ExternalLink[];
}

export interface ResearchSession {
  id: string;
  investigationId: string;
  at: string;
  localDate: string;
  minutes: number;
  notes: string;
  xpAwarded: number;
  actionId: string;
}

export interface ProposalRecord {
  id: string;
  actionId: string;
  at: string;
  title: string;
  description: string;
  cadence: Cadence;
  difficulty: Difficulty;
  durationMinutes: number;
  sessions: number;
  attributes: AttrWeight[];
  verdict: Verdict;
  coachNote: string;
  questId?: string;
}

export interface Roll {
  localDate: string;
  tier: "none" | SpecialTier;
  rolledAt: string;
  questId?: string;
  omen: string;
}

export type Plan = "free" | "pro";
export type AnimationIntensity = "off" | "subtle" | "full";

export interface Profile {
  displayName: string;
  timezone: string;
  /** When the account last changed timezone (ISO). Mechanics limit how often this can move. */
  timezoneChangedAt?: string;
  weeklyXpTarget: number;
  /** Append-only history of weekly target values, so past weeks keep the target they were measured against. */
  weeklyTargetChanges?: { at: string; target: number }[];
  soundEnabled: boolean;
  animationIntensity: AnimationIntensity;
  equippedTitle: string | null;
  pinned: string[];
  createdAt: string;
  plan: Plan;
  proUntil?: string | null;
}

export interface CoachMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  at: string;
}

export interface JournalEntry {
  note: string;
  at: string;
}

export interface ActionResult {
  type: string;
  at: string;
  result: Record<string, unknown>;
}

interface EventBase {
  id: string;
  at: string;
  actionId?: string;
  /** Idempotent result stored for replay. */
  result?: Record<string, unknown>;
}

export type DomainEvent = EventBase &
  (
    | { type: "quest.suggested"; quest: Quest }
    | { type: "quest.accepted"; questId: string; acceptedAt: string; expiresAt: string; periodKey: string; timezone?: string }
    | { type: "quest.edited"; questId: string; patch: Partial<Pick<Quest, "title" | "description" | "durationMinutes" | "difficulty" | "sessions" | "attributes" | "coachNote">>; }
    | { type: "quest.dismissed"; questId: string }
    | {
        type: "quest.completed";
        questId: string;
        completedAt: string;
        periodKey: string;
        xpAwarded: number;
        split: XpShare[];
        entries: LedgerEntry[];
      }
    | { type: "quest.proposed"; proposal: ProposalRecord; suggestedQuests?: Quest[] }
    | { type: "quests.drafted"; quests: Quest[] }
    | { type: "activity.reviewed"; activity: Activity; entries: LedgerEntry[] }
    | { type: "research.created"; investigation: Investigation }
    | { type: "research.link_added"; investigationId: string; link: ExternalLink }
    | { type: "research.session"; session: ResearchSession; entries: LedgerEntry[]; investigation?: Investigation }
    | { type: "research.concluded"; investigationId: string; concludedAt: string; bonusXp: number; entries: LedgerEntry[]; investigation?: Investigation }
    | { type: "roll.drawn"; roll: Roll; quest?: Quest }
    | { type: "profile.updated"; patch: Partial<Pick<Profile, "displayName" | "timezone" | "timezoneChangedAt" | "weeklyXpTarget" | "soundEnabled" | "animationIntensity" | "equippedTitle" | "pinned">> }
    | { type: "achievement.journaled"; code: string; note: string }
    | { type: "coach.chat"; userMessage: CoachMessage; reply: CoachMessage }
    | { type: "ledger.reversal"; entry: LedgerEntry }
  );

export type StoredEvent = DomainEvent & { userId: string };

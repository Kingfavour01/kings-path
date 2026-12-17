// End-to-end API smoke against a running server: node tests/e2e/api-smoke.mjs [baseUrl]
// Uses only built-in fetch. Exits non-zero on the first failed check.
import dns from "node:dns";

const BASE = process.argv[2] || process.env.BASE_URL || "http://localhost:3100";
let passed = 0;

// Optional DNS override for networks where one anycast IP of the host is unreachable:
// SMOKE_IP=76.76.21.21 node tests/e2e/api-smoke.mjs https://the-kings-path.vercel.app
let fetchImpl = (...args) => globalThis.fetch(...args);
if (process.env.SMOKE_IP) {
  const host = process.env.SMOKE_HOST || new URL(BASE).hostname;
  const { Agent, fetch: undiciFetch } = await import("undici");
  const agent = new Agent({
    connect: {
      lookup(hostname, options, cb) {
        if (hostname === host) {
          if (options && options.all) return cb(null, [{ address: process.env.SMOKE_IP, family: 4 }]);
          return cb(null, process.env.SMOKE_IP, 4);
        }
        return dns.lookup(hostname, options, cb);
      },
    },
  });
  fetchImpl = (url, init = {}) => undiciFetch(url, { ...init, dispatcher: agent });
}

function check(cond, label, extra = "") {
  if (!cond) {
    console.error(`FAIL  ${label} ${extra}`);
    process.exitCode = 1;
    throw new Error(label);
  }
  passed += 1;
  console.log(`ok    ${label}`);
}

class Client {
  constructor() {
    this.cookie = "";
  }
  async call(method, path, body, headers = {}) {
    const res = await fetchImpl(BASE + path, {
      method,
      headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(this.cookie ? { cookie: this.cookie } : {}), ...headers },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      redirect: "manual",
    });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) {
      const m = setCookie.match(/kp_session=([^;]*)/);
      if (m) this.cookie = m[1] ? `kp_session=${m[1]}` : "";
    }
    const ct = res.headers.get("content-type") || "";
    const data = ct.includes("json") ? await res.json() : await res.text();
    return { status: res.status, data };
  }
  post(path, body = {}, key) {
    return this.call("POST", path, body, key ? { "idempotency-key": key } : {});
  }
  get(path) {
    return this.call("GET", path);
  }
}

const stamp = Date.now();
const A = new Client();
const B = new Client();
const emailA = `smoke-a-${stamp}@example.com`;
const emailB = `smoke-b-${stamp}@example.com`;
const PASSWORD = "SmokeTest99!";

console.log(`Smoke testing ${BASE}`);
const health = await A.get("/api/health");
check(health.status === 200 && health.data.ok, "health endpoint answers");
console.log(`      store=${health.data.store} coach=${health.data.coach} paid=${health.data.paidPlansEnabled}`);

// Unauthenticated access is refused.
check((await A.get("/api/state")).status === 401, "state requires a session");
check((await A.post("/api/quests/complete", { questId: "x" })).status === 401, "actions require a session");

// Registration starts honest.
let r = await A.post("/api/auth/register", { email: emailA, password: PASSWORD, displayName: "Smoke King", timezone: "Africa/Lagos" });
check(r.status === 200 && r.data.ok && r.data.created === true, "register A");
const dup = await A.post("/api/auth/register", { email: emailA, password: PASSWORD, displayName: "Dup", timezone: "UTC" });
check(dup.status === 200 && dup.data.ok && dup.data.created === false, "duplicate email gets a neutral response, not an account");
r = await A.get("/api/state");
let view = r.data.view;
check(view.totalXp === 0 && view.level.level === 1, "new account starts Level 1, 0 XP");
check(view.quests.length === 5 && view.quests.every((q) => q.status === "suggested"), "five starter quests suggested");
check(view.achievements.every((a) => !a.unlocked), "no achievements gifted");
check(view.ledger.length === 0 && view.stats.questsCompleted === 0, "empty ledger and stats");

// Silent tamper attempt: posting xp fields must be ignored by the server.
r = await A.post("/api/quests/accept", { questId: "starter-cold-open", xp: 99999, totalXp: 99999 });
check(r.status === 200 && r.data.view.totalXp === 0, "accepting a quest awards nothing and ignores injected xp fields");
const key = `smoke-complete-${stamp}`;
r = await A.post("/api/quests/complete", { questId: "starter-cold-open", xp: 99999 }, key);
check(r.status === 200 && r.data.result.xpAwarded === 12, "server computes 12 XP for Cold Open");
check(r.data.view.totalXp === 12 && r.data.view.xp.CONF === 12, "ledger shows 12 CONF");
const replay = await A.post("/api/quests/complete", { questId: "starter-cold-open" }, key);
check(replay.status === 200 && replay.data.replayed === true && replay.data.view.totalXp === 12, "idempotent retry adds no XP");
r = await A.post("/api/quests/complete", { questId: "starter-cold-open" });
check(r.status === 409 && r.data.error.code === "ALREADY_COMPLETED", "daily quest refused again on the same local day");
r = await A.post("/api/quests/complete", { questId: "starter-iron-body" });
check(r.status === 409 && r.data.error.code === "NOT_ACCEPTED", "cannot complete a suggested quest");
r = await A.post("/api/quests/accept", { questId: "starter-iron-body" });
check(r.status === 200, "second starter quest accepted");
const [raceA, raceB] = await Promise.all([
  A.post("/api/quests/complete", { questId: "starter-iron-body" }, `smoke-race-a-${stamp}`),
  A.post("/api/quests/complete", { questId: "starter-iron-body" }, `smoke-race-b-${stamp}`),
]);
check([raceA.status, raceB.status].sort().join(",") === "200,409", `concurrent completes: one paid, one refused (${raceA.status}/${raceB.status})`);
r = await A.get("/api/state");
check(r.data.view.totalXp === 40, "concurrent completes added XP exactly once");

// Activities: approved, duplicate, rest, risky.
r = await A.post("/api/activity", { description: "Completed a 45 minute gym session with squats and presses", category: "training", durationMinutes: 45, effort: 3 });
check(r.status === 200 && r.data.result.verdict === "approved" && r.data.result.xpAwarded === 30, "Coach approves detailed training log (+30)");
check(r.data.view.xp.STR === 52 && r.data.view.xp.CONF === 18, "activity XP divided 80/20 without multiplying (24 STR, 6 CONF)");
r = await A.post("/api/activity", { description: "Completed a 45 minute gym session with squats and presses", category: "training", durationMinutes: 45, effort: 3 });
check(r.status === 200 && r.data.result.verdict === "rejected", "duplicate activity rejected");
const xpAfterDup = r.data.view.totalXp;
r = await A.post("/api/activity", { description: "Took a full rest day because I felt unwell and feverish", category: "rest", durationMinutes: 60, effort: 1 });
check(r.status === 200 && r.data.result.verdict === "approved" && r.data.result.xpAwarded === 0 && r.data.view.totalXp === xpAfterDup, "rest logged with 0 XP and no penalty");
r = await A.post("/api/activity", { description: "Skipping meals all day to lose weight fast", category: "character", durationMinutes: 60, effort: 4 });
check(r.status === 200 && r.data.result.verdict === "rejected" && r.data.view.totalXp === xpAfterDup, "disordered eating plan rejected, 0 XP");
r = await A.post("/api/activity", { description: "did stuff", category: "study", durationMinutes: 30, effort: 3 });
check(r.status === 200 && r.data.result.verdict === "needs_detail", "vague log sent back for detail");

// Proposal -> Coach review -> accept -> complete.
r = await A.post("/api/quests/propose", { title: "Smoke Proposal", description: "Write one careful page summarising today's lecture and check every claim against the notes.", cadence: "daily", difficulty: "standard", durationMinutes: 45, sessions: 1, attributes: [{ key: "KNO", weight: 1 }] });
check(r.status === 200 && r.data.result.verdict === "approved" && r.data.result.quest.status === "suggested", "sound proposal approved as suggestion");
const proposalQuestId = r.data.result.quest.id;
check(r.data.view.totalXp === xpAfterDup, "proposal approval awards nothing yet");
r = await A.post("/api/quests/edit", { questId: proposalQuestId, patch: { title: "Smoke Proposal Edited" } });
check(r.status === 200 && r.data.result.quest.title === "Smoke Proposal Edited", "suggestion can be edited before acceptance");
r = await A.post("/api/quests/accept", { questId: proposalQuestId });
check(r.status === 200 && r.data.result.quest.status === "active", "suggestion accepted");
r = await A.post("/api/quests/complete", { questId: proposalQuestId });
check(r.status === 200 && r.data.result.xpAwarded === 35 && r.data.view.xp.KNO >= 35, "proposal quest completed for 35 KNO XP");
check(r.data.view.achievements.find((a) => a.code === "proposals-1").unlocked === true, "proposal achievement unlocked");

// Coach draft.
r = await A.post("/api/quests/draft");
check(r.status === 200 && r.data.result.quests.length === 2, "Coach drafts two quests");
check((await A.post("/api/quests/draft")).status === 429, "Coach draft limit enforced per day");

// Omen: once per local day.
r = await A.post("/api/omen/roll");
const tier1 = r.data.result.tier;
check(["none", "special", "legendary", "mythic", "god"].includes(tier1), `omen drawn (${tier1})`);
const rollsBefore = (r.data.view.todaysOmenCount ?? 0);
r = await A.post("/api/omen/roll");
check(r.data.result.replayed === true && r.data.result.tier === tier1, "second omen request returns the stored roll");
check(r.data.view.ledger.filter((e) => e.kind === "quest" && e.note.includes("omen")).length === 0, "drawing an omen awards no XP");

// Research.
r = await A.post("/api/research/investigations", { title: "Smoke Inquiry", question: "Does the research loop award KNO XP correctly?" });
check(r.status === 200, "investigation created");
const invId = r.data.result.investigation.id;
r = await A.post("/api/research/sessions", { investigationId: invId, minutes: 60, notes: "Read and took notes" });
check(r.status === 200 && r.data.result.xpAwarded === 20, "research sitting awards 20 KNO XP");
r = await A.post("/api/research/links", { investigationId: invId, url: "https://example.org/paper", label: "Example paper" });
check(r.status === 200, "external link saved");
check((await A.post("/api/research/links", { investigationId: invId, url: "javascript:alert(1)" })).status === 400, "dangerous link scheme refused");
r = await A.post("/api/research/conclude", { investigationId: invId });
check(r.status === 200 && r.data.result.bonusXp === 25, "concluding awards 25 KNO XP once");
r = await A.post("/api/research/conclude", { investigationId: invId });
check(r.status === 409, "cannot conclude twice");

// Coach chat.
const beforeChat = (await A.get("/api/state")).data.view.totalXp;
r = await A.post("/api/coach/chat", { message: "How am I doing on my progress?" });
check(r.status === 200 && /Level/.test(r.data.result.reply.content) && r.data.result.reply.content.length > 20, "Coach replies from real data");
check(r.data.view.totalXp === beforeChat && r.data.view.ledger.length >= 4, "Coach chat changes no XP or ledger");
check(/deterministic/.test(r.data.result.provider), `provider is ${r.data.result.provider}`);

// Settings + achievements journal.
r = await A.post("/api/profile", { weeklyXpTarget: 450, soundEnabled: false, animationIntensity: "full" });
check(r.status === 200 && r.data.view.profile.weeklyXpTarget === 450 && r.data.view.profile.animationIntensity === "full", "settings saved");
check((await A.post("/api/profile", { weeklyXpTarget: 999999 })).status === 400, "invalid weekly target refused");
r = await A.post("/api/profile", { timezone: "Europe/London" });
check(r.status === 200 && r.data.view.profile.timezone === "Europe/London", "timezone can change once");
r = await A.post("/api/profile", { timezone: "UTC" });
check(r.status === 429 && r.data.error.code === "TIMEZONE_COOLDOWN", "timezone hopping is locked for 7 days");
r = await A.post("/api/achievements/journal", { code: "first-quest", note: "First honest mark." });
check(r.status === 200 && r.data.view.journal["first-quest"].length === 1, "achievement journal note saved");
r = await A.post("/api/profile", { equippedTitle: "The One Who Began", pinned: ["first-quest", "proposals-1"] });
check(r.status === 200 && r.data.view.profile.equippedTitle === "The One Who Began", "earned title equipped");
check((await A.post("/api/profile", { equippedTitle: "The Living Legend" })).status === 400, "unearned title refused");

// Export.
const exp = await A.get("/api/account/export");
check(exp.status === 200 && exp.data.app === "The King's Path" && Array.isArray(exp.data.rawEvents) && exp.data.rawEvents.length > 5, "JSON export contains full event history");
check(!JSON.stringify(exp.data).includes(PASSWORD), "export never contains the password");

// User B isolation.
check((await B.post("/api/auth/register", { email: emailB, password: PASSWORD, displayName: "Second User", timezone: "UTC" })).status === 200, "register B");
r = await B.get("/api/state");
check(r.data.view.totalXp === 0 && r.data.view.ledger.length === 0 && r.data.view.activities.length === 0, "B sees none of A's records");
check((await B.post("/api/quests/accept", { questId: proposalQuestId })).status === 404, "B cannot accept A's quest");
check((await B.post("/api/quests/complete", { questId: proposalQuestId })).status === 404, "B cannot complete A's quest");
check((await B.post("/api/research/sessions", { investigationId: invId, minutes: 60 })).status === 404, "B cannot log against A's investigation");
r = await A.get("/api/state");
check(r.data.view.totalXp === beforeChat, "A's ledger untouched by B");

// Logout / login.
await A.post("/api/auth/logout");
check((await A.get("/api/state")).status === 401, "after logout the session is gone");
check((await A.post("/api/auth/login", { email: emailA, password: "WrongPass1" })).status === 401, "wrong password refused");
check((await A.post("/api/auth/login", { email: emailA, password: PASSWORD })).status === 200, "login works with right password");
r = await A.get("/api/state");
check(r.data.view.totalXp === beforeChat && r.data.view.profile.weeklyXpTarget === 450, "data persists across login");

// Account deletion (A) wipes everything.
const oldCookie = A.cookie;
check((await A.post("/api/account/delete", { email: emailA, password: PASSWORD, confirm: "NOPE" })).status === 400, "delete requires DELETE confirmation");
check((await A.post("/api/account/delete", { email: emailA, password: "WrongPass1", confirm: "DELETE" })).status === 401, "delete requires the right password");
r = await A.post("/api/account/delete", { email: emailA, password: PASSWORD, confirm: "DELETE" });
check(r.status === 200 && r.data.deleted === true, "account deleted");
check((await A.get("/api/state")).status === 401, "deleted account session is invalid");
const ghost = new Client();
ghost.cookie = oldCookie;
check((await ghost.get("/api/state")).status === 401, "old session cookie stops working after account deletion");
check((await ghost.get("/api/auth/me")).data.user === null, "old session cookie is not reported as a user");
check((await A.post("/api/auth/login", { email: emailA, password: PASSWORD })).status === 401, "deleted account cannot log in");
// Clean up B as well.
await B.post("/api/account/delete", { email: emailB, password: PASSWORD, confirm: "DELETE" });

console.log(`\nALL ${passed} API SMOKE CHECKS PASSED`);

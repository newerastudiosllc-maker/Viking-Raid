/* Firestore security rules tests for Viking Raid.
   Runs against the Firebase Firestore emulator. Start it with:
     npm run test:firebase
   (needs Java 11+ on PATH; see README). */
const fs = require("fs");
const {
  initializeTestEnvironment, assertSucceeds, assertFails,
} = require("@firebase/rules-unit-testing");
const {
  doc, getDoc, setDoc, updateDoc, deleteDoc,
} = require("firebase/firestore");

const HOST = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
const [host, port] = HOST.split(":");
const PROJECT = "demo-viking-raid";

let pass = 0, fail = 0;
function ok(name, cond) {
  if (cond) { pass++; console.log("  ✓ " + name); }
  else { fail++; console.log("  ✗ FAIL: " + name); }
}

function membersMap(n, prefix) {
  const m = {};
  for (let i = 1; i <= n; i++) m[(prefix || "u") + i] = { name: "Raider " + i, region: 0, level: i, week: "2026-06-08", raids: 1 };
  return m;
}

// Each allow/deny call is one counted assertion.
async function allow(name, promise) {
  try { await assertSucceeds(promise); ok("ALLOW: " + name, true); }
  catch (e) { ok("ALLOW: " + name, false); }
}
async function deny(name, promise) {
  try { await assertFails(promise); ok("DENY: " + name, true); }
  catch (e) { ok("DENY: " + name, false); }
}

(async function () {
  const rules = fs.readFileSync("firestore.rules", "utf8");
  console.log("\n== Firestore rules (emulator) ==");

  // The rules file and the README block must stay in step.
  const readme = fs.readFileSync("README.md", "utf8");
  const norm = (t) => t.replace(/\r/g, "").trim();
  ok("README contains the firestore.rules block", readme.indexOf(norm(rules)) >= 0);
  ok("rules cover saves, invites, invitePlayers, profiles and guilds",
    ["/saves/", "/invites/", "/invitePlayers/", "/profiles/", "/guilds/"].every((p) => rules.indexOf(p) >= 0));

  const testEnv = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { host: host, port: Number(port), rules: rules },
  });
  try {
    const alice = testEnv.authenticatedContext("alice").firestore();
    const bob = testEnv.authenticatedContext("bob").firestore();
    const carol = testEnv.authenticatedContext("carol").firestore();
    const anon = testEnv.unauthenticatedContext().firestore();

    // --- saves + invites: signed-in users only ---
    await allow("signed-in write to /saves", setDoc(doc(alice, "saves/s1"), { state: "{}", version: "1.10.0" }));
    await allow("signed-in read of /saves", getDoc(doc(bob, "saves/s1")));
    await deny("signed-out read of /saves", getDoc(doc(anon, "saves/s1")));
    await deny("signed-out write to /saves", setDoc(doc(anon, "saves/s2"), { state: "{}" }));

    // --- invites: own entry only, owner set once, owner-only paid claims ---
    await allow("invite create with own entry only", setDoc(doc(bob, "invites/ibob"), { entries: { bob: 1 } }));
    await deny("invite create with another player's entry", setDoc(doc(bob, "invites/ibad"), { entries: { alice: 1 } }));
    await deny("invite create with two entries", setDoc(doc(bob, "invites/itwo"), { entries: { bob: 1, alice: 1 } }));
    await deny("invite create with extra fields", setDoc(doc(bob, "invites/iextra"), { entries: { bob: 1 }, owner: "bob" }));
    await allow("invite owner create without entries", setDoc(doc(alice, "invites/ialice"), { owner: "alice" }));
    await deny("invite create with another player as owner", setDoc(doc(alice, "invites/iowner"), { owner: "bob" }));
    await allow("signed-in read of /invites", getDoc(doc(alice, "invites/ibob")));
    await deny("signed-out read of /invites", getDoc(doc(anon, "invites/ibob")));
    await deny("signed-out invite create", setDoc(doc(anon, "invites/ianon"), { entries: { alice: 1 } }));

    // Any signed-in player may add only its own entry.
    await allow("bob adds own entry to alice's invite", updateDoc(doc(bob, "invites/ialice"), { "entries.bob": 2 }));
    await allow("carol adds own entry to alice's invite", updateDoc(doc(carol, "invites/ialice"), { "entries.carol": 3 }));
    await deny("bob cannot add carol's entry", updateDoc(doc(bob, "invites/ialice"), { "entries.carol": 9 }));
    await deny("bob cannot change own and carol's entries together", updateDoc(doc(bob, "invites/ialice"), { "entries.bob": 4, "entries.carol": 9 }));
    await deny("carol cannot overwrite bob's entry", updateDoc(doc(carol, "invites/ialice"), { "entries.bob": 9 }));

    // Owner is set once and cannot be changed or removed.
    await allow("first player sets owner on an invite without owner", updateDoc(doc(alice, "invites/ibob"), { owner: "alice" }));
    await deny("another player cannot change the owner once set", updateDoc(doc(bob, "invites/ibob"), { owner: "bob" }));
    await deny("owner cannot change owner to someone else", updateDoc(doc(alice, "invites/ibob"), { owner: "bob" }));
    await deny("owner cannot remove the owner", updateDoc(doc(alice, "invites/ibob"), { owner: "" }));
    await deny("another player cannot take over alice's owned invite", updateDoc(doc(bob, "invites/ialice"), { owner: "bob" }));

    // Only the owner can mark friends paid (change claimed).
    await allow("owner marks a friend paid", updateDoc(doc(alice, "invites/ialice"), { "claimed.bob": true }));
    await allow("owner marks a second friend paid", updateDoc(doc(alice, "invites/ialice"), { "claimed.carol": true }));
    await deny("non-owner cannot mark a friend paid", updateDoc(doc(bob, "invites/ialice"), { "claimed.alice": true }));
    await deny("non-owner cannot unmark a paid friend", updateDoc(doc(bob, "invites/ialice"), { "claimed.bob": false }));
    await deny("invitee cannot mark itself paid", updateDoc(doc(bob, "invites/ibob"), { "claimed.bob": true }));
    await deny("non-owner cannot change owner and claimed together", updateDoc(doc(carol, "invites/ialice"), { owner: "carol", "claimed.carol": true }));
    await deny("owner cannot add a second owner field change with claimed", updateDoc(doc(alice, "invites/ialice"), { owner: "bob", "claimed.bob": true }));

    // No other fields, no deleting, no signed-out updates.
    await deny("signed-in player cannot add an unknown field to an invite", updateDoc(doc(bob, "invites/ialice"), { hacked: true }));
    await deny("owner cannot edit another player's entry", updateDoc(doc(alice, "invites/ialice"), { "entries.bob": 9 }));
    await deny("delete an invite", deleteDoc(doc(alice, "invites/ialice")));
    await deny("signed-out invite update", updateDoc(doc(anon, "invites/ibob"), { "entries.anon": 1 }));

    // --- invitePlayers: read + create own record only ---
    await allow("create own /invitePlayers record", setDoc(doc(alice, "invitePlayers/alice"), { code: "ABCD-2345-EFGH-6789" }));
    await allow("read own /invitePlayers record", getDoc(doc(alice, "invitePlayers/alice")));
    await deny("read another player's /invitePlayers record", getDoc(doc(bob, "invitePlayers/alice")));
    await deny("create another player's /invitePlayers record", setDoc(doc(alice, "invitePlayers/bob"), { code: "ABCD-2345-EFGH-6789" }));
    await deny("update own /invitePlayers record", setDoc(doc(alice, "invitePlayers/alice"), { code: "WXYZ-2345-EFGH-6789" }));
    await deny("delete own /invitePlayers record", deleteDoc(doc(alice, "invitePlayers/alice")));

    // --- profiles: public read, write own only ---
    await allow("write own /profiles record", setDoc(doc(alice, "profiles/alice"), { name: "Raider LICE", region: 3, level: 17 }));
    await allow("signed-in read of another /profiles record", getDoc(doc(bob, "profiles/alice")));
    await deny("signed-out read of /profiles", getDoc(doc(anon, "profiles/alice")));
    await deny("write another player's /profiles record", setDoc(doc(alice, "profiles/bob"), { name: "Raider BOB", region: 0, level: 1 }));
    await deny("overwrite another /profiles record as that player", setDoc(doc(bob, "profiles/alice"), { name: "Raider BOB" }));
    await allow("update own /profiles record", setDoc(doc(alice, "profiles/alice"), { name: "Raider LICE", region: 4, level: 20 }, { merge: true }));

    // --- guilds: create ---
    const guild = {
      code: "GULD-2345-ABCD-6789", name: "Longship 6789", owner: "alice",
      members: {}, claims: {},
    };
    await allow("create guild with own uid as owner", setDoc(doc(alice, "guilds/g1"), guild));
    await deny("create guild with another uid as owner", setDoc(doc(alice, "guilds/g-owner"), Object.assign({}, guild, { owner: "bob" })));
    await deny("signed-out guild create", setDoc(doc(anon, "guilds/g-anon"), guild));
    await allow("create guild with 12 members", setDoc(doc(alice, "guilds/g12"), Object.assign({}, guild, { members: membersMap(12) })));
    await deny("create guild with 13 members", setDoc(doc(alice, "guilds/g13"), Object.assign({}, guild, { members: membersMap(13) })));

    // --- guilds: read ---
    await allow("signed-in read of a guild", getDoc(doc(bob, "guilds/g1")));
    await deny("signed-out read of a guild", getDoc(doc(anon, "guilds/g1")));

    // --- guilds: each member writes only its own member entry and claim ---
    const ref = doc(alice, "guilds/g1");
    await allow("alice writes own member entry", updateDoc(ref, { "members.alice": { name: "Raider LICE", region: 3, level: 17, week: "2026-06-08", raids: 12 } }));
    await allow("bob writes own member entry", updateDoc(doc(bob, "guilds/g1"), { "members.bob": { name: "Raider BOB", region: 1, level: 9, week: "2026-06-08", raids: 8 } }));
    await deny("alice overwrites bob's member entry", updateDoc(ref, { "members.bob": { name: "Hacked", region: 9, level: 99, week: "2026-06-08", raids: 999 } }));
    await allow("alice claims chest for self", updateDoc(ref, { "claims.alice": "2026-06-08" }));
    await deny("bob changes alice's claim", updateDoc(doc(bob, "guilds/g1"), { "claims.alice": "2026-06-15" }));
    await deny("bob changes own and alice's claim together", updateDoc(doc(bob, "guilds/g1"), { "claims.bob": "2026-06-08", "claims.alice": "2026-06-15" }));
    await allow("bob claims chest for self", updateDoc(doc(bob, "guilds/g1"), { "claims.bob": "2026-06-08" }));

    // Members and claims changes together: only own uid in both.
    await allow("alice updates own entry and own claim together", updateDoc(ref, {
      "members.alice": { name: "Raider LICE", region: 3, level: 17, week: "2026-06-08", raids: 30 },
      "claims.alice": "2026-06-15",
    }));
    await deny("alice updates own entry and bob's entry together", updateDoc(ref, {
      "members.alice": { name: "Raider LICE", region: 3, level: 17, week: "2026-06-08", raids: 31 },
      "members.bob": { name: "Raider BOB", region: 1, level: 9, week: "2026-06-08", raids: 99 },
    }));

    // Owner stays fixed; member count stays capped on update.
    await deny("change guild owner", updateDoc(ref, { owner: "bob", "claims.alice": "2026-06-22" }));
    await deny("update adds a 13th member", updateDoc(doc(alice, "guilds/g12"), {
      "members.alice": { name: "Raider LICE", region: 3, level: 17, week: "2026-06-08", raids: 1 },
    }));

    // No deleting guilds, no writes from signed-out users.
    await deny("delete a guild", deleteDoc(ref));
    await deny("signed-out guild update", updateDoc(doc(anon, "guilds/g1"), { "claims.anon": "2026-06-08" }));
  } finally {
    await testEnv.cleanup();
  }

  console.log("\n========================================");
  console.log("RULES RESULT: " + pass + " passed, " + fail + " failed");
  console.log("========================================\n");
  process.exit(fail ? 1 : 0);
})().catch(function (e) {
  console.error("Rules test run failed:", (e && e.stack) || e);
  process.exit(1);
});

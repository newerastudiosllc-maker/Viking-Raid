/* Live friends list and Guild Longship tests against the Firebase emulators.
   Runs the real js/cloud.js for several players in worker processes, each
   with its own anonymous auth user. Start with: npm run test:firebase */
const { spawn } = require("child_process");
const path = require("path");
const readline = require("readline");
const crypto = require("crypto");

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log("  ✓ " + name); }
  else { fail++; console.log("  ✗ FAIL: " + name + (extra ? " :: " + extra : "")); }
}
function raiderName(uid) {
  const id = String(uid || "").replace(/[^A-Za-z0-9]/g, "");
  return "Raider " + (id.slice(-4).toUpperCase() || "????");
}
function makeCode() {
  const raw = ("RV" + Date.now().toString(36) + crypto.randomBytes(4).toString("hex")).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
  return raw.replace(/(.{4})/g, "$1-").replace(/-$/, "");
}

function startWorker() {
  const p = spawn(process.execPath, [path.join(__dirname, "test_cloud_live_worker.js")], {
    stdio: ["pipe", "pipe", "pipe"],
  });
  let seq = 0;
  const pending = new Map();
  let err = "";
  p.stderr.on("data", (d) => { err += String(d); });
  readline.createInterface({ input: p.stdout }).on("line", (line) => {
    let m;
    try { m = JSON.parse(line); } catch (e) { return; }
    const wait = pending.get(m.id);
    if (!wait) return;
    pending.delete(m.id);
    if (m.ok) wait.resolve(m.result);
    else wait.reject(new Error(m.error || "worker error"));
  });
  p.on("exit", (code) => {
    for (const w of pending.values()) w.reject(new Error("worker exited " + code + ": " + err));
    pending.clear();
  });
  return {
    call(action, args) {
      return new Promise((resolve, reject) => {
        const id = ++seq;
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error("worker timeout on " + action + ": " + err));
        }, 20000);
        pending.set(id, {
          resolve: (v) => { clearTimeout(timer); resolve(v); },
          reject: (e) => { clearTimeout(timer); reject(e); },
        });
        p.stdin.write(JSON.stringify({ id: id, action: action, args: args || {} }) + "\n");
      });
    },
    stop() { try { p.kill(); } catch (e) {} },
    stderr() { return err; },
  };
}
async function callError(fn) {
  try { await fn(); return null; } catch (e) { return (e && e.message) || String(e); }
}

(async function () {
  console.log("\n== Live friends list and guild calls (emulator) ==");
  const codeA = makeCode();
  const codeB = makeCode();
  const workers = [];
  const player = function () { const w = startWorker(); workers.push(w); return w; };
  try {
    const A1 = player(); // first device of player A (inviter)
    const A2 = player(); // second device on the same save/code
    const B = player();  // invited friend

    // --- Friends: profiles + invite owner ---
    const a1 = await A1.call("setup", { code: codeA, region: 3, level: 17 });
    const a1Friends0 = await A1.call("syncFriends");
    ok("player A device 1 syncs an empty friends list first", Array.isArray(a1Friends0) && a1Friends0.length === 0);

    const a2 = await A2.call("setup", { code: codeA, region: 3, level: 17 });
    const a2Friends0 = await A2.call("syncFriends");
    ok("player A device 2 is a different anonymous user", !!a2.uid && a2.uid !== a1.uid && Array.isArray(a2Friends0) && a2Friends0.length === 0);

    const b = await B.call("setup", { code: codeB, invitedBy: codeA, region: 1, level: 9 });
    const bUid = await B.call("sendInvite", { code: codeA });
    ok("player B enters A's invite code", bUid === b.uid);

    const bFriends = await B.call("syncFriends");
    ok("B sees the owner of A's invite code as the only friend", bFriends.length === 1 && bFriends[0].uid === a1.uid, JSON.stringify(bFriends));
    ok("friend profile has generated name, region, level and time",
      bFriends.length === 1 && bFriends[0].name === raiderName(a1.uid) && bFriends[0].region === 3 && bFriends[0].level === 17 && bFriends[0].at > 0,
      JSON.stringify(bFriends));
    ok("second device did not take the invite owner spot", bFriends.length === 1 && bFriends[0].uid !== a2.uid);
    const bFriendsAgain = await B.call("syncFriends");
    ok("owner stays on the first device after a second sync", bFriendsAgain.length === 1 && bFriendsAgain[0].uid === a1.uid);

    const a1Friends = await A1.call("syncFriends");
    ok("A device 1 sees B from its invite entries", a1Friends.length === 1 && a1Friends[0].uid === b.uid, JSON.stringify(a1Friends));
    ok("A sees B's profile region and level", a1Friends.length === 1 && a1Friends[0].name === raiderName(b.uid) && a1Friends[0].region === 1 && a1Friends[0].level === 9 && a1Friends[0].at > 0);

    const a2Friends = await A2.call("syncFriends");
    ok("A device 2 also sees B and not itself", a2Friends.length === 1 && a2Friends[0].uid === b.uid);

    // Profile refresh: B moves deeper and levels up.
    await B.call("setup", { code: codeB, invitedBy: codeA, region: 2, level: 11 });
    const bFriends2 = await B.call("syncFriends");
    ok("B's own profile updates on sync", bFriends2.length === 1 && bFriends2[0].region === 3 && bFriends2[0].level === 17);
    const a1Friends2 = await A1.call("syncFriends");
    ok("A sees B's updated region and level", a1Friends2.length === 1 && a1Friends2[0].region === 2 && a1Friends2[0].level === 11, JSON.stringify(a1Friends2));

    // --- Guild Longship ---
    const g = await A1.call("createGuild");
    ok("A creates a Longship with a code and name", !!g && /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(g.code) && g.name === "Longship " + g.code.slice(-4), JSON.stringify(g));

    const foundA = await A1.call("findGuild", { code: g.code });
    const foundB = await B.call("findGuild", { code: g.code });
    ok("owner finds the Longship", foundA.found === true && foundA.name === g.name && foundA.code === g.code);
    ok("another player finds the Longship", foundB.found === true && foundB.name === g.name);
    const missing = await A1.call("findGuild", { code: makeCode() });
    ok("unknown Longship code reports not found", missing.found === false);

    const badCode = await callError(() => A1.call("findGuild", { code: "BAD" }));
    ok("bad Longship code is rejected", badCode === "bad-code", badCode);

    let syncA = await A1.call("syncGuild", { guildCode: g.code, cleared: 10 });
    ok("A's first guild sync writes one member and 10 clears", syncA.total === 10 && syncA.members.length === 1 && syncA.members[0].raids === 10 && syncA.goal === 50 && syncA.claimed === false && syncA.week === (await A1.call("week")), JSON.stringify(syncA));

    let syncB = await B.call("syncGuild", { guildCode: g.code, cleared: 5 });
    ok("B joins the same Longship and adds 5 clears", syncB.total === 15 && syncB.members.length === 2 && syncB.goal === 50, JSON.stringify(syncB));
    const memberB = syncB.members.find((m) => m.raids === 5);
    ok("guild member entry carries name, region and level", !!memberB && memberB.name === raiderName(b.uid) && memberB.region === 2 && memberB.level === 11, JSON.stringify(syncB.members));

    const week = await A1.call("week");
    const earlyClaim = await A1.call("claimGuildChest", { code: g.code, week: week });
    ok("crew chest is refused before the weekly goal", earlyClaim === false);

    syncA = await A1.call("syncGuild", { guildCode: g.code, cleared: 30 });
    ok("A updates its own clears without touching B", syncA.total === 35 && syncA.members.length === 2, JSON.stringify(syncA));
    syncB = await B.call("syncGuild", { guildCode: g.code, cleared: 20 });
    ok("crew reaches the 50-village weekly goal", syncB.total === 50 && syncB.members.length === 2, JSON.stringify(syncB));
    await A1.call("syncGuild", { guildCode: g.code, cleared: 30 });

    const claimA1 = await A1.call("claimGuildChest", { code: g.code, week: week });
    const claimA2 = await A1.call("claimGuildChest", { code: g.code, week: week });
    ok("A claims the crew chest once", claimA1 === true && claimA2 === false);
    syncA = await A1.call("syncGuild", { guildCode: g.code, cleared: 30 });
    ok("A's guild status reports the chest claimed", syncA.claimed === true);

    const syncBPre = await B.call("syncGuild", { guildCode: g.code, cleared: 20 });
    ok("B's chest is still open after A claimed", syncBPre.claimed === false);
    const claimB1 = await B.call("claimGuildChest", { code: g.code, week: week });
    const claimB2 = await B.call("claimGuildChest", { code: g.code, week: week });
    ok("B claims the crew chest once", claimB1 === true && claimB2 === false);
    syncB = await B.call("syncGuild", { guildCode: g.code, cleared: 20 });
    ok("B's guild status reports the chest claimed", syncB.claimed === true);

    const nextWeek = await A1.call("week", { offsetDays: 7 });
    const claimNext = await A1.call("claimGuildChest", { code: g.code, week: nextWeek });
    ok("next week starts with an empty chest until new clears", typeof nextWeek === "string" && nextWeek !== week && claimNext === false);

    const ghost = await callError(() => B.call("syncGuild", { guildCode: makeCode(), cleared: 1 }));
    ok("syncing a missing Longship throws guild-not-found", ghost === "guild-not-found", ghost);
    const ghostClaim = await callError(() => B.call("claimGuildChest", { code: makeCode(), week: week }));
    ok("claiming a missing Longship throws guild-not-found", ghostClaim === "guild-not-found", ghostClaim);

    // ================================================================
    //  Invite claiming (atomic server claim + local reward + device lock)
    // ================================================================
    console.log("\n== Live invite claiming (emulator) ==");
    const cfg = await A1.call("config");
    const C = player();
    const D = player();
    const c = await C.call("setup", { code: makeCode(), region: 0, level: 4 });
    await C.call("sendInvite", { code: codeA });
    const d = await D.call("setup", { code: makeCode(), region: 0, level: 4 });
    await D.call("sendInvite", { code: codeA });
    const cUid = c.uid, dUid = d.uid;

    // Invitee flow: enter a friend code once, get the local reward, lock this device.
    const a1Before = await A1.call("state");
    const accepted = await A1.call("acceptInvite", { code: codeB.toLowerCase() });
    ok("entering a friend's code pays the local invite reward",
      !!accepted.reward && accepted.reward.gold > 0 && accepted.reward.runes === cfg.inviteRunes &&
      accepted.gold === a1Before.gold + accepted.reward.gold && accepted.runes === a1Before.runes + accepted.reward.runes,
      JSON.stringify(accepted));
    ok("entering a friend's code records the normalized friend code", accepted.invitedBy === codeB && accepted.used === true, JSON.stringify(accepted));
    const again = await A1.call("acceptInvite", { code: codeB });
    ok("one invite code per device (local lock)", again.blocked === "device-used", JSON.stringify(again));
    await A1.call("clearUsed");
    const reuseErr = await callError(() => A1.call("sendInvite", { code: codeA }));
    ok("same anonymous user cannot enter a second invite code (Firestore create-only record)", reuseErr === "invite-used", reuseErr);

    const skipClaim = await B.call("claimInvitesAndPay", { code: codeB, skip: [a1.uid], max: cfg.inviteMax });
    ok("skipIds leaves a friend unclaimed and unpaid", skipClaim.fresh.length === 0 && skipClaim.paid === null, JSON.stringify(skipClaim));

    // Two devices of player B race for the same invitee: one transaction wins.
    const B2 = player();
    await B2.call("setup", { code: codeB, region: 2, level: 11 });
    const race = await Promise.all([
      B.call("claimInvitesAndPay", { code: codeB, max: cfg.inviteMax }),
      B2.call("claimInvitesAndPay", { code: codeB, max: cfg.inviteMax }),
    ]);
    const winners = race.filter((r) => r.fresh.length === 1 && r.fresh[0] === a1.uid);
    const losers = race.filter((r) => r.fresh.length === 0 && r.paid === null);
    ok("two devices claiming at once pay the inviter for exactly one friend", winners.length === 1 && losers.length === 1, JSON.stringify(race.map((r) => r.fresh)));
    ok("the winning claim pays one friend reward", !!winners[0] && winners[0].paid.count === 1 && winners[0].paid.gold > 0 && winners[0].paid.runes === cfg.inviteRunes && winners[0].claimed.indexOf(a1.uid) >= 0, JSON.stringify(winners[0]));
    const bAfter = await B.call("claimInvitesAndPay", { code: codeB, max: cfg.inviteMax });
    const b2After = await B2.call("claimInvitesAndPay", { code: codeB, max: cfg.inviteMax });
    ok("both devices find no new invitee after the claim", bAfter.fresh.length === 0 && b2After.fresh.length === 0 && bAfter.paid === null && b2After.paid === null);

    // Player A has three invitees (B, C, D): cap 1 on A1, A2 gets nothing.
    const capA = await A1.call("claimInvitesAndPay", { code: codeA, max: 1 });
    const a2Before = await A2.call("state");
    const capA2 = await A2.call("claimInvitesAndPay", { code: codeA, max: 1 });
    const a2After = await A2.call("state");
    const capOneId = capA.fresh[0];
    ok("inviter claim picks one new friend within the cap", capA.fresh.length === 1 && [b.uid, cUid, dUid].indexOf(capOneId) >= 0 && capA.paid.count === 1 && capA.paid.gold > 0 && capA.paid.runes === cfg.inviteRunes, JSON.stringify(capA));
    ok("second device pays nothing when the cap is already met", capA2.fresh.length === 0 && capA2.paid === null && a2After.gold === a2Before.gold && a2After.runes === a2Before.runes, JSON.stringify(capA2));
    const nonOwnerClaim = await callError(() => A2.call("claimInvitesAndPay", { code: codeA, max: 10 }));
    ok("non-owner device cannot mark friends paid (rules deny)", !!nonOwnerClaim && /permission|PERMISSION_DENIED/i.test(nonOwnerClaim), nonOwnerClaim);
    const restA = await A1.call("claimInvitesAndPay", { code: codeA, max: 10 });
    const allClaimed = capA.claimed.concat(restA.fresh);
    ok("inviter claim takes the remaining friends once", restA.fresh.length === 2 && restA.paid.count === 2 && restA.paid.gold === capA.paid.gold * 2 && restA.paid.runes === cfg.inviteRunes * 2 && restA.claimed.length === 3, JSON.stringify(restA));
    ok("all three invitees are paid exactly once", [b.uid, cUid, dUid].every((id) => allClaimed.indexOf(id) >= 0) && new Set(allClaimed).size === 3);
    const noneLeft = await A1.call("claimInvitesAndPay", { code: codeA, max: 10 });
    const noneLeft2 = await A2.call("claimInvitesAndPay", { code: codeA, max: 10 });
    ok("no further invite rewards after all friends are claimed", noneLeft.fresh.length === 0 && noneLeft2.fresh.length === 0 && noneLeft.paid === null && noneLeft2.paid === null);

    // Invitee creates the invite document before the inviter has an owner
    // record or profile. The first claim must set the owner once and pay.
    const E = player();
    const F = player();
    await E.call("setup", { code: makeCode(), region: 2, level: 10 });
    const eState = await E.call("state");
    const codeE = eState.invite.code;
    const f = await F.call("setup", { code: makeCode(), region: 0, level: 3 });
    await F.call("sendInvite", { code: codeE });
    const eClaim = await E.call("claimInvitesAndPay", { code: codeE, max: cfg.inviteMax });
    ok("invitee-created invite doc gets its owner on first claim and pays one friend",
      eClaim.fresh.length === 1 && eClaim.fresh[0] === f.uid && eClaim.paid.count === 1 && eClaim.paid.gold > 0 && eClaim.paid.runes === cfg.inviteRunes && eClaim.claimed.indexOf(f.uid) >= 0,
      JSON.stringify(eClaim));

    // ================================================================
    //  Cloud save upload/download + multi-device sync
    // ================================================================
    console.log("\n== Live cloud save upload/download and multi-device sync (emulator) ==");
    const S1 = player();
    const S2 = player();
    const saveCode = makeCode();
    const now = Date.now();
    const boost48 = now + 48 * 3600 * 1000;
    const boost24 = now + 24 * 3600 * 1000;
    const boost12 = now + 12 * 3600 * 1000;

    await S1.call("setup", { code: makeCode(), region: 4, level: 22 });
    await S1.call("patch", {
      gold: 500, gems: 5, xp: 12,
      meta: { lastSaved: now - 5000 },
      purchases: { yieldsX3Until: boost48 },
      invite: { code: "KEEP-2345-ABCD-6789", invitedBy: "", claimed: ["u1"] },
      runeShop: { tap: 2 },
      seasonPass: { key: "s-test", xp: 40, claimed: [1], titleEarned: false, weeklyWeek: "2026-06-08" },
      collectionRewards: ["jarls_1"],
      friends: [{ uid: "u1", name: "Raider ONE", region: 1, level: 2, at: 100 }],
      guild: { code: "GULD-2345-ABCD-6789", name: "Longship 6789", week: "2026-06-08", cleared: 4, claimedWeek: "" },
    });
    const up1 = await S1.call("upload", { code: saveCode });
    ok("device 1 uploads a save and links to the sync code", up1.code === saveCode && up1.linked === saveCode, JSON.stringify(up1));

    await S2.call("setup", { code: makeCode(), region: 1, level: 5 });
    const linkBefore = await S2.call("linkState");
    ok("a fresh device starts unlinked", linkBefore.linked === false && linkBefore.code === "");
    const loaded1 = await S2.call("load", { code: saveCode });
    ok("device 2 loads the uploaded save with a server time", !!loaded1 && loaded1.code === saveCode && loaded1.updatedAt > 0, JSON.stringify(loaded1 && { code: loaded1.code, updatedAt: loaded1.updatedAt }));
    ok("loaded save keeps progress, boost, invite, shop, season, friends and guild",
      loaded1.state.gold === 500 && loaded1.state.gems === 5 && loaded1.state.level === 22 && loaded1.state.region === 4 &&
      loaded1.state.boostUntil === boost48 && loaded1.state.invite.code === "KEEP-2345-ABCD-6789" && loaded1.state.invite.claimed.indexOf("u1") >= 0 &&
      loaded1.state.runeShop.tap === 2 && loaded1.state.seasonPass.key === "s-test" && loaded1.state.seasonPass.xp === 40 && loaded1.state.seasonPass.claimed.indexOf(1) >= 0 &&
      loaded1.state.collectionRewards.indexOf("jarls_1") >= 0 && loaded1.state.friends.length === 1 && loaded1.state.friends[0].uid === "u1" &&
      loaded1.state.guild.code === "GULD-2345-ABCD-6789" && loaded1.state.guild.cleared === 4, JSON.stringify(loaded1.state));
    const linkedAfterLoad = await S2.call("linkState");
    ok("load is read-only and does not link the device", linkedAfterLoad.linked === false);

    const conn = await S2.call("connect", { code: saveCode });
    ok("connect finds the cloud save with the same progress", conn.found === true && conn.code === saveCode && conn.state.gold === 500 && conn.updatedAt === loaded1.updatedAt, JSON.stringify(conn && { found: conn.found, gold: conn.state && conn.state.gold }));
    const stillUnlinked = await S2.call("linkState");
    ok("connect is read-only and does not link the device", stillUnlinked.linked === false);
    const missingLoad = await S2.call("load", { code: makeCode() });
    const missingConn = await S2.call("connect", { code: makeCode() });
    ok("missing save loads as null and connects as not found", missingLoad === null && missingConn.found === false);
    const badLoad = await callError(() => S2.call("load", { code: "BAD" }));
    const badSave = await callError(() => S2.call("save", { code: "BAD" }));
    const badConn = await callError(() => S2.call("connect", { code: "BAD" }));
    ok("bad sync codes are rejected", badLoad === "bad-code" && badSave === "bad-code" && badConn === "bad-code", [badLoad, badSave, badConn].join(","));

    // Device 2 has its own local progress and paid time. Download merges them.
    await S2.call("patch", {
      gold: 111, gems: 7, xp: 3,
      meta: { lastSaved: now - 60000 },
      purchases: { yieldsX3Until: boost24 },
      invite: { invitedBy: "FRIE-ND12-3456-789A", claimed: [] },
      runeShop: { tap: 1 },
      seasonPass: { key: "s-old", xp: 5, claimed: [1], titleEarned: false, weeklyWeek: "" },
      collectionRewards: ["jarls_2"],
      friends: [{ uid: "u2", name: "Raider TWO", region: 2, level: 6, at: 200 }],
      guild: { code: "", name: "", week: "", cleared: 0, claimedWeek: "" },
    });
    const dl = await S2.call("downloadApply", { code: saveCode });
    const dls = dl.state;
    const friendIds = dls.friends.map((f) => f.uid).sort();
    const coll = dls.collectionRewards.slice().sort();
    ok("download applies the cloud save and links the device", dl.linked === saveCode && dl.code === saveCode && dls.gold === 500 && dls.level === 22 && dls.region === 4, JSON.stringify({ linked: dl.linked, gold: dls.gold }));
    ok("download keeps the later paid boost end time", dls.boostUntil === boost48, "boost=" + dls.boostUntil + " expected=" + boost48);
    ok("download keeps the higher gem balance", dls.gems === 7, "gems=" + dls.gems);
    ok("download keeps this device's entered friend code and the cloud invite code", dls.invite.code === "KEEP-2345-ABCD-6789" && dls.invite.invitedBy === "FRIE-ND12-3456-789A" && dls.invite.claimed.indexOf("u1") >= 0, JSON.stringify(dls.invite));
    ok("download unions collection rewards and friends", coll.join(",") === "jarls_1,jarls_2" && friendIds.join(",") === "u1,u2", JSON.stringify({ coll: coll, friendIds: friendIds }));
    ok("download keeps the higher Rune Shop perks, Season points and guild", dls.runeShop.tap === 2 && dls.seasonPass.key === "s-test" && dls.seasonPass.xp === 40 && dls.guild.code === "GULD-2345-ABCD-6789" && dls.guild.cleared === 4 && dls.meta.bestLevel >= 22, JSON.stringify({ tap: dls.runeShop.tap, sp: dls.seasonPass, guild: dls.guild, best: dls.meta.bestLevel }));

    // Device 2 plays on, then uploads. Cloud.save merges the old cloud copy into
    // the local state before writing, so protected data is never lost.
    await S2.call("patch", {
      gold: 900, gems: 9, level: 24,
      meta: { lastSaved: now - 1000 },
      purchases: { yieldsX3Until: boost12 },
      invite: { claimed: ["u2"] },
      runeShop: { tap: 3 },
      collectionRewards: ["jarls_2", "jarls_3"],
      friends: [{ uid: "u2", name: "Raider TWO", region: 2, level: 6, at: 200 }, { uid: "u3", name: "Raider THR", region: 5, level: 9, at: 300 }],
      guild: { code: "GULD-2345-ABCD-6789", name: "Longship 6789", week: "2026-06-08", cleared: 9, claimedWeek: "" },
    });
    const up2 = await S2.call("upload", { code: saveCode });
    const s2Merged = await S2.call("state");
    const s2Friends = s2Merged.friends.map((f) => f.uid).sort();
    const s2Coll = s2Merged.collectionRewards.slice().sort();
    ok("device 2 upload keeps the sync code linked", up2.code === saveCode && up2.linked === saveCode);
    ok("upload keeps the later cloud boost over a shorter local boost", s2Merged.boostUntil === boost48, "boost=" + s2Merged.boostUntil + " expected=" + boost48);
    ok("upload keeps cloud claim history and adds local claims", s2Merged.invite.claimed.indexOf("u1") >= 0 && s2Merged.invite.claimed.indexOf("u2") >= 0 && s2Merged.invite.code === "KEEP-2345-ABCD-6789", JSON.stringify(s2Merged.invite));
    ok("upload unions collection rewards and friends before writing", s2Coll.join(",") === "jarls_1,jarls_2,jarls_3" && s2Friends.join(",") === "u1,u2,u3", JSON.stringify({ coll: s2Coll, friends: s2Friends }));
    ok("upload takes the max guild clears for the same week and the max Rune Shop perks", s2Merged.guild.cleared === 9 && s2Merged.runeShop.tap === 3 && s2Merged.seasonPass.xp === 40, JSON.stringify({ guild: s2Merged.guild, tap: s2Merged.runeShop.tap, sp: s2Merged.seasonPass }));

    // Device 1 sees the newer cloud save and can download it.
    const loaded2 = await S1.call("load", { code: saveCode });
    const l2 = loaded2.state;
    ok("device 1 loads device 2's updated save", l2.gold === 900 && l2.gems === 9 && l2.level === 24 && l2.boostUntil === boost48 && l2.guild.cleared === 9 && l2.runeShop.tap === 3, JSON.stringify({ gold: l2.gold, gems: l2.gems, level: l2.level, boost: l2.boostUntil, guild: l2.guild.cleared, tap: l2.runeShop.tap }));
    const l2Friends = l2.friends.map((f) => f.uid).sort();
    const l2Coll = l2.collectionRewards.slice().sort();
    ok("device 1 sees merged friends, claims and collection rewards", l2Friends.join(",") === "u1,u2,u3" && l2Coll.join(",") === "jarls_1,jarls_2,jarls_3" && l2.invite.claimed.indexOf("u1") >= 0 && l2.invite.claimed.indexOf("u2") >= 0 && l2.invite.invitedBy === "FRIE-ND12-3456-789A", JSON.stringify({ friends: l2Friends, coll: l2Coll, invite: l2.invite }));

    const newer = await S1.call("checkNewer");
    ok("device 1 sees the newer cloud save and sets the auto-upload guard", newer.remoteNewer === true && !!newer.remote && newer.remote.state.gold === 900, JSON.stringify({ remoteNewer: newer.remoteNewer, gold: newer.remote && newer.remote.state.gold }));
    await S1.call("patch", { meta: { lastSaved: Date.now() + 120000 } });
    const notNewer = await S1.call("checkNewer");
    ok("a newer local save clears the auto-upload guard", notNewer.remoteNewer === false && notNewer.remote === null);
    const applied = await S1.call("downloadApply", { code: saveCode });
    ok("device 1 applies the newer cloud save", applied.state.gold === 900 && applied.state.gems === 9 && applied.linked === saveCode, JSON.stringify({ gold: applied.state.gold, gems: applied.state.gems, linked: applied.linked }));

    const cleared = await S2.call("clearCode");
    const unlinked = await S2.call("linkState");
    ok("clearing the sync code unlinks the device", cleared === "" && unlinked.linked === false);
  } finally {
    workers.forEach((w) => w.stop());
  }

  console.log("\n========================================");
  console.log("LIVE RESULT: " + pass + " passed, " + fail + " failed");
  console.log("========================================\n");
  process.exit(fail ? 1 : 0);
})().catch(function (e) {
  console.error("Live cloud test failed:", (e && e.stack) || e);
  process.exit(1);
});

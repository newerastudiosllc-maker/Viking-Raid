/* One emulator player for test_cloud_live.js.
   Runs the real js/cloud.js (and local State/Sys for reward helpers) against
   the Firebase emulators, with its own anonymous auth user. Reads one JSON
   request per line on stdin and answers one JSON line on stdout. */
global.window = global;
global.navigator = {};
const _store = {};
global.localStorage = {
  getItem: (k) => (k in _store ? _store[k] : null),
  setItem: (k, v) => { _store[k] = String(v); },
  removeItem: (k) => { delete _store[k]; },
};
const fs = require("fs");
const vm = require("vm");
const readline = require("readline");

const host = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || "127.0.0.1:9099";
const [fsHost, fsPort] = host.split(":");
const [auHost, auPort] = authHost.split(":");

["js/config.js", "js/roster.js", "js/data.js", "js/state.js", "js/systems.js", "js/cloud.js"].forEach(function (f) {
  vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f });
});

function snap(st) {
  const m = st.meta || {};
  const sp = st.seasonPass || {};
  return {
    gold: st.gold, gems: st.gems || 0, level: st.level, region: st.region, xp: st.xp,
    runes: st.loot.runes, totalRunes: st.loot.totalRunes,
    goldEarned: st.totals.goldEarned,
    boostUntil: st.purchases.yieldsX3Until,
    invite: {
      code: st.invite.code || "",
      invitedBy: st.invite.invitedBy || "",
      claimed: (st.invite.claimed || []).slice(),
    },
    meta: { saveVersion: m.saveVersion, bestLevel: m.bestLevel, lastSaved: m.lastSaved },
    friends: (st.friends || []).map(function (f) { return { uid: f.uid, region: f.region, level: f.level, at: f.at }; }),
    guild: st.guild ? {
      code: st.guild.code || "", name: st.guild.name || "", week: st.guild.week || "",
      cleared: st.guild.cleared || 0, claimedWeek: st.guild.claimedWeek || "",
    } : null,
    runeShop: Object.assign({}, st.runeShop || {}),
    seasonPass: { key: sp.key || "", xp: sp.xp || 0, claimed: (sp.claimed || []).slice() },
    collectionRewards: (st.collectionRewards || []).slice(),
  };
}

(async function () {
  const appMod = await import("firebase/app");
  const authMod = await import("firebase/auth");
  const fsMod = await import("firebase/firestore");
  global.VR_CLOUD_SDK = { app: appMod, auth: authMod, firestore: fsMod };
  global.VR_CLOUD_CONFIG = {
    apiKey: "demo-key",
    projectId: "demo-viking-raid",
    appId: "1:demo:web:demo",
    emulator: {
      host: fsHost,
      firestorePort: Number(fsPort),
      authPort: Number(auPort),
    },
  };

  let state = State.defaults();
  state.settings.haptics = false;

  async function uid() {
    return await Cloud.currentUid();
  }

  function patchState(a) {
    Object.keys(a || {}).forEach(function (k) {
      const v = a[k];
      if (v && typeof v === "object" && !Array.isArray(v) && state[k] && typeof state[k] === "object" && !Array.isArray(state[k])) {
        Object.assign(state[k], v);
      } else {
        state[k] = v;
      }
    });
  }

  async function handle(msg) {
    const a = msg.args || {};
    switch (msg.action) {
      case "setup": {
        State.clearInviteUsed();
        state = State.defaults();
        state.settings.haptics = false;
        state.region = Number(a.region) || 0;
        state.level = Number(a.level) || 1;
        state.meta.bestLevel = state.level;
        state.invite.code = a.code || "";
        state.invite.invitedBy = a.invitedBy || "";
        if (a.guild) state.guild = Object.assign(State.defaults().guild, a.guild);
        Sys.init(state);
        return { uid: await uid() };
      }
      case "uid":
        return await uid();
      case "week":
        return State.weekKey(a.offsetDays ? Date.now() + a.offsetDays * 86400000 : undefined);
      case "config":
        return {
          inviteRunes: CONFIG.INVITE_REWARD_RUNES,
          inviteMax: CONFIG.INVITE_MAX_REWARDS,
          guildGoal: CONFIG.GUILD_WEEKLY_GOAL,
        };
      case "patch":
        patchState(a);
        return snap(state);
      case "state":
        return snap(state);
      case "syncFriends":
        return await Cloud.syncFriends(state);
      case "sendInvite":
        return await Cloud.sendInvite(a.code);
      case "clearUsed":
        State.clearInviteUsed();
        return State.inviteUsed();
      // Mirrors UI.inviteClaim: write the invite, pay locally, lock the device.
      case "acceptInvite": {
        if (State.inviteUsed()) return { blocked: "device-used" };
        if (!Sys.canClaimInvite()) return { blocked: "save-used" };
        const code = Cloud.normalizeCode(a.code);
        if (!code) return { blocked: "bad-code" };
        if (code === state.invite.code) return { blocked: "own-code" };
        await Cloud.sendInvite(code);
        const r = Sys.claimInviteReward(code);
        if (!r) return { blocked: "no-reward" };
        State.markInviteUsed(code);
        return {
          reward: r, invitedBy: state.invite.invitedBy, used: State.inviteUsed(),
          gold: state.gold, runes: state.loot.runes,
        };
      }
      // Raw server claim (no local reward), for skip/cap checks.
      case "claimInvites":
        return await Cloud.claimInvites(a.code, a.skip || [], a.max != null ? a.max : 0);
      // Mirrors UI.checkInvites: atomic server claim, then pay and record locally.
      case "claimInvitesAndPay": {
        const code = Cloud.normalizeCode(a.code || state.invite.code);
        const paid = (state.invite.claimed || []).slice();
        const skip = paid.concat(a.skip || []);
        const cap = a.max != null ? a.max : (CONFIG.INVITE_MAX_REWARDS || 0);
        const fresh = await Cloud.claimInvites(code, skip, cap);
        if (!Array.isArray(fresh) || !fresh.length) return { fresh: [], paid: null, claimed: paid.slice(), gold: state.gold, runes: state.loot.runes };
        const r = Sys.claimInviteRewards(fresh.length);
        if (!r) return { fresh: fresh, paid: null, claimed: paid.slice(), gold: state.gold, runes: state.loot.runes };
        fresh.forEach(function (id) { if (state.invite.claimed.indexOf(id) < 0) state.invite.claimed.push(id); });
        if (state.invite.claimed.length > 100) state.invite.claimed = state.invite.claimed.slice(-100);
        return { fresh: fresh, paid: r, claimed: state.invite.claimed.slice(), gold: state.gold, runes: state.loot.runes };
      }
      // Cloud save upload/download and multi-device sync.
      case "save":
        return { code: await Cloud.save(state, a.code) };
      case "upload": {
        let code = a.code || Cloud.getCode();
        if (!code) code = Cloud.generateCode();
        const savedCode = await Cloud.save(state, code);
        Cloud.setCode(savedCode);
        return { code: savedCode, linked: Cloud.getCode() };
      }
      case "load": {
        const r = await Cloud.load(a.code);
        return r ? { code: r.code, updatedAt: r.updatedAt, state: snap(r.state) } : null;
      }
      case "connect": {
        const r = await Cloud.connect(a.code);
        return r.found ? { found: true, code: r.code, updatedAt: r.updatedAt, state: snap(r.state) } : { found: false, code: r.code };
      }
      // Mirrors UI.cloudApplySave: merge the download, keep later paid time/gems,
      // then link this device to the save code.
      case "downloadApply": {
        const r = await Cloud.load(a.code);
        if (!r) return null;
        state = State.mergePurchases(state, r.state);
        Sys.init(state);
        Cloud.setCode(r.code);
        return { code: r.code, updatedAt: r.updatedAt, linked: Cloud.getCode(), state: snap(state) };
      }
      case "setCode":
        return Cloud.setCode(a.code);
      case "clearCode":
        Cloud.clearCode();
        return Cloud.getCode();
      case "linkState":
        return { linked: Cloud.isLinked(), code: Cloud.getCode(), remoteNewer: !!Cloud.remoteNewer };
      case "checkNewer": {
        const r = await Cloud.checkNewer(state);
        return {
          remoteNewer: !!Cloud.remoteNewer,
          remote: r ? { updatedAt: r.updatedAt, state: snap(r.state) } : null,
        };
      }
      case "createGuild": {
        const g = await Cloud.createGuild();
        state.guild = { code: g.code, name: g.name, week: State.weekKey(), cleared: 0, claimedWeek: "" };
        return g;
      }
      case "findGuild":
        return await Cloud.findGuild(a.code);
      case "syncGuild": {
        if (a.guildCode) state.guild.code = a.guildCode;
        if (a.cleared != null) state.guild.cleared = Number(a.cleared);
        if (a.region != null) state.region = Number(a.region);
        if (a.level != null) state.level = Number(a.level);
        return await Cloud.syncGuild(state);
      }
      case "claimGuildChest":
        return await Cloud.claimGuildChest(a.code, a.week);
      default:
        throw new Error("unknown action " + msg.action);
    }
  }

  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  rl.on("line", async function (line) {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch (e) { return; }
    try {
      const result = await handle(msg);
      process.stdout.write(JSON.stringify({ id: msg.id, ok: true, result: result }) + "\n");
    } catch (e) {
      process.stdout.write(JSON.stringify({ id: msg.id, ok: false, error: (e && e.message) || String(e) }) + "\n");
    }
  });
})().catch(function (e) {
  process.stderr.write("worker failed: " + ((e && e.stack) || e) + "\n");
  process.exit(1);
});

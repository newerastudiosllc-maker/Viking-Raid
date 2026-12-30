/* ============================================================
   VIKING RAID — config.js
   Central balance constants & formula helpers.
   Tune numbers here; everything else derives from these.
   New Era Studios LLC
   ============================================================ */
(function (global) {
  "use strict";

  const CONFIG = {
    // --- Build / meta -------------------------------------------------
    VERSION: "1.2.0",
    SAVE_KEY: "vikingraid.save.v1",
    SAVE_INTERVAL_MS: 15000,        // autosave cadence
    AUTOSAVE_DIRTY: true,

    // --- Loop timing --------------------------------------------------
    TICK_HZ: 20,                     // simulation ticks per second
    RENDER_HZ: 60,                   // target render fps
    OFFLINE_CAP_HOURS: 8,            // base offline progress cap (boon extends it)
    OFFLINE_EFFICIENCY: 0.45,        // crew fights at 45% strength while away

    // --- Returning-player catch-up -----------------------------------
    WELCOME_BACK_MIN_HOURS: 24,      // away at least this long grants a boost
    WELCOME_BACK_BOOST_MIN: 30,      // welcome-back boost length
    WELCOME_BACK_BONUS: 0.5,         // +50% gold and XP while active

    // --- Region / raid structure -------------------------------------
    VILLAGES_PER_REGION: 10,         // last one of each region is the Boss Lair
    BOSS_INDEX: 9,                   // 0-based index of the boss within a region

    // --- Village HP / reward scaling ---------------------------------
    VILLAGE_BASE_HP: 280,
    VILLAGE_HP_REGION_GROWTH: 2.6,   // HP multiplier gained per region tier
    VILLAGE_FIRST_REGION_HP_MULT: 0.35, // shorter first shore before the climb starts
    // Extra HP for the opening region tiers (0-based index = Region 1-6); later regions use 1.
    // Regions 2-3 get x1.7 and Regions 4-6 get x2.25 so the early climb is not trivial.
    VILLAGE_EARLY_HP_MULT: [1, 1.7, 1.7, 2.25, 2.25, 2.25],
    VILLAGE_HP_PER_INDEX: 0.2,       // additive growth as you clear a region
    BOSS_HP_MULT: 12.0,

    VILLAGE_BASE_GOLD: 7,
    VILLAGE_GOLD_GROWTH: 1.52,
    VILLAGE_BASE_XP: 6,
    VILLAGE_XP_GROWTH: 1.5,

    // --- Enemy counter-attack ("defense") draining the longship ------
    VILLAGE_BASE_DPS: 0.55,
    VILLAGE_DPS_GROWTH: 1.46,
    BOSS_DPS_MULT: 2.2,

    // --- Player leveling ---------------------------------------------
    XP_BASE: 70,
    XP_GROWTH: 1.165,
    STAT_POINTS_PER_LEVEL: 4,
    STARTING_STATS: { str: 0, led: 0, vit: 0, fot: 0 },

    // --- Tap damage ---------------------------------------------------
    TAP_BASE: 2,
    STR_PER_TAP: 0.7,                // flat tap dmg per Strength
    AXE_TAP_PER_LEVEL: 0.5,          // multiplier growth per Axe level

    // --- Warband (auto DPS) ------------------------------------------
    CREW_BASE_DPS: 0.9,
    CREW_DPS_PER_LEVEL: 0.95,
    LED_CREW_BONUS: 0.09,            // +9% crew dmg per Leadership
    CREW_BASE_INTERVAL_S: 1.0,       // attack cadence at Drummers level 0
    DRUM_SPEED_PER_LEVEL: 0.04,      // faster attacks per Drummers level (capped)

    // --- Longship durability -----------------------------------------
    SHIP_BASE_HP: 100,
    VIT_PER_HP: 20,
    ARMOR_HP_PER_LEVEL: 0.30,
    REGEN_BASE_FRAC: 0.012,          // regen 1.2% max HP / sec base
    RATIONS_REGEN_PER_LEVEL: 0.004,  // +0.4%/sec per Rations level
    REGEN_ON_CLEAR_BONUS: 0.35,      // heal 35% of max on clearing a village
    REPAIR_GOLD_FRAC: 0.10,          // instant repair costs 10% of a village's gold

    // --- Crit ---------------------------------------------------------
    CRIT_BASE_CHANCE: 0.04,
    FOT_CRIT_CHANCE: 0.012,          // +1.2% crit per Fortune
    CRIT_BASE_MULT: 2.0,
    MEAD_CRIT_MULT_PER_LEVEL: 0.18,
    CRIT_CAP: 0.75,

    // --- Gold / Fortune find -----------------------------------------
    FOT_GOLD_PER_LEVEL: 0.03,        // +3% gold per Fortune

    // --- Upgrade cost curve ------------------------------------------
    UPG_COST_GROWTH: 1.15,
    UPG_COST_GROWTH_HEAVY: 1.22,

    // --- Abilities (active) ------------------------------------------
    ABILITIES: {
      berserk: {
        name: "Berserker Rage",
        desc: "Unleash fury: x6 Tap & Crew damage for 7s.",
        icon: "🔥",
        unlockLevel: 4,
        durationS: 7,
        cooldownS: 28,
        mult: 6,
      },
      shield: {
        name: "Shield Wall",
        desc: "Raise shields: take no longship damage for 6s.",
        icon: "🛡️",
        unlockLevel: 9,
        durationS: 6,
        cooldownS: 42,
      },
      horn: {
        name: "Raid Horn",
        desc: "Sound the horn: deal 30s of Warband damage instantly & +60% gold on the next raid.",
        icon: "📯",
        unlockLevel: 16,
        durationS: 0,
        cooldownS: 55,
      },
      valkyrie: {
        name: "Valkyrie's Wrath",
        desc: "Call the Valkyries: 9s of massive guaranteed crits and double Warband speed.",
        icon: "⚡",
        unlockLevel: 28,
        durationS: 9,
        cooldownS: 75,
      },
    },

    // --- Prestige (Saga) ---------------------------------------------
    SAGA_MIN_REGION: 2,              // need to have cleared region index >= this
    SAGA_SHARD_BASE: 6,              // shard formula scaling
    SAGA_SHARD_EXP: 1.42,
    SAGA_BONUS_PER_SHARD_TOTAL: 0.0, // handled per-upgrade below
    SAGA_UPGRADE_COST_GROWTH: 1.7,

    // --- Loot & equipment --------------------------------------------
    LOOT_DROP_CHANCE: 0.16,        // base drop chance per village cleared
    LOOT_BOSS_DROP_CHANCE: 1.0,    // bosses always drop loot
    LOOT_BOSS_RARITY_BONUS: 1,     // bosses roll +1 rarity tier minimum
    LOOT_INV_CAP: 40,              // max items in inventory
    LOOT_AFFIX_LEVEL_SCALE: 0.22,  // per-item-level bonus to affix values
    LOOT_ENCHANT_BASE_RUNES: 2,
    LOOT_ENCHANT_BASE_GOLD: 60,
    LOOT_ENCHANT_GROWTH: 1.65,     // cost growth per enchant level
    LOOT_ENCHANT_MAX_LEVEL: 25,
    // probability of promoting from rarity tier i -> i+1 (before luck)
    LOOT_PROMOTE: [0.52, 0.34, 0.16, 0.07, 0.025],

    // --- Runes (enchant currency) ------------------------------------
    RUNES_PER_BOSS_BASE: 3,
    RUNES_PER_BOSS_REGION: 0.5,
    RUNES_SALVAGE_BASE: 1,

    // --- Daily Saga quests -------------------------------------------
    DAILY_QUEST_COUNT: 3,
    DAILY_RESET_UTC: true,         // roll over at UTC midnight (stable globally)
    DAILY_STREAK_REPAIRS_PER_WEEK: 1, // max broken streaks repaired per UTC week

    // --- Combo (rewards active tapping) ------------------------------
    COMBO_WINDOW_MS: 2200,         // idle time before combo resets
    COMBO_MULT_PER_HIT: 0.02,      // +2% tap dmg per combo step
    COMBO_MULT_CAP: 3.0,           // max tap multiplier from combo
    COMBO_MILESTONE: 25,           // every N hits = pitch escalation + mini-burst

    // --- Juice / game feel -------------------------------------------
    HITSTOP_CRIT_MS: 45,
    HITSTOP_BOSS_MS: 80,
    HITSTOP_LEVELUP_MS: 110,
    HITSTOP_CLEAR_MS: 35,
    SCREEN_SHAKE_DECAY: 0.84,      // overrides earlier default below

    // --- Achievements ------------------------------------------------
    ACHIEVEMENT_CHECK_INTERVAL_S: 2,

    // --- Village modifiers (per-fight variety) -----------------------
    MODIFIER_CHANCE_PER_REGION: 0.07, // +7% chance per region tier
    MODIFIER_CHANCE_CAP: 0.65,
    MODIFIER_CHANCE_BASE: 0.0,        // region 0 stays clean (gentle intro)
    MODIFIER_BOSS_ALWAYS: true,       // boss lairs from region 2 on always carry a modifier (region 1 stays clean)

    // --- Ragnarök ultimate (Rage meter) ------------------------------
    RAGE_PER_TAP: 0.0014,
    RAGE_PER_CLEAR: 0.06,
    RAGE_PER_BOSS: 0.24,
    RAGE_CAP: 1,
    AUTO_TAP_INTERVAL: 0.25,
    RAGNAROK_DMG_CREW_SECONDS: 45,    // instant burst ~= 45s of crew dps
    RAGNAROK_DMG_MIN_FRAC: 0.22,      // …or at least 22% of target max HP
    RAGNAROK_BUFF_S: 8,
    RAGNAROK_BUFF_MULT: 2,

    // --- Warband specialists (crew units) ----------------------------
    CREW_BERSERKER_CREW_PCT: 0.02,    // +2% crew DPS per Berserker
    CREW_ARCHER_TAP_PCT: 0.02,        // +2% tap damage per Archer
    CREW_ARCHER_CRIT: 0.0005,         // +0.05% crit chance per Archer
    CREW_SHIELD_REDUCE: 0.008,        // -0.8% ship damage taken per Shieldmaiden
    CREW_SHIELD_REDUCE_CAP: 0.6,      // …capped at -60%
    CREW_SHIELD_REGEN: 0.0004,        // +0.04% ship regen per Shieldmaiden

    // --- Warband roster (rarity, training, boosts, losses) ------------
    UNIT_TRAIN_BASE_MULT: 4,          // train cost = hire base cost × 4 at level 1,
    UNIT_TRAIN_GROWTH: 1.45,          // … × 1.45 for each level after
    UNIT_TRAIN_MAX: 20,               // +10% power per level (see Roster.LEVEL_STEP)
    UNIT_BOOST_COST_MULT: 3,          // rally cost = current hire cost × 3
    UNIT_BOOST_MS: 600000,            // rally doubles that unit's power for 10 minutes
    UNIT_LOSS_BOSS_HEAVY: 0.12,       // chance one specialist falls when a boss heavy hit lands
    UNIT_LOSS_PER_RETREAT: 0.1,       // share of the warband lost when the ship is driven back
    UNIT_RARITY_LUCK_REGION: 0.08,    // + rarity luck per region reached
    UNIT_RARITY_LUCK_BOSS: 0.01,      // + rarity luck per boss defeated (capped at 0.2)

    // --- Expedition routes (chosen at each new region) ----------------
    ROUTE_UNLOCK_REGION: 1,           // choice appears entering region 2+

    // --- Saga Chart (region map) ---------------------------------------
    MAP_SCOUT_AHEAD: 2,               // villages revealed beyond the current one
    CACHES_PER_REGION: 2,             // treasure-cache villages per region
    CACHE_GOLD_FACTOR: 6,             // cache bonus ≈ 6 villages worth of gold
    CACHE_RUNES_BASE: 3,              // + runes (scales with region)
    CACHE_RUNES_REGION: 0.5,
    REGION_CHEST_GOLD_FACTOR: 14,     // region-clear chest ≈ 14 villages of gold
    REGION_CHEST_RARITY_BONUS: 0.10,  // guaranteed item w/ boss-tier rarity boost

    // --- Plunder Frenzy (clear-speed momentum) -------------------------
    FRENZY_WINDOW_S: 14,              // clear the next village within this window
    FRENZY_MAX_STACKS: 5,
    FRENZY_DMG_PER_STACK: 0.06,       // +6% tap & crew damage per stack
    FRENZY_GOLD_PER_STACK: 0.10,      // +10% plunder per stack

    // --- Rune Storms (deterministic weekly events, UTC week) -----------
    STORM_ACTIVE_DAYS: [5, 6, 0],     // Fri / Sat / Sun UTC

    // --- Valhalla Ascension (meta-prestige above Saga) ------------------
    ASCEND_SHARDS_PER_MARK: 25,       // 1 ⚡ Mark per 25 lifetime shards earned since last ascension

    // --- Boss fury / stagger -----------------------------------------
    BOSS_FURY_HP_FRAC: 0.35,
    BOSS_STAGGER_S: 4,
    BOSS_STAGGER_DMG_MULT: 2,
    BOSS_FURY_DPS_MULT: 2.5,

    // --- Boss tells & timed defense ----------------------------------
    BOSS_TELL_INTERVAL_S: 8,        // seconds between heavy-strike warnings
    BOSS_TELL_WARN_S: 1.6,          // warning time before the heavy blow lands
    BOSS_BRACE_WINDOW_S: 0.5,       // final part of the warning where a tap braces
    // Rival Jarl ambush duel (optional, once per region)
    RIVAL_DUEL_HP_MULT: 5,          // rival health over a normal village of the same index
    RIVAL_DUEL_DPS_MULT: 1.25,      // rival deck damage over a normal village
    RIVAL_DUEL_REWARD_MULT: 6,      // gold over a normal village
    RIVAL_DUEL_XP_MULT: 4,          // XP over a normal village
    RIVAL_DUEL_RUNES_BASE: 4,       // runes for winning a duel
    RIVAL_DUEL_RUNES_REGION: 2,     // extra duel runes per region

    // Weekly event boss: a limited-time fight on the Saga Chart
    EVENT_BOSS_UNLOCK_REGION: 1,    // opens once the player reaches Region 2
    EVENT_BOSS_HP_MULT: 1.5,        // health over a normal region boss
    EVENT_BOSS_DPS_MULT: 1.1,       // damage over a normal region boss
    EVENT_BOSS_XP_MULT: 2,          // XP over a normal region boss
    EVENT_BOSS_GOLD_FACTOR: 4,      // first-win bonus gold over a normal boss village
    EVENT_BOSS_RUNES_BASE: 6,       // first-win runes
    EVENT_BOSS_RUNES_REGION: 1.5,   // extra runes per region (capped at 20 regions)
    EVENT_BOSS_MIN_RARITY: 2,       // event-boss item is at least Rare
    INVITE_BASE_URL: "https://viking-raid-9aeiik.freebuff.site", // public web URL for Android invite links/QR; empty = Android uses score text and a score QR

    // Region milestone rewards: every 5th region on the way up
    REGION_MILESTONE_EVERY: 5,
    REGION_MILESTONE_RUNES_BASE: 8,
    REGION_MILESTONE_RUNES_PER: 2,
    REGION_MILESTONE_GOLD_FACTOR: 10, // gold over a normal village at the start of that region
    REGION_MILESTONE_MIN_RARITY: 2,   // milestone item is at least Rare
    BOSS_HEAVY_DPS_MULT: 4,         // unblocked heavy blow = N seconds of boss defense DPS

    // --- Unique relics & gear sets -----------------------------------
    UNIQUE_DROP_CHANCE: 0.25,       // boss kill chance to drop an undiscovered unique relic
    GEAR_SET_CHANCE: 0.14,          // drop chance for a normal item to belong to a gear set
    UNIQUE_FRENZY_BONUS_S: 4,       // extra Plunder Frenzy window seconds (Frost-Heart Core)

    // --- Offline raids (away progress) -------------------------------
    OFFLINE_MAX_VILLAGES_PER_8H: 60, // hard cap on villages cleared per 8h of capped offline time
    OFFLINE_BOSS_PREP_MULT: 2.0,     // boss lairs take extra prep time on the auto-raid
    OFFLINE_DROP_CHANCE: 0.22,       // per cleared village base chance to find gear while away

    // --- Weekly Saga Challenge (deterministic, local, no server) --------
    CHALLENGE_START_GOLD: 150,        // small head start so everyone can buy an upgrade

    // --- Notifications (local device reminders) -------------------------
    NOTIFY_OFFLINE_READY_MIN: 120,    // remind after 2h away
    NOTIFY_DAILY_HOUR_UTC: 0,         // daily quests reset at 00:00 UTC
    NOTIFY_DAILY_MIN_UTC: 1,          // remind 1 minute after reset

    // --- Battery saver ---------------------------------------------------
    BATTERY_SAVER_FPS: 30,            // cap visual frame rate when enabled

    // --- Cloud save ------------------------------------------------------
    CLOUD_AUTOSAVE_MS: 60000,         // auto-upload at most once per minute

    // --- Shop (Google Play in-app purchase) ------------------------------
    SHOP_YIELDS_X3_ID: "yields_x3",   // Play Console in-app product id (consumable)
    SHOP_YIELDS_X3_PRICE_TIMEOUT_MS: 10000, // max wait for the Play price before Retry appears
    SHOP_YIELDS_X3_MULT: 3,           // gold, XP and rune yields while the boost runs
    SHOP_YIELDS_X3_HOURS: 24,         // each purchase adds 24 hours of x3 yields
    SHOP_YIELDS_X3_MS: 24 * 3600 * 1000,

    // --- Misc / feel --------------------------------------------------
    FLOATER_LIFE_MS: 850,
    MAX_FLOATERS: 60,
    HAPTICS: true,
  };

  // --- Formula helpers (pure) -----------------------------------------
  const F = {
    // XP needed to go from `level` -> level+1
    xpForLevel(level) {
      return Math.floor(CONFIG.XP_BASE * Math.pow(CONFIG.XP_GROWTH, level - 1));
    },

    // Region HP multiplier for region tier r (0-indexed)
    regionHpMul(r) {
      const first = r === 0 ? CONFIG.VILLAGE_FIRST_REGION_HP_MULT : 1;
      const early = (CONFIG.VILLAGE_EARLY_HP_MULT && CONFIG.VILLAGE_EARLY_HP_MULT[r]) || 1;
      return Math.pow(CONFIG.VILLAGE_HP_REGION_GROWTH, r) * first * early;
    },

    // Village base stats for a given region index + position
    villageHp(region, index) {
      const isBoss = index === CONFIG.BOSS_INDEX;
      let hp =
        CONFIG.VILLAGE_BASE_HP *
        F.regionHpMul(region) *
        (1 + index * CONFIG.VILLAGE_HP_PER_INDEX);
      if (isBoss) hp *= CONFIG.BOSS_HP_MULT;
      return hp;
    },

    villageDps(region, index) {
      const isBoss = index === CONFIG.BOSS_INDEX;
      let dps =
        CONFIG.VILLAGE_BASE_DPS *
        Math.pow(CONFIG.VILLAGE_DPS_GROWTH, region) *
        (1 + index * 0.10);
      if (isBoss) dps *= CONFIG.BOSS_DPS_MULT;
      return dps;
    },

    villageGold(region, index) {
      const isBoss = index === CONFIG.BOSS_INDEX;
      let g =
        CONFIG.VILLAGE_BASE_GOLD *
        Math.pow(CONFIG.VILLAGE_GOLD_GROWTH, region + index * 0.5);
      if (isBoss) g *= 9;
      return g;
    },

    villageXp(region, index) {
      const isBoss = index === CONFIG.BOSS_INDEX;
      let x =
        CONFIG.VILLAGE_BASE_XP *
        Math.pow(CONFIG.VILLAGE_XP_GROWTH, region + index * 0.45);
      if (isBoss) x *= 7;
      return x;
    },

    // Upgrade cost given base, growth, current level
    upgradeCost(base, growth, level) {
      return Math.ceil(base * Math.pow(growth, level));
    },

    // Saga shards earned for reaching a given max region (0-indexed)
    sagaShardsFor(maxRegion) {
      if (maxRegion < CONFIG.SAGA_MIN_REGION) return 0;
      const r = maxRegion - (CONFIG.SAGA_MIN_REGION - 1);
      return Math.floor(CONFIG.SAGA_SHARD_BASE * Math.pow(r, CONFIG.SAGA_SHARD_EXP));
    },
  };

  global.CONFIG = CONFIG;
  global.F = F;
})(typeof window !== "undefined" ? window : this);

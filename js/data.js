/* ============================================================
   VIKING RAID — data.js
   Static definitions: stats, upgrades, saga, regions, names.
   New Era Studios LLC
   ============================================================ */
(function (global) {
  "use strict";

  const DATA = {
    // --- Hero stats (allocatable on level up) -------------------------
    STATS: [
      {
        id: "str",
        name: "Strength",
        icon: "⚔️",
        color: "#db4949",
        desc: "Increases Tap damage. Your blade strikes harder.",
      },
      {
        id: "led",
        name: "Leadership",
        icon: "🪓",
        color: "#db9249",
        desc: "Empowers your Warband. Each point adds Crew damage.",
      },
      {
        id: "vit",
        name: "Vitality",
        icon: "❤️",
        color: "#49b6db",
        desc: "Reinforces the Longship. More durability against defenses.",
      },
      {
        id: "fot",
        name: "Fortune",
        icon: "🍀",
        color: "#6ddb6d",
        desc: "Luck of the gods. Raises crit chance and gold plundered.",
      },
    ],

    // --- Gold-purchased upgrades (the Forge) -------------------------
    UPGRADES: [
      {
        id: "axe",
        name: "Sharpened Axes",
        icon: "🪓",
        desc: "+50% Tap damage per level.",
        baseCost: 15,
        growth: 1.14,
        group: "offense",
      },
      {
        id: "crew",
        name: "Warband",
        icon: "👥",
        desc: "Recruit warriors. +0.95 Crew DPS per level.",
        baseCost: 60,
        growth: 1.17,
        group: "offense",
      },
      {
        id: "drum",
        name: "War Drums",
        icon: "🥁",
        desc: "Faster Warband attacks. -4% interval per level.",
        baseCost: 140,
        growth: 1.20,
        group: "offense",
      },
      {
        id: "mead",
        name: "Mead Hall",
        icon: "🍻",
        desc: "Stronger crits. +0.18x crit damage per level.",
        baseCost: 90,
        growth: 1.19,
        group: "offense",
      },
      {
        id: "armor",
        name: "Longship Armor",
        icon: "🛡️",
        desc: "+30% Longship durability per level.",
        baseCost: 35,
        growth: 1.15,
        group: "defense",
      },
      {
        id: "rations",
        name: "Salted Rations",
        icon: "🍖",
        desc: "Faster repair. +0.4%/sec durability regen per level.",
        baseCost: 45,
        growth: 1.15,
        group: "defense",
      },
      {
        id: "banner",
        name: "War Banner",
        icon: "🚩",
        desc: "Rallying cry: +12% to ALL damage per level.",
        baseCost: 500,
        growth: 1.24,
        group: "offense",
      },
    ],

    // --- Saga (prestige) permanent upgrades --------------------------
    SAGA: [
      {
        id: "steel",
        name: "Ancient Steel",
        icon: "🗡️",
        desc: "+12% Tap damage per level (permanent).",
        baseCost: 3,
        growth: 1.7,
        bonusPerLevel: 0.12,
        kind: "tap",
      },
      {
        id: "legacy",
        name: "Warband Legacy",
        icon: "⚔️",
        desc: "+12% Crew damage per level (permanent).",
        baseCost: 3,
        growth: 1.7,
        bonusPerLevel: 0.12,
        kind: "crew",
      },
      {
        id: "ironhide",
        name: "Iron Hide",
        icon: "⚓",
        desc: "+12% Longship durability per level (permanent).",
        baseCost: 3,
        growth: 1.7,
        bonusPerLevel: 0.12,
        kind: "hp",
      },
      {
        id: "plunder",
        name: "Plunderer's Code",
        icon: "💰",
        desc: "+12% Gold from all raids per level (permanent).",
        baseCost: 4,
        growth: 1.75,
        bonusPerLevel: 0.12,
        kind: "gold",
      },
      {
        id: "allfather",
        name: "Allfather's Boon",
        icon: "👁️",
        desc: "+5% to EVERY stat's effect per level (permanent).",
        baseCost: 10,
        growth: 1.9,
        bonusPerLevel: 0.05,
        kind: "global",
      },
    ],

    // --- Regions (first several hand-authored, then procedural) ------
    // --- Warband specialists (hired with gold, scale multiplicatively) ---
    UNITS: [
      {
        id: "berserker",
        name: "Berserkers",
        icon: "assets/icons/unit_berserker.webp",
        emoji: "🪓",
        desc: "+2% Crew DPS each. Frenzied shock troops.",
        baseCost: 400,
        growth: 1.23,
        unlockLevel: 6,
      },
      {
        id: "archer",
        name: "Archers",
        icon: "assets/icons/unit_archer.webp",
        emoji: "🏹",
        desc: "+2% Tap damage & +0.05% Crit each. Deadly volleys.",
        baseCost: 650,
        growth: 1.25,
        unlockLevel: 10,
      },
      {
        id: "shieldmaiden",
        name: "Shieldmaidens",
        icon: "assets/icons/unit_shieldmaiden.webp",
        emoji: "🛡️",
        desc: "-0.8% ship damage taken & +0.04% regen each.",
        baseCost: 900,
        growth: 1.27,
        unlockLevel: 14,
      },
    ],
    UNIT_BY_ID: {},

    // --- Expedition routes: pick your sea passage into each region ----
    // Multipliers apply to every village in the region until the next one.
    ROUTES: [
      {
        id: "calm",
        name: "Calm Passage",
        icon: "assets/icons/route_calm.webp",
        emoji: "⛵",
        desc: "Safe waters. A steady, unremarkable raid.",
        hp: 1.0, dps: 1.0, gold: 1.0, xp: 1.0, dropBonus: 0,
        flavor: "The sea is kind today.",
      },
      {
        id: "storm",
        name: "Storm Strait",
        icon: "assets/icons/route_storm.webp",
        emoji: "🌊",
        desc: "Defenses hit +40% harder — but +65% gold and +30% XP.",
        hp: 1.0, dps: 1.4, gold: 1.65, xp: 1.3, dropBonus: 0.06,
        flavor: "Fortune favors those who dare the gale.",
      },
      {
        id: "cursed",
        name: "Cursed Channel",
        icon: "assets/icons/route_cursed.webp",
        emoji: "💀",
        desc: "Villages +60% HP, defenses +25% — but 2.2× gold and +12% drop chance.",
        hp: 1.6, dps: 1.25, gold: 2.2, xp: 1.5, dropBonus: 0.12,
        flavor: "The dead guard the richest shores.",
      },
    ],
    ROUTE_BY_ID: {},

    // --- Valhalla Boons: permanent godly powers, never reset -------------
    BOONS: [
      { id: "wrath",  name: "Odin's Wrath",     icon: "⚡", desc: "+25% ALL damage per rank. Forever.",              cost: 1, growth: 2.0, max: 5, perRank: 0.25, kind: "dmg" },
      { id: "favor",  name: "Freyja's Favor",   icon: "🌺", desc: "+30% gold plundered per rank. Forever.",          cost: 1, growth: 2.0, max: 5, perRank: 0.30, kind: "gold" },
      { id: "sight",  name: "Heimdall's Sight", icon: "👁️", desc: "+15% Saga Shards on prestige per rank. Forever.", cost: 2, growth: 1.8, max: 5, perRank: 0.15, kind: "shards" },
      { id: "vigor",  name: "Thor's Vigor",     icon: "🔨", desc: "-10% ship damage taken per rank. Forever.",       cost: 2, growth: 2.2, max: 3, perRank: 0.10, kind: "guard" },
      { id: "vigil",  name: "Mimir's Vigil",    icon: "🌙", desc: "+8h max offline progress per rank. Forever.",      cost: 2, growth: 2.0, max: 3, perRank: 8, kind: "offline" },
    ],
    BOON_BY_ID: {},

    // --- Rune Storms: weekend events, rotating deterministically by UTC week ---
    STORMS: [
      { id: "gold_gale",   name: "Gold Gale",      icon: "🌪️", desc: "The winds carry treasure: +50% gold from every raid.",        gold: 1.5,  xp: 1.0, drop: 0,    runes: 1.0, dmg: 1.0 },
      { id: "wyrd_tide",   name: "Wyrd Tide",      icon: "🌊", desc: "Fate favors the bold: +15% loot drop chance.",                gold: 1.0,  xp: 1.0, drop: 0.15, runes: 1.0, dmg: 1.0 },
      { id: "blood_moon",  name: "Blood Moon",     icon: "🌕", desc: "Fury under the red moon: +30% all damage, +25% XP.",          gold: 1.0,  xp: 1.25, drop: 0,   runes: 1.0, dmg: 1.3 },
      { id: "rune_rain",   name: "Rune Rain",      icon: "🔮", desc: "The sky weeps power: bosses drop double runes.",              gold: 1.0,  xp: 1.0, drop: 0,    runes: 2.0, dmg: 1.0 },
      { id: "allfathers",  name: "Allfather's Eye",icon: "👁️", desc: "Odin watches: +25% gold, +25% XP, +5% drop chance.",          gold: 1.25, xp: 1.25, drop: 0.05, runes: 1.0, dmg: 1.0 },
    ],

    REGIONS: [
      { name: "The Frozen Shore",   art: "scene_frozen_shore", tint: "#242449", weather: "snow" },
      { name: "Whispering Fjords",  art: "scene_fjords",       tint: "#242449", weather: "mist" },
      { name: "Ironwood Forest",    art: "scene_forest",       tint: "#242424", weather: "embers" },
      { name: "Blackpine Marches",  art: "scene_marches",      tint: "#242424", weather: "rain" },
      { name: "Stormhold Keep",     art: "scene_fortress",     tint: "#002424", weather: "storm" },
      { name: "Thunder Cliffs",     art: "scene_cliffs",       tint: "#002424", weather: "storm" },
    ],

    // --- Weather profiles (rendered as canvas particles) -------------
    WEATHER: {
      clear:  { count: 0,   color: "#ffffff", speed: 0,    wind: 0,    len: 0,  glow: false, lightning: false },
      mist:   { count: 0,   color: "#ffffff", speed: 0,    wind: 0,    len: 0,  glow: false, lightning: false },
      rain:   { count: 110, color: "#92dbff", speed: 1.7,  wind: 0.55, len: 16, glow: false, lightning: false },
      snow:   { count: 80,  color: "#ffffff", speed: 0.55, wind: 0.22, len: 0,  glow: true,  lightning: false },
      embers: { count: 60,  color: "#ff9249", speed: -0.5, wind: -0.3, len: 0,  glow: true,  lightning: false },
      storm:  { count: 150, color: "#92b6db", speed: 2.1,  wind: 0.9,  len: 22, glow: false, lightning: true },
    },
    weatherFor(region) {
      const w = DATA.regionArt(region).weather;
      return DATA.WEATHER[w] || DATA.WEATHER.clear;
    },

    // --- Procedural village naming ------------------------------------
    NAME_PREFIX: [
      "Frost", "Wolf", "Raven", "Blood", "Storm", "Iron", "Bone", "Salt",
      "Bear", "Whale", "Mist", "Ash", "Thorn", "Frost", "Sea", "Oak",
      "Wyrm", "Crow", "Red", "Black", "Grey", "Winter", "Flame", "Stone",
    ],
    NAME_ROOT: [
      "peak", "holt", "wick", "mere", "fell", "thorpe", "gard", "fjord",
      "stead", "by", "ness", "skaal", "dal", "vik", "borg", "heim",
    ],
    VILLAGE_TYPES: [
      { word: "Village", hp: 1.0, gold: 1.0 },
      { word: "Hamlet",  hp: 0.85, gold: 0.9 },
      { word: "Camp",    hp: 0.8, gold: 1.1 },
      { word: "Hold",    hp: 1.2, gold: 1.05 },
      { word: "Outpost", hp: 0.95, gold: 1.15 },
      { word: "Settlement", hp: 1.1, gold: 1.0 },
    ],

    BOSS_TITLES: [
      "Jarl", "Chieftain", "Warlord", "Huscarl", "Reaver", "Drengr",
      "Skald-King", "Thane", "Berserker-Lord",
    ],
    BOSS_NAMES: [
      "Bloodaxe", "Skullsplitter", "Ironhand", "Stormborn", "Redbeard",
      "Greycloak", "Foebiter", "Skulltaker", "Blacktongue", "Wolfsbane",
      "Frostmaw", "Seawolf", "Bonecrusher", "Grimtooth", "Shieldbreaker",
    ],

    // --- Equipment rarities (index === tier) -------------------------
    // glyph: distinct shape so rarity never depends on color alone (color-blind safe)
    RARITY: [
      { id: 0, name: "Common",    glyph: "●", color: "#9292b6", affixes: 1, mult: 0.90, sell: 1,   weight: 1000 },
      { id: 1, name: "Uncommon",  glyph: "◆", color: "#6ddb6d", affixes: 2, mult: 1.15, sell: 3,   weight: 520 },
      { id: 2, name: "Rare",      glyph: "▲", color: "#49b6db", affixes: 2, mult: 1.50, sell: 9,   weight: 230 },
      { id: 3, name: "Epic",      glyph: "★", color: "#b66ddb", affixes: 3, mult: 2.00, sell: 24,  weight: 85 },
      { id: 4, name: "Legendary", glyph: "✦", color: "#db9249", affixes: 3, mult: 2.80, sell: 60,  weight: 24 },
      { id: 5, name: "Mythic",    glyph: "✹", color: "#ff4949", affixes: 4, mult: 3.90, sell: 160, weight: 5 },
    ],

    // --- Affixes (rollable bonuses on items) -------------------------
    AFFIXES: [
      { id: "tapPct",  name: "Tap Damage",       icon: "⚔️", min: 0.04, max: 0.09, fmt: "pct" },
      { id: "crewPct", name: "Crew Damage",      icon: "🪓", min: 0.05, max: 0.11, fmt: "pct" },
      { id: "hpPct",   name: "Longship HP",      icon: "🛡️", min: 0.05, max: 0.12, fmt: "pct" },
      { id: "crit",    name: "Crit Chance",      icon: "🎯", min: 0.008, max: 0.025, fmt: "pct" },
      { id: "critDmg", name: "Crit Damage",      icon: "💥", min: 0.10, max: 0.28, fmt: "pct" },
      { id: "gold",    name: "Gold Find",        icon: "🍀", min: 0.05, max: 0.12, fmt: "pct" },
      { id: "regen",   name: "Durability Regen", icon: "✚",  min: 0.003, max: 0.008, fmt: "pct" },
      { id: "tapFlat", name: "Flat Tap Power",   icon: "✊",  min: 3, max: 10, fmt: "flat" },
    ],
    AFFIX_BY_ID: {}, // filled at runtime below

    // --- Equipment slots ---------------------------------------------
    SLOTS: [
      { id: "weapon", name: "Weapon", icon: "🗡️" },
      { id: "helm",   name: "Helm",   icon: "⛑️" },
      { id: "armor",  name: "Armor",  icon: "🛡️" },
      { id: "relic",  name: "Relic",  icon: "💠" },
    ],
    SLOT_BY_ID: {},

    // Loot name generation
    ITEM_ADJ: ["Ancient", "Frostbound", "Ravensworn", "Iron", "Bloodforged", "Storm", "Wyrm", "Sacred", "Cursed", "Golden", "Shadow", "Wolf", "Bear", "Oak", "Runic", "Sundered"],
    ITEM_SUFFIX: ["the North", "Slumber", "Giants", "the Deep", "Valor", "the Gods", "Thunder", "Winter", "the Hunt", "Endless Fury", "the Forge", "the Void"],

    // --- Achievements (meta milestones with rewards) -----------------
    // check(s) => boolean; reward: { shards, runes, goldFactor }
    ACHIEVEMENTS: [
      { id: "first_raid", name: "First Blood",          icon: "⚔️", desc: "Raid your first village.",        check: (s) => s.totals.raids >= 1,        reward: { goldFactor: 10 } },
      { id: "raids_50",   name: "Raider",               icon: "🔥", desc: "Raid 50 villages.",               check: (s) => s.totals.raids >= 50,       reward: { runes: 8, goldFactor: 15 } },
      { id: "raids_500",  name: "Scourge of the Coast", icon: "💀", desc: "Raid 500 villages.",              check: (s) => s.totals.raids >= 500,      reward: { shards: 4 } },
      { id: "boss_1",     name: "Giantslayer",          icon: "☠️", desc: "Defeat your first Boss Lair.",    check: (s) => s.totals.bosses >= 1,       reward: { runes: 5, goldFactor: 15 } },
      { id: "boss_10",    name: "Boss Crusher",         icon: "🏔️", desc: "Defeat 10 Boss Lairs.",           check: (s) => s.totals.bosses >= 10,      reward: { shards: 2 } },
      { id: "region_3",   name: "Beyond the Shore",     icon: "🗺️", desc: "Reach Region 4.",                 check: (s) => s.highestRegion >= 3,       reward: { shards: 3 } },
      { id: "region_6",   name: "Deep Raider",          icon: "🌊", desc: "Reach Region 7.",                 check: (s) => s.highestRegion >= 6,       reward: { shards: 6 } },
      { id: "lvl_25",     name: "Seasoned Chieftain",   icon: "⭐", desc: "Reach Level 25.",                 check: (s) => s.level >= 25,             reward: { runes: 15 } },
      { id: "lvl_50",     name: "Living Legend",        icon: "🌟", desc: "Reach Level 50.",                 check: (s) => s.level >= 50,             reward: { shards: 5 } },
      { id: "mythic",     name: "Mythic Fortune",       icon: "💎", desc: "Find a Mythic item.",             check: (s) => s.loot.bestRarity >= 5,     reward: { shards: 4 } },
      { id: "enchant10",  name: "Master Runesmith",     icon: "🔮", desc: "Enchant an item to +10.",         check: (s) => s.loot.bestEnchant >= 10,   reward: { shards: 3 } },
      { id: "rich",       name: "Dragon's Hoard",       icon: "🪙", desc: "Earn 1,000,000 total gold.",      check: (s) => s.totals.goldEarned >= 1e6, reward: { runes: 20 } },
      { id: "saga_1",     name: "A New Saga",           icon: "🌀", desc: "Prestige for the first time.",    check: (s) => s.saga.totalEarned > 0,     reward: { shards: 3 } },
      { id: "combo_50",   name: "Fury Unleashed",       icon: "⚡", desc: "Reach a 50-hit combo.",           check: (s) => (s.totals.maxCombo || 0) >= 50, reward: { runes: 12 } },
      { id: "warband_10", name: "Growing Warband",      icon: "🪓", desc: "Hire 10 specialists.",            check: (s) => { const u = s.units || {}; return (Roster.count(u.berserker) + Roster.count(u.archer) + Roster.count(u.shieldmaiden)) >= 10; }, reward: { runes: 10 } },
      { id: "warband_100",name: "Legion of the North",  icon: "⚜️", desc: "Hire 100 specialists.",           check: (s) => { const u = s.units || {}; return (Roster.count(u.berserker) + Roster.count(u.archer) + Roster.count(u.shieldmaiden)) >= 100; }, reward: { shards: 5 } },
      { id: "storm_5",    name: "Storm Chaser",         icon: "🌊", desc: "Brave the Storm Strait 5 times.", check: (s) => ((s.routeStats && s.routeStats.storm) || 0) >= 5, reward: { runes: 12 } },
      { id: "cursed_5",   name: "Grave Robber",         icon: "🧭", desc: "Dare the Cursed Channel 5 times.", check: (s) => ((s.routeStats && s.routeStats.cursed) || 0) >= 5, reward: { shards: 4 } },
      { id: "cache_5",    name: "Treasure Hunter",      icon: "💰", desc: "Plunder 5 treasure caches.",      check: (s) => ((s.totals && s.totals.caches) || 0) >= 5, reward: { runes: 10 } },
      { id: "cache_25",   name: "Hoard Whisperer",      icon: "🗝️", desc: "Plunder 25 treasure caches.",     check: (s) => ((s.totals && s.totals.caches) || 0) >= 25, reward: { shards: 4 } },
      { id: "frenzy_3",   name: "Blood Rush",           icon: "🔥", desc: "Reach Plunder Frenzy x3.",        check: (s) => ((s.totals && s.totals.maxFrenzy) || 0) >= 3, reward: { runes: 8 } },
      { id: "frenzy_5",   name: "Unstoppable Tide",     icon: "🌋", desc: "Reach MAX Plunder Frenzy (x5).",  check: (s) => ((s.totals && s.totals.maxFrenzy) || 0) >= 5, reward: { shards: 3 } },
      { id: "unique_1",   name: "Legacy Hunter",        icon: "🏺", desc: "Find a unique relic.",            check: (s) => Object.keys((s.collection && s.collection.uniques) || {}).length >= 1, reward: { runes: 12 } },
      { id: "set_3",      name: "Full Regalia",         icon: "⚜️", desc: "Equip 3 pieces of one gear set.", check: (s) => { const eq = (s.loot && s.loot.equipped) || {}; const c = {}; for (const k in eq) { const it = eq[k]; if (it && it.set) { c[it.set] = (c[it.set] || 0) + 1; if (c[it.set] >= 3) return true; } } return false; }, reward: { shards: 2 } },
      { id: "oath_1",     name: "Oath Sworn",           icon: "🤝", desc: "Swear a region oath.",            check: (s) => Object.keys(s.oathStats || {}).some((k) => (s.oathStats[k] || 0) > 0), reward: { runes: 8 } },
      { id: "rival_1",    name: "Rival's Bane",         icon: "🏁", desc: "Defeat your rival Jarl at a Boss Lair.", check: (s) => ((s.rival && s.rival.defeats) || 0) >= 1, reward: { runes: 8 } },
      { id: "duel_1",     name: "Duelist",              icon: "⚔️", desc: "Win a rival Jarl duel.",        check: (s) => ((s.rival && s.rival.duelWins) || 0) >= 1, reward: { runes: 6, shards: 1 } },
      { id: "week_1",     name: "Slayer of the Week",   icon: "🐉", desc: "Fell a weekly event boss.",     check: (s) => ((s.totals && s.totals.eventBosses) || 0) >= 1, reward: { shards: 2 } },
      { id: "week_5",     name: "Seasoned Slayer",      icon: "🏆", desc: "Fell 5 weekly event bosses.",   check: (s) => ((s.totals && s.totals.eventBosses) || 0) >= 5, reward: { shards: 5 } },
      { id: "path_done",  name: "Path Walker",          icon: "🛤️", desc: "Finish every Saga Path chapter.", check: (s) => ((s.sagaPath && s.sagaPath.claimed) || []).length >= DATA.SAGA_PATH.length, reward: { shards: 3 } },
    ],

    // --- Village modifiers (per-fight affixes; hp/dps/gold/xp are multipliers) ---
    MODIFIERS: [
      { id: "none",        name: "Placid",       icon: "🕊️", hp: 1.0,  dps: 1.0,  gold: 1.0,  xp: 1.0,  weight: 0,  desc: "No special traits." },
      { id: "wealthy",     name: "Wealthy",      icon: "💰", hp: 1.0,  dps: 1.0,  gold: 1.7,  xp: 1.2,  weight: 14, desc: "+70% gold plundered." },
      { id: "golden",      name: "Golden",       icon: "✨", hp: 1.0,  dps: 1.0,  gold: 2.6,  xp: 1.0,  weight: 4,  desc: "+160% gold plundered." },
      { id: "stalwart",    name: "Stalwart",     icon: "🛡️", hp: 2.3,  dps: 1.0,  gold: 1.5,  xp: 1.4,  weight: 10, desc: "Fortified: +130% HP, +50% gold." },
      { id: "frenzy",      name: "Frenzied",     icon: "🔥", hp: 0.85, dps: 2.0,  gold: 1.4,  xp: 1.2,  weight: 9,  desc: "Defenses strike twice as hard." },
      { id: "bloodthirsty",name: "Bloodthirsty", icon: "🩸", hp: 1.1,  dps: 1.7,  gold: 1.6,  xp: 1.3,  weight: 7,  desc: "Lethal defenses, rich plunder." },
      { id: "hexed",       name: "Hexed",        icon: "🔮", hp: 1.0,  dps: 1.0,  gold: 2.0,  xp: 1.6,  weight: 6,  crit: false, desc: "Crits disabled — but +100% gold." },
      { id: "swift",       name: "Swift",        icon: "💨", hp: 0.8,  dps: 1.45, gold: 1.25, xp: 1.1,  weight: 8,  desc: "Fast and fierce raiders." },
      { id: "plagued",     name: "Plagued",      icon: "☠️", hp: 1.35, dps: 1.35, gold: 1.7,  xp: 1.4,  weight: 6,  desc: "Tough and toxic." },
      { id: "raging",      name: "Raging",       icon: "😡", hp: 1.2,  dps: 2.2,  gold: 1.9,  xp: 1.5,  weight: 3,  desc: "Enraged defenders, fat loot." },
    ],
    MODIFIER_BY_ID: {},
    rollModifier(region, isBoss, rng) {
      const r = rng || Math.random;
      let chance = Math.min(CONFIG.MODIFIER_CHANCE_CAP, CONFIG.MODIFIER_CHANCE_BASE + region * CONFIG.MODIFIER_CHANCE_PER_REGION);
      if (isBoss && CONFIG.MODIFIER_BOSS_ALWAYS && region > 0) chance = 1; // region 1 boss stays clean (gentle intro)
      if (r() > chance) return DATA.MODIFIERS[0];
      const pool = DATA.MODIFIERS.filter((m) => m.weight > 0);
      let total = 0; pool.forEach((m) => (total += m.weight));
      let roll = r() * total;
      for (let i = 0; i < pool.length; i++) { roll -= pool[i].weight; if (roll <= 0) return pool[i]; }
      return pool[pool.length - 1];
    },

    // --- Daily quest templates ---------------------------------------
    // goal: fixed, or 0 => computed dynamically from player economy
    DAILY_POOL: [
      { id: "raid",     track: "raids",     verb: "Raid",        noun: "villages",   goal: 15,  reward: { runes: 3 } },
      { id: "boss",     track: "bosses",    verb: "Defeat",      noun: "Boss Lairs", goal: 1,   reward: { runes: 6, shards: 1 } },
      { id: "tap",      track: "taps",      verb: "Strike",      noun: "times",      goal: 150, reward: { runes: 3 } },
      { id: "gold",     track: "gold",      verb: "Plunder",     noun: "gold",       goal: 0,   reward: { runes: 4 } },
      { id: "upgrade",  track: "upgrades",  verb: "Forge",       noun: "upgrades",   goal: 6,   reward: { runes: 4 } },
      { id: "enchant",  track: "enchants",  verb: "Enchant",     noun: "items",      goal: 1,   reward: { runes: 7, shards: 1 } },
      { id: "hire",     track: "hires",     verb: "Hire",        noun: "specialists", goal: 8,  reward: { runes: 4 } },
      { id: "cache",    track: "caches",    verb: "Plunder",     noun: "treasure caches", goal: 2, reward: { runes: 5 } },
      { id: "duel",     track: "duels",     verb: "Win",         noun: "rival Jarl duels", goal: 1, reward: { runes: 6, shards: 1 }, minRegion: 1 },
      { id: "weekboss", track: "eventBosses", verb: "Fell",      noun: "weekly event bosses", goal: 1, reward: { runes: 10, shards: 1 }, minRegion: 1 },
    ],

    // --- Region oaths: pick one per region for a rule twist -----------
    OATHS: [
      { id: "none", name: "No Oath", icon: "🕊️", desc: "Swear no oath. Standard rules in this region.", flavor: "The gods ask nothing of you here.", effects: {} },
      { id: "openhand", name: "Oath of the Open Hand", icon: "✋", desc: "Shield Wall is sealed here. Bosses drop +2 runes and their chests pay +30% gold.", flavor: "An open hand holds more than a shield.", effects: { sealAbility: "shield", bossRunes: 2, chestGoldMult: 1.3 } },
      { id: "redmist", name: "Oath of the Red Mist", icon: "🔥", desc: "Ragnarök is sealed here. Ability cooldowns are 25% shorter.", flavor: "No thunder from the sky. Only steel.", effects: { sealRagnarok: true, cooldownMult: 0.75 } },
      { id: "ironbound", name: "Oath of the Ironbound", icon: "⚔️", desc: "Bosses skip their stagger and enrage at 50% health. Boss loot gains +1 rarity.", flavor: "No mercy given. None asked.", effects: { noStagger: true, furyFrac: 0.5, bossRarityBonus: 1 } },
      { id: "fairwind", name: "Oath of the Fair Wind", icon: "🌬️", desc: "Your longship stops healing on its own here. Loot drops +25% and gold plunder +15%.", flavor: "A kind wind, if you can stomach it.", effects: { noAutoHeal: true, dropMult: 1.25, goldMult: 1.15 } },
    ],
    OATH_BY_ID: {},

    // --- Away goals: choose how the crew raids while you are gone -----
    AWAY_GOALS: [
      { id: "gold",  name: "Gold",  icon: "🪙", desc: "Crew focuses on plunder: +30% gold, clears fewer villages.", goldMult: 1.3, paceMult: 0.85, dropMult: 1.0, maxDrops: 3 },
      { id: "depth", name: "Depth", icon: "⚔️", desc: "Crew pushes forward: +50% raid pace to open caches and boss lairs.", goldMult: 1.0, paceMult: 1.5, dropMult: 1.0, maxDrops: 3 },
      { id: "loot",  name: "Loot",  icon: "🎒", desc: "Crew hunts treasure: more gear drops, but −10% gold.", goldMult: 0.9, paceMult: 1.0, dropMult: 1.6, maxDrops: 6 },
    ],
    AWAY_GOAL_BY_ID: {},

    // --- Saga Path: the guided first week (chapters unlock in order) ---
    SAGA_PATH: [
      { id: "first", icon: "⚔️", title: "First Blood", text: "Tap the shore to raid your first villages. Rapid taps build a combo that multiplies damage.", goal: "Raid 3 villages", reward: { goldFactor: 8 },
        check: (s) => (s.totals.raids || 0) >= 3, progress: (s) => Math.min(1, (s.totals.raids || 0) / 3) },
      { id: "forge", icon: "🔨", title: "Fire and Iron", text: "Spend gold in the Forge. Upgrades stack through the whole run.", goal: "Buy 5 Forge upgrades", reward: { runes: 5 },
        check: (s) => Object.keys(s.upgrades || {}).reduce((n, k) => n + (s.upgrades[k] || 0), 0) >= 5,
        progress: (s) => Math.min(1, Object.keys(s.upgrades || {}).reduce((n, k) => n + (s.upgrades[k] || 0), 0) / 5) },
      { id: "boss", icon: "☠️", title: "The First Jarl", text: "Each region ends at a Boss Lair. Watch for the heavy-strike warning — tap late to brace, or raise Shield Wall.", goal: "Defeat a Boss Lair", reward: { goldFactor: 12 },
        check: (s) => (s.totals.bosses || 0) >= 1, progress: (s) => Math.min(1, s.totals.bosses || 0) },
      { id: "route", icon: "🧭", title: "Chart Your Course", text: "A new region offers a route and an oath. Routes trade safety for gold. Oaths change a rule.", goal: "Enter a new region and pick a route", reward: { runes: 6 },
        check: (s) => ((s.routeStats && ((s.routeStats.storm || 0) + (s.routeStats.cursed || 0)) > 0) || (s.highestRegion || 0) >= 1),
        progress: (s) => ((s.highestRegion || 0) >= 1 ? 1 : Math.min(0.9, (s.region || 0) / 2)) },
      { id: "cache", icon: "💰", title: "Hidden Hoard", text: "Two villages in every region hide a treasure cache. The Saga Chart shows the way. This chapter also reveals the Weekly Challenge.", goal: "Plunder a treasure cache", reward: { runes: 8 },
        check: (s) => (s.totals.caches || 0) >= 1, progress: (s) => Math.min(1, (s.totals.caches || 0) / 1) },
      { id: "warband", icon: "⚜️", title: "Raise the Warband", text: "Hire specialists in the Forge tab — Berserkers, Archers, and Shieldmaidens reshape your build.", goal: "Hire your first specialist", reward: { goldFactor: 10 },
        check: (s) => { const u = (s && s.units) || {}; return (Roster.count(u.berserker) + Roster.count(u.archer) + Roster.count(u.shieldmaiden)) >= 1; },
        progress: (s) => { const u = (s && s.units) || {}; return (Roster.count(u.berserker) + Roster.count(u.archer) + Roster.count(u.shieldmaiden)) >= 1 ? 1 : 0; } },
      { id: "sail", icon: "🌀", title: "Set Sail", text: "Conquer Region 3, then Set Sail to earn Saga Shards and permanent boons. This chapter reveals Valhalla.", goal: "Prestige once", reward: { runes: 12 },
        check: (s) => ((s.saga && s.saga.totalEarned) || 0) > 0, progress: (s) => Math.min(1, (s.highestRegion || 0) / CONFIG.SAGA_MIN_REGION) },
      { id: "weekly", icon: "🏁", title: "Weekly Saga", text: "The Weekly Saga Challenge gives everyone the same start. Finish a run, then paste a friend's score code to race them.", goal: "Play a Weekly Challenge run", reward: { shards: 2 },
        check: (s) => (s.totals.challenges || 0) >= 1, progress: (s) => Math.min(1, s.totals.challenges || 0) },
      { id: "duel", icon: "⚔️", title: "Face the Jarl", text: "From Region 2 the Saga Chart offers a rival Jarl duel once per region. Win it to prove your warband.", goal: "Win a rival Jarl duel", reward: { runes: 8 },
        check: (s) => ((s.rival && s.rival.duelWins) || 0) >= 1, progress: (s) => ((s.rival && s.rival.duelWins) ? 1 : 0) },
      { id: "weekboss", icon: "🐉", title: "Boss of the Week", text: "From Region 2 the Saga Chart offers a weekly event boss. Win once this week for bonus gold, runes and a rare item.", goal: "Fell a weekly event boss", reward: { shards: 2 },
        check: (s) => ((s.totals && s.totals.eventBosses) || 0) >= 1, progress: (s) => Math.min(1, (s.totals && s.totals.eventBosses) || 0) },
    ],

    // --- Rival Jarls: a recurring face at every boss lair -------------
    RIVALS: [
      { id: "hrafn", name: "Jarl Hrafn the Unbroken", icon: "🪓",
        duel: { name: "Unbroken", desc: "You can land no critical hits unless Valkyrie's Wrath is active.", noCrit: true },
        taunt: [
          "Back again, raider? My hall still stands.",
          "You sail far for a corpse, raider.",
          "I remember your axe. I will remember your fall.",
          "The sea spat you back to my shore? Good.",
        ],
        slain: [
          "Not again… I will rebuild. I always do.",
          "You win this tide, raider — the next one is mine.",
          "Strike true. I will return with a colder wind.",
        ] },
      { id: "sigrun", name: "Jarl Sigrun Sea-Wolf", icon: "🐺",
        duel: { name: "Wolf Pack", desc: "The rival Jarl hits 30% harder.", dpsMult: 1.3 },
        taunt: [
          "The wolf smells your longships, raider.",
          "Another summer, another raid. Come, then.",
          "My pack has not eaten since your last visit.",
        ],
        slain: [
          "The pack will remember you, raider.",
          "The sea keeps its promises. So do I.",
        ] },
      { id: "bjarke", name: "Jarl Bjarke Ironhand", icon: "🛡️",
        duel: { name: "Iron Wall", desc: "The rival Jarl has 50% more health.", hpMult: 1.5 },
        taunt: [
          "Iron does not bend, raider. Neither do I.",
          "You dented my shield once. Once.",
          "Come break your axe on my wall again.",
        ],
        slain: [
          "A good blow. Mind the edge on your way out.",
          "I will forge a new shield, and a new grudge.",
        ] },
    ],
    RIVAL_BY_ID: {},


    // --- Weekly event bosses: one returns each UTC week ----------------
    EVENT_BOSSES: [
      { id: "ymir", name: "Ymir the Frostbound", icon: "❄️", ruleName: "Frozen Hide",
        ruleDesc: "40% more health than a normal event boss.", hpMult: 1.4, dpsMult: 1.0, goldMult: 1.0,
        blurb: "A giant of ancient ice. His frozen hide shrugs off axes." },
      { id: "jormun", name: "Jörmun the Tide-Wyrm", icon: "🐍", ruleName: "Tidal Fury",
        ruleDesc: "Strikes 30% harder than a normal event boss.", hpMult: 1.0, dpsMult: 1.3, goldMult: 1.0,
        blurb: "He rises with the spring tide and crushes hulls for sport." },
      { id: "logi", name: "Logi the Ember-Jarl", icon: "🔥", ruleName: "Ember Hoard",
        ruleDesc: "Pays 50% more gold. Hits 15% harder.", hpMult: 0.9, dpsMult: 1.15, goldMult: 1.5,
        blurb: "His hall burns gold. His axe burns hotter." },
      { id: "skadi", name: "Skadi of the Long Winter", icon: "🏹", ruleName: "Winter's Mark",
        ruleDesc: "Tougher, stronger, and a richer prize.", hpMult: 1.15, dpsMult: 1.2, goldMult: 1.2,
        blurb: "She hunts by moonlight. No longship escapes her arrow." },
    ],
    EVENT_BOSS_BY_ID: {},

    // --- Unique relics: rare named drops with one special rule -------
    UNIQUE_RELICS: [
      { id: "fenrir_fang",  name: "Fenrir's Fang",      icon: "🐺", power: "bossDmg",      powerText: "Deals +15% damage to Boss Lairs.",            minRegion: 0 },
      { id: "gjallarhorn",  name: "Gjallarhorn",        icon: "📯", power: "hornCd",       powerText: "Raid Horn recharges 25% faster.",            minRegion: 1 },
      { id: "aegishjalmur", name: "Aegishjalmur",       icon: "🛡️", power: "shieldCd",     powerText: "Shield Wall recharges 25% faster.",          minRegion: 1 },
      { id: "frost_heart",  name: "Frost-Heart Core",   icon: "❄️", power: "frenzyWindow", powerText: "Plunder Frenzy lasts 4 seconds longer.",     minRegion: 1 },
      { id: "draugr_eye",   name: "Draugr's Eye",       icon: "👁️", power: "rageGain",     powerText: "Rage builds 30% faster.",                    minRegion: 2 },
      { id: "draupnir",     name: "Draupnir",           icon: "💍", power: "bossGold",     powerText: "Boss victories pay +50% gold.",              minRegion: 2 },
      { id: "seidr_mask",   name: "Seidr Mask",         icon: "🎭", power: "dropChance",   powerText: "+25% chance to find loot.",                  minRegion: 2 },
      { id: "runestone",    name: "Sundered Runestone", icon: "🪨", power: "bossRunes",    powerText: "Bosses drop +3 runes.",                      minRegion: 3 },
      { id: "yggdrasil",    name: "Yggdrasil Sprig",    icon: "🌿", power: "regen",        powerText: "Longship regeneration is 60% faster.",       minRegion: 3 },
      { id: "surts_cinder", name: "Surt's Cinder",      icon: "🔥", power: "ragnarok",     powerText: "Ragnarök deals +35% damage.",                minRegion: 4 },
    ],
    UNIQUE_BY_ID: {},

    // --- Gear sets: matching drop pieces unlock set bonuses -----------
    GEAR_SETS: [
      { id: "wolfsea", name: "Wolfsea Raider", icon: "🐺",
        bonus2: { desc: "+10% Tap & Crew damage", tapPct: 0.10, crewPct: 0.10 },
        bonus3: { desc: "+15% Gold find & +6% Crit chance", gold: 0.15, crit: 0.06 } },
      { id: "hearth", name: "Hearth-Warden", icon: "🔥",
        bonus2: { desc: "+15% Longship HP", hpPct: 0.15 },
        bonus3: { desc: "-10% ship damage taken & +0.4%/s regen", dmgReduce: 0.10, regen: 0.004 } },
      { id: "storm", name: "Stormcaller", icon: "🌩️",
        bonus2: { desc: "+15% Crew damage", crewPct: 0.15 },
        bonus3: { desc: "+20% Crit damage & +12% Tap damage", critDmg: 0.20, tapPct: 0.12 } },
    ],
    GEAR_SET_BY_ID: {},

    // --- Profile colors: whole-game palettes. Two are free, five unlock by playing.
    // All colours use Mega Drive 9-bit levels (00 24 49 6d 92 b6 db ff).
    PALETTES: [
      { id: "gold", name: "Gold & Midnight", icon: "🪙", need: "Ready from the start", desc: "The classic Viking Raid colours.",
        vars: { gold: "#ffdb24", goldHi: "#ffdb49", goldLo: "#db9200", goldShadow: "#920000", goldSoft: "#ff9224", bg: "#000024", bg2: "#000049", panel: "#002492", panelHi: "#246dff", edge: "#49b6ff", edgeHi: "#24dbff", soft: "#92dbff", pale: "#dbdbff", dim: "#92b6db", tint: "#492400" },
        check: () => true },
      { id: "mono", name: "Black & White", icon: "⚪", need: "Ready from the start", desc: "Clean ink and paper.",
        vars: { gold: "#ffffff", goldHi: "#ffffff", goldLo: "#b6b6b6", goldShadow: "#494949", goldSoft: "#dbdbdb", bg: "#000000", bg2: "#242424", panel: "#494949", panelHi: "#6d6d6d", edge: "#b6b6b6", edgeHi: "#ffffff", soft: "#dbdbdb", pale: "#ffffff", dim: "#b6b6b6", tint: "#242424" },
        check: () => true },
      { id: "frost", name: "Frost & Ice", icon: "❄️", need: "Win 50 raids", desc: "Cold northern light.",
        vars: { gold: "#92dbff", goldHi: "#b6dbff", goldLo: "#246dff", goldShadow: "#000049", goldSoft: "#49b6ff", bg: "#000024", bg2: "#000049", panel: "#002492", panelHi: "#246dff", edge: "#49b6ff", edgeHi: "#92dbff", soft: "#b6dbff", pale: "#dbdbff", dim: "#92b6db", tint: "#002449" },
        check: (s) => ((s.totals && s.totals.raids) || 0) >= 50 },
      { id: "ember", name: "Ember Forge", icon: "🔥", need: "Defeat 5 bosses", desc: "Fire and soot.",
        vars: { gold: "#ff9224", goldHi: "#ffb649", goldLo: "#db4900", goldShadow: "#490000", goldSoft: "#ff6d49", bg: "#240000", bg2: "#490000", panel: "#6d2400", panelHi: "#922400", edge: "#ff9249", edgeHi: "#ffb600", soft: "#ffb692", pale: "#ffdbb6", dim: "#db926d", tint: "#492400" },
        check: (s) => ((s.totals && s.totals.bosses) || 0) >= 5 },
      { id: "moss", name: "Deep Moss", icon: "🌿", need: "Open 15 caches", desc: "Forest greens.",
        vars: { gold: "#49db49", goldHi: "#92ff92", goldLo: "#249224", goldShadow: "#002400", goldSoft: "#49b649", bg: "#002400", bg2: "#004900", panel: "#246d24", panelHi: "#249224", edge: "#49b649", edgeHi: "#92db49", soft: "#92db92", pale: "#dbffdb", dim: "#92b692", tint: "#244900" },
        check: (s) => ((s.totals && s.totals.caches) || 0) >= 15 },
      { id: "royal", name: "Royal Rune", icon: "🔮", need: "Ascend in Valhalla once", desc: "Violet rune light.",
        vars: { gold: "#b692ff", goldHi: "#dbb6ff", goldLo: "#6d49db", goldShadow: "#240049", goldSoft: "#926ddb", bg: "#240049", bg2: "#24006d", panel: "#492492", panelHi: "#6d49db", edge: "#926ddb", edgeHi: "#b692ff", soft: "#dbb6ff", pale: "#dbdbff", dim: "#b692db", tint: "#49246d" },
        check: (s) => ((s.valhalla && s.valhalla.ascensions) || 0) >= 1 },
      { id: "blood", name: "Blood & Iron", icon: "🩸", need: "Unlock 10 achievements", desc: "War paint red.",
        vars: { gold: "#ff6d49", goldHi: "#ff926d", goldLo: "#db2400", goldShadow: "#490000", goldSoft: "#db4924", bg: "#240000", bg2: "#490000", panel: "#6d0000", panelHi: "#922400", edge: "#ff6d49", edgeHi: "#ff9249", soft: "#ffb692", pale: "#ffdbb6", dim: "#db926d", tint: "#490000" },
        check: (s) => (s.achievements || []).length >= 10 },
    ],
    PALETTE_BY_ID: {},

    // --- Cosmetics: earned ship skins (accent colour) and titles ------
    SKINS: [
      { id: "default",   name: "Storm-Grey Longship",  icon: "🛶", accent: "#92dbff", desc: "The plain colours of your first crew.", check: () => true },
      { id: "frostwolf", name: "Frostwolf Drakkar",    icon: "🐺", accent: "#dbdbff", desc: "Pale frost and steel.", check: (s) => (s.totals.bosses || 0) >= 3 },
      { id: "ember",     name: "Ember-Tide Longship",  icon: "🔥", accent: "#ff6d49", desc: "A smouldering keel.", check: (s) => ((s.saga && s.saga.totalEarned) || 0) > 0 },
      { id: "golden",    name: "Goldenthane Galleon",  icon: "👑", accent: "#ffdb49", desc: "Gilded prow.", check: (s) => (s.totals.caches || 0) >= 25 },
      { id: "runebound", name: "Runebound Knarr",      icon: "🔮", accent: "#b692ff", desc: "Glows with rune light.", check: (s) => Object.keys((s.collection && s.collection.uniques) || {}).length >= 2 },
    ],
    SKIN_BY_ID: {},
    TITLES: [
      { id: "none", name: "No title", check: () => true },
      { id: "shore", name: "Shield of the Shore", check: (s) => (s.totals.raids || 0) >= 50 },
      { id: "jarlbane", name: "Jarlbane", check: (s) => (s.totals.bosses || 0) >= 10 },
      { id: "hoardkeeper", name: "Hoard-Keeper", check: (s) => (s.totals.caches || 0) >= 25 },
      { id: "sagabound", name: "Saga-Bound", check: (s) => (s.totals.challenges || 0) >= 1 },
      { id: "legend", name: "Living Legend", check: (s) => (s.level || 1) >= 50 },
    ],
    TITLE_BY_ID: {},


    // --- Saga Guide topics (Settings → Help → Saga Guide) -------------
    GUIDE_TOPICS: [
      { id: "basics", icon: "⚔️", title: "Raiding and gold", text: "Tap the target to strike. Your warband attacks on its own. Clear villages for gold and XP. Spend gold in the Forge on upgrades and specialists. Watch the longship bar: if it falls, you retreat and lose some specialists." },
      { id: "caches", icon: "💰", title: "Caches, storms and routes", text: "Each region hides two treasure caches on the Saga Chart. Routes trade safety for gold, and every new region asks for an oath that changes one rule. On weekends a Rune Storm adds a bonus. The Saga Chart shows caches, bosses and the next region." },
      { id: "duels", icon: "🏴", title: "Rival Jarl duels", text: "From Region 2, open the Saga Chart. Once per region you can duel your rival Jarl. Each rival has one rule. A win pays runes and plunder. A retreat spends the duel for that region." },
      { id: "event_boss", icon: "🐉", title: "Weekly event boss", text: "From Region 2, the Saga Chart offers one event boss each UTC week: Ymir, Jörmun, Logi or Skadi. Each boss has a rule. A win pays bonus gold, runes and a Rare or better item once per week. A retreat lets you try again. The boss changes when the week resets on Monday at 00:00 UTC." },
      { id: "weekly_leaderboard", icon: "🥇", title: "Weekly Leaderboard and friend invites", text: "Open the Weekly Leaderboard from the Saga tab, Summary, or Settings → Help. Each week is a fresh run with the same start for everyone. Your best run gets a score code. Add up to 10 friend codes to race them, alongside three weekly House rivals. Share your code, invite link or QR code from the same window." },
      { id: "valhalla", icon: "⚡", title: "Valhalla ascension", valhalla: true, text: "Valhalla sits below the Saga tab. First reach Region 3 and tap SET SAIL FOR NEW LANDS once to open it. After that, earn Saga Shards from prestige runs. Each 25 lifetime Shards since your last ascension gives 1 Mark of Valhalla. Ascending resets your whole Saga and run for Marks and permanent boons that never reset." },
      { id: "quests", icon: "📜", title: "Daily quests, Saga Path and milestones", text: "Daily Quests give three goals each day and a login streak. The Saga Path guides your first week and reveals new systems. Every fifth region gives a milestone reward. A run can also earn achievements at any time." },
      { id: "cloud", icon: "☁️", title: "Cloud save, backup and reports", text: "Your save stays on this device. Cloud Save is optional and needs a 16-character code on both devices. Use Settings → Save Data to export a backup. Report a Problem copies your version, device and play details so you can paste them into a bug report." },
    ],

    // --- One-time unlock tips (shown once per save) -------------------
    GUIDE_TIPS: {
      valhalla: { icon: "⚡", title: "Valhalla is open", text: "Your first Set Sail unlocked Valhalla in the Saga tab. Earn 25 lifetime Saga Shards for 1 Mark, then ascend for permanent boons.", guide: "valhalla" },
      event: { icon: "🐉", title: "Weekly event boss", text: "The Saga Chart now offers a weekly event boss with its own rule. Win once this week for bonus gold, runes and a Rare or better item. You can retry after a retreat.", guide: "event_boss" },
      duel: { icon: "⚔️", title: "Rival Jarl duel", text: "A rival Jarl waits on the Saga Chart once per region. Win for runes and plunder. Check the rule before you fight.", guide: "duels" },
      weekly: { icon: "🥇", title: "Weekly Leaderboard", text: "The Weekly Leaderboard is now open in the Saga tab. Finish a run to get a score code, then add friend codes or share your invite link or QR code.", guide: "weekly_leaderboard" },
      storm: { icon: "🌪️", title: "Rune Storm weekend", text: "A Rune Storm is active. Each storm gives a different bonus to gold, XP, damage, loot or boss runes. Check the storm banner for the timer.", guide: "caches" },
      cache: { icon: "💰", title: "Treasure caches", text: "Two villages in every region hide treasure caches. Open the Saga Chart to find them. A cache pays extra gold and runes.", guide: "caches" },
    },

    // --- Icon Legend: the key icons on the screen (Settings → Help → Icon Legend) ---
    ICON_LEGEND: [
      {
        title: "Top bar",
        rows: [
          { img: "ui_map", name: "Saga Chart", text: "Open the region map, the treasure caches and the weekly leaderboard race." },
          { img: "ui_path", name: "Saga Path", text: "Your first-week chapters. Each chapter pays a reward." },
          { img: "ui_scroll", name: "Daily Quests", text: "Today's three quests and your login streak. A badge means a reward is ready." },
          { ico: "⚡", name: "Odin's Shrine", text: "Open Odin's Favor: 24 hours of ×3 gold, XP and runes through Google Play." },
          { img: "ui_gear", name: "Settings & Menu", text: "Sound, display, save tools, the Weekly Leaderboard shortcut and this Icon Legend." },
          { ico: "LVL", name: "Level and XP", text: "Your chieftain's level. The bar under it shows progress to the next level." },
        ],
      },
      {
        title: "HUD row",
        rows: [
          { img: "ui_coin", name: "Gold", text: "Plunder from raids. Spend it in the Forge, on specialists and on repairs." },
          { img: "ui_sword", name: "Tap Damage", text: "Damage each tap deals to the raid target." },
          { img: "ui_axe", name: "Crew DPS", text: "Damage per second from your warband." },
          { img: "ui_gem", name: "Saga Shards", text: "Set Sail currency for permanent boons." },
          { ico: "×3", name: "Odin's Favor", text: "Gold, XP and runes are ×3 while the blessing runs. Weekly Challenge runs stay ×1." },
          { img: "ui_anchor", name: "Repair", text: "Spend gold to fix the Longship and keep raiding." },
        ],
      },
      {
        title: "Buttons and symbols",
        rows: [
          { ico: "🏛️", name: "Hall of Legends", text: "Your records: relics, Jarls, skins, titles and Saga Chronicle (Chieftain tab)." },
          { ico: "📊", name: "Statistics", text: "Lifetime numbers: taps, clears, gold earned and play time (Chieftain tab)." },
          { ico: "🏆", name: "Achievements", text: "Milestones that pay gold, runes or Saga Shards (Chieftain tab)." },
          { ico: "🔮", name: "Runes", text: "Enchant gear to raise its stats. Salvage extra gear, or defeat bosses, caches and rival duels for more." },
          { ico: "⚜️", name: "Specialists", text: "Hired warband units in the Forge: Berserkers, Archers and Shieldmaidens. They cost gold." },
          { ico: "⚡", name: "Marks of Valhalla", text: "Ascend in the Saga tab to earn Marks and spend them on godly boons." },
          { ico: "🥇", name: "Weekly Leaderboard", text: "Your best Weekly Challenge run and your friend rivals. Open it from Settings → Help, from Summary, or from the Saga tab." },
          { ico: "❓", name: "Icon Legend", text: "This key. Open it from Settings → Help, Summary, Odin's Shrine or the Weekly Leaderboard." },
          { ico: "🚩", name: "Your best", text: "The gold flag on the weekly race track: your deepest run this week." },
          { ico: "🏴", name: "Rival", text: "The red flag on the weekly race track: the top friend code on your board." },
        ],
      },
      {
        title: "Saga Chart",
        rows: [
          { ico: "⚔", name: "Village", text: "A raid target. Clear it to plunder gold and XP." },
          { ico: "💰", name: "Treasure cache", text: "Bonus plunder: about six villages of gold plus runes." },
          { ico: "☠", name: "Boss lair", text: "The last target in each region. It guards the Jarl's Chest." },
          { ico: "🌫", name: "Uncharted", text: "Scout closer to reveal the next villages." },
          { ico: "🧭", name: "Next region", text: "Conquer the boss to sail on to a harder, richer land." },
        ],
      },
      {
        title: "Raids and weather",
        rows: [
          { key: "mod-wealthy", ico: "💰", name: "Wealthy", text: "+70% gold from this village." },
          { key: "mod-golden", ico: "✨", name: "Golden", text: "+160% gold from this village." },
          { key: "mod-stalwart", ico: "🛡️", name: "Stalwart", text: "Fortified: +130% HP and +50% gold." },
          { key: "mod-frenzy", ico: "🔥", name: "Frenzied", text: "The village defenses strike twice as hard." },
          { key: "mod-bloodthirsty", ico: "🩸", name: "Bloodthirsty", text: "Lethal defenses, rich plunder." },
          { key: "mod-hexed", ico: "🔮", name: "Hexed", text: "Your critical hits are off, but gold is doubled." },
          { key: "mod-swift", ico: "💨", name: "Swift", text: "Fast and fierce raiders." },
          { key: "mod-plagued", ico: "☠️", name: "Plagued", text: "Tough and toxic defenders." },
          { key: "mod-raging", ico: "😡", name: "Raging", text: "Enraged defenders with fat loot." },
          { key: "storm-gold_gale", ico: "🌪️", name: "Gold Gale", text: "Rune Storm: +50% gold from every raid." },
          { key: "storm-wyrd_tide", ico: "🌊", name: "Wyrd Tide", text: "Rune Storm: +15% loot drop chance." },
          { key: "storm-blood_moon", ico: "🌕", name: "Blood Moon", text: "Rune Storm: +30% all damage and +25% XP." },
          { key: "storm-rune_rain", ico: "🔮", name: "Rune Rain", text: "Rune Storm: bosses drop double runes." },
          { key: "storm-allfathers", ico: "👁️", name: "Allfather's Eye", text: "Rune Storm: +25% gold and XP, +5% drop chance." },
          { key: "route-calm", img: "route_calm", name: "Calm Passage", text: "Safe waters. A steady, unremarkable raid." },
          { key: "route-storm", img: "route_storm", name: "Storm Strait", text: "Defenses hit 40% harder, but gold is +65% and XP +30%." },
          { key: "route-cursed", img: "route_cursed", name: "Cursed Channel", text: "Villages have +60% HP, but gold is 2.2× and drops are +12%." },
          { key: "unit-berserker", img: "unit_berserker", name: "Berserkers", text: "+2% Crew DPS each. Hire them with gold in the Forge." },
          { key: "unit-archer", img: "unit_archer", name: "Archers", text: "+2% Tap damage and +0.05% Crit each. Hire them with gold." },
          { key: "unit-shieldmaiden", img: "unit_shieldmaiden", name: "Shieldmaidens", text: "-0.8% ship damage taken and +0.04% regen each. Hire them with gold." },
        ],
      },
      {
        title: "Battle abilities",
        rows: [
          { img: "ab_berserk", name: "Berserker Rage", text: "×6 Tap and Crew damage for 7 seconds (unlocks at Lv 4)." },
          { img: "ab_shield", name: "Shield Wall", text: "Take no Longship damage for 6 seconds (unlocks at Lv 9)." },
          { img: "ab_horn", name: "Raid Horn", text: "Deal 30 seconds of Warband damage at once and gain +60% gold on the next raid (unlocks at Lv 16)." },
          { img: "ab_valkyrie", name: "Valkyrie's Wrath", text: "Guaranteed critical hits and double Warband speed for 9 seconds (unlocks at Lv 28)." },
          { img: "ab_ragnarok", name: "Ragnarök", text: "When the Rage meter is full, unleash a huge burst and ×2 power for 8 seconds." },
        ],
      },
    ],

    // --- What's New: shown once to returning players after an update ---
    WHATS_NEW: [
      { icon: "📖", title: "Saga Guide and visible Valhalla", text: "Open Settings → Help → Saga Guide (or the Summary button) for short rules on every system. The ⚡ Valhalla box now always shows at the bottom of the Saga tab: it reads LOCKED with the Set Sail step, OPEN with your Shard progress, or READY when you can ascend. One-time tips point out new features, and every fifth region pays a milestone reward." },
      { icon: "🐉", title: "Event boss preview, trophies and new goals", text: "The Saga Chart event boss now shows its first-win reward and the time left this week. Felled event bosses appear in the Hall of Legends. Daily quests, achievements and Saga Path chapters now include rival duels and event bosses. The invite QR has a Share QR PNG button, the friend code box has a Paste button, and Report a Problem adds the last 5 script errors when any occurred." },
      { icon: "🐉", title: "Weekly event boss and QR codes", text: "From Region 2, the Saga Chart offers a weekly event boss: Ymir, Jörmun, Logi or Skadi, with a new rule each UTC week. Win once a week for bonus gold, runes and a rare item. A retreat lets you try again. The Weekly Leaderboard now has a QR button (invite link on web, score code on Android when no public game URL is set), and Cloud Save has a Show Sync QR button." },
      { icon: "🏠", title: "House rivals, recap and share card", text: "Three House rivals now race every week, even with no friend codes. The Weekly Leaderboard shows last week's rank and passed rivals, a Share card PNG button and a Copy invite link button. Settings → Help has Report a Problem. Reminders now include a Sunday weekly challenge notice." },
      { icon: "🥇", title: "Weekly Leaderboard", text: "The Saga tab card is now labeled Weekly Leaderboard. It shows your best Weekly Challenge run, past weeks and a ranked board of friend rivals (names and up to 10 codes). Copy your score code, or open it from Summary and Settings → Help. There is no worldwide leaderboard." },
      { icon: "❓", title: "Icon Legend", text: "Settings → Help → Icon Legend explains the key icons: top bar, HUD row, buttons, Saga Chart, village modifiers, Rune Storms, routes, specialists and battle abilities. Open it from Summary, Odin's Shrine and the Weekly Leaderboard too." },
      { icon: "⚡", title: "Odin's Favor — 24h ×3 Yields", text: "Tap ⚡ in the top bar to open Odin's Shrine. $0.99 gives 24 hours of ×3 gold, XP and runes from raids, caches, chests, duels and offline hauls. Buy again to add 24 more hours. Weekly Challenge runs stay ×1." },
      { icon: "⚔️", title: "Warband rosters", text: "Specialists now come in six rarity tiers. Hires roll their rarity, Train raises power, Rally doubles it for 10 minutes, and specialists can fall in battle." },
      { icon: "🎨", title: "Profile Colors", text: "Settings → Profile Colors changes the colours of your whole game. Pick Black & White at once, and unlock five more palettes by playing." },
      { icon: "📖", title: "Summary tab", text: "A new Summary tab shows what Viking Raid is about, how your saga is going, and your next goal." },
      { icon: "🎨", title: "New title screen", text: "The title screen is now black, gold and white." },
      { icon: "📣", title: "Share your saga", text: "Tap Share my saga on the Summary tab to send your progress to a friend." },
      { icon: "🧹", title: "Cleaner Settings", text: "Cloud Save is hidden until it is set up, so Settings stays short and clear." },
    ],

    // Deterministic-ish RNG helpers (seedable for stable village names per save)
    rng(seed) {
      // mulberry32
      let a = seed >>> 0;
      return function () {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },

    villageName(rngFn) {
      const p = DATA.NAME_PREFIX[Math.floor(rngFn() * DATA.NAME_PREFIX.length)];
      const r = DATA.NAME_ROOT[Math.floor(rngFn() * DATA.NAME_ROOT.length)];
      return p + r;
    },

    bossName(rngFn) {
      const t = DATA.BOSS_TITLES[Math.floor(rngFn() * DATA.BOSS_TITLES.length)];
      const n = DATA.BOSS_NAMES[Math.floor(rngFn() * DATA.BOSS_NAMES.length)];
      return t + " " + n;
    },

    regionName(index) {
      if (index < DATA.REGIONS.length) return DATA.REGIONS[index].name;
      // procedural for endless regions
      const tiers = ["Cursed", "Forsaken", "Doomed", "Shattered", "Abyssal", "Eternal"];
      const places = ["Reach", "Wastes", "Deeps", "Height", "March", "Maw"];
      const t = tiers[(index - DATA.REGIONS.length) % tiers.length];
      const p = places[(index - DATA.REGIONS.length) % places.length];
      return "The " + t + " " + p + " " + (Math.floor((index - DATA.REGIONS.length) / tiers.length) + 1);
    },

    regionArt(index) {
      if (index < DATA.REGIONS.length) return DATA.REGIONS[index];
      // cycle art, darkening tints for deeper regions
      const base = DATA.REGIONS[index % DATA.REGIONS.length];
      return { name: DATA.regionName(index), art: base.art, tint: base.tint, weather: base.weather };
    },

    // Compose a flavourful item name from its slot + rarity.
    itemName(slotId, rarity, rngFn) {
      const slot = DATA.SLOT_BY_ID[slotId] || { name: "Item" };
      const adj = DATA.ITEM_ADJ[Math.floor(rngFn() * DATA.ITEM_ADJ.length)];
      if (rarity >= 4) {
        const suf = DATA.ITEM_SUFFIX[Math.floor(rngFn() * DATA.ITEM_SUFFIX.length)];
        return adj + " " + slot.name + " of " + suf;
      }
      return adj + " " + slot.name;
    },

    // Affix display value at a given item level
    affixValue(affix, level) {
      const scale = 1 + CONFIG.LOOT_AFFIX_LEVEL_SCALE * (level - 1);
      let v = (affix.base * DATA.RARITY[affix.rarity].mult) * scale;
      return v;
    },
  };

  // build lookup maps
  DATA.AFFIXES.forEach((a) => (DATA.AFFIX_BY_ID[a.id] = a));
  DATA.SLOTS.forEach((s) => (DATA.SLOT_BY_ID[s.id] = s));
  DATA.MODIFIERS.forEach((m) => (DATA.MODIFIER_BY_ID[m.id] = m));
  DATA.UNITS.forEach((u) => (DATA.UNIT_BY_ID[u.id] = u));
  DATA.ROUTES.forEach((r) => (DATA.ROUTE_BY_ID[r.id] = r));
  DATA.BOONS.forEach((b) => (DATA.BOON_BY_ID[b.id] = b));
  DATA.OATHS.forEach((o) => (DATA.OATH_BY_ID[o.id] = o));
  DATA.AWAY_GOALS.forEach((g) => (DATA.AWAY_GOAL_BY_ID[g.id] = g));
  DATA.RIVALS.forEach((r) => (DATA.RIVAL_BY_ID[r.id] = r));
  DATA.EVENT_BOSSES.forEach((b) => (DATA.EVENT_BOSS_BY_ID[b.id] = b));
  DATA.UNIQUE_RELICS.forEach((u) => (DATA.UNIQUE_BY_ID[u.id] = u));
  DATA.GEAR_SETS.forEach((g) => (DATA.GEAR_SET_BY_ID[g.id] = g));
  DATA.SKINS.forEach((k) => (DATA.SKIN_BY_ID[k.id] = k));
  DATA.TITLES.forEach((t) => (DATA.TITLE_BY_ID[t.id] = t));
  DATA.PALETTES.forEach((p) => (DATA.PALETTE_BY_ID[p.id] = p));

  global.DATA = DATA;
})(typeof window !== "undefined" ? window : this);

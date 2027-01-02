/* ============================================================
   VIKING RAID — render.js
   Canvas renderer: animated scenes, raid target, HP rings,
   damage floaters, particles, screen shake, ability FX.
   Also implements the G.fx API used by systems.js.
   New Era Studios LLC
   ============================================================ */
(function (global) {
  "use strict";

  const Render = (global.Render = {});
  let cv, ctx, W = 0, H = 0, dpr = 1;
  let images = {};
  let imgReady = {};
  let time = 0;
  let mist = [];
  let sparks = [];
  let debris = []; // spinning emblem shards on village clear
  let rings = [];
  let floaters = [];
  let shakeMag = 0;
  let auraState = { berserk: 0, valkyrie: 0, shield: 0 };
  let weather = [];
  let weatherRegion = -1;
  let lightning = 0;
  let lightningTimer = 2 + Math.random() * 4;
  let shockwaves = [];
  // Battle scene state: visible combatants and attack animations.
  let combat = { playerSwing: 0, enemySwing: 0, enemyRecoil: 0, enemyFlash: 0, crewTimer: 0, enemyTimer: 0 };
  // ---- Genesis (Mega Drive) palette + 16-bit pixel sprites ---------
  // Titles use the rounded Pixelify Sans pixel face; small labels use Silkscreen.
  const F_TITLE = "'Pixelify Sans', monospace";
  const F_UI = "'Silkscreen', 'Courier New', monospace";
  // Mega Drive VDP colours: 3 bits per channel (8 levels per channel, 512 colours)
  const MD = {
    K: "#000000", W: "#ffffff", H: "#dbdbdb", M: "#929292", m: "#6d6d6d", i: "#494949",
    S: "#ffb692", s: "#db6d49",
    B: "#246dff", L: "#49b6ff", b: "#002492",
    Y: "#ffdb24", y: "#db9200",
    R: "#ff9224", r: "#db6d49",
    N: "#6d2400", n: "#490000",
    D: "#db2400", d: "#920000", F: "#ff6d49",
    C: "#24dbff", A: "#92dbff", G: "#49db49", P: "#9224db", E: "#ff4924",
    // extra sprite tones: bone horns, leather, fur, deep skin, rust beard
    J: "#dbdb92", j: "#b6b66d", Z: "#6d4924",
    O: "#b66d24", T: "#db9249", U: "#6d4924", V: "#492400",
    g: "#b66d00", e: "#db6d24", a: "#922400", c: "#b64924",
  };
  function blendHex(a, b, t) {
    const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    const ar = (pa >> 16) & 255, ag = (pa >> 8) & 255, ab = pa & 255;
    const br = (pb >> 16) & 255, bg = (pb >> 8) & 255, bb = pb & 255;
    const r = Math.round(ar + (br - ar) * t);
    const g = Math.round(ag + (bg - ag) * t);
    const bl = Math.round(ab + (bb - ab) * t);
    return "#" + ((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1);
  }
  // One palette override per MD colour, blended toward a tint colour.
  function tintPal(tint, t) {
    const pal = {};
    for (const k in MD) pal[k] = blendHex(MD[k], tint, t);
    return pal;
  }
  // Ability colours shared by the hero tint and the ability ribbon.
  const ABILITY_TINT = { berserk: "#db2400", valkyrie: "#49b6ff" };
  // Sprite palette overrides: a full-white hit flash and tinted hero palettes.
  // drawSprite reads these instead of MD, so no background pixels change.
  const WHITE_PAL = tintPal("#ffffff", 1);
  const BERSERK_PAL = tintPal(ABILITY_TINT.berserk, 0.55);
  const VALKYRIE_PAL = tintPal(ABILITY_TINT.valkyrie, 0.55);
  // HERO 32x32
  const HERO = [
    "..ZK...........KK..........KJ...",
    "..jJK.........KWHK........KJj...",
    "..jjJK.....KKKKWHKKK.....KJjj...",
    "..ZjjJZK..KHWWWWHMMmK..KJJjjZ...",
    "..KJjjjJZHHHHHHWHMMmmmJJjjjZK...",
    "...KJjjjjHHHHHMHMMMmmmjjjjZK....",
    "....jjjjjHHHMMMHMMMmmmjjjjj.....",
    ".....jZjjHMMMMMHMMMmmmjjZj......",
    "......KJKHYHHHYHHYMMMYMKK.......",
    ".......KKmimmiiHMiimmiiK........",
    ".........MsSSsSHMSsSSsm.........",
    ".........MsSKWsHMsKWsSm.........",
    "...KTTTK.MsSSsSMmSSsSsm.KOK.....",
    "...KOUTOKRRRRReeaeRRReRKUNOOK...",
    ".KTUTOOUKRRRReeaaeeRReaKOUUNK...",
    ".KOUKKKKRRRReeaaeeRReaaKNVUNNK..",
    ".KKKWWWHKKRRReeaaeeRReaKLBKVUK..",
    ".KYWBBBBHyKRReeaaeeRReaKLBiKK...",
    "KKWBBBbbbMKKaeaaeeaeRRaKBbK.K...",
    "KWBBBKKbbbMKRaeaaeeaeRRKKKK.....",
    "KHBBKYYybiiKeYyWYygeaRKOTOOK....",
    "KHbbyWYyiiiKKeRaaeaKbbKUUKKKKKK.",
    "KHbbKyggiiiKbKeRaeKbbbKKKKSWSsK.",
    "KHbbbiiiiiiKbKKeaKKbbbK..KSsSsK.",
    ".KybiiiiiyKUTKYYWyKUUUUUUKssssK.",
    ".KKMiiiiiKKUUKyyggKUUUUUTK......",
    "...KKiiKKKKLbBbbBbbBbKK.........",
    ".........KKbBbKbBKbbBKK.........",
    "..........mmmmKKKmiiiK..........",
    "..........OTOTOTKTOTOTO.........",
    "..........UOUUOU.UOUUOUU........",
    "..........KUUUUK.KUUUUKU........",
  ];
  // RAIDER 32x32
  const RAIDER = [
    "..KK...........KK..........KK...",
    "..KjK.........KHMK........KjK...",
    "..KjjK.....KKKKHMKKK.....KjUK...",
    "..KjjjK...KMHHHMMmmiK...KjjUK...",
    "...KjjjUKMMMMMMMmmmiiiKjjjjK....",
    "...KjjjjjMMMMMmmimmiiijjjjUK....",
    "....KjjjjMMmmmmmimmiiijjjUK.....",
    ".....jUjjmmmmmmmimmiiijjUj......",
    "......KjKyYyyyYyyYgggYgKK.......",
    ".......KKiimmiiMmiimmiKK........",
    ".........msSSsSMmSsSSsi.........",
    ".........msSKEsMmsKEsSi.........",
    ".........msSSsSmiSSsSsi.........",
    "...KMMMKKOONNNNnnNNNNUNKKmK.....",
    "...KMmmiKUONNNNnnNNNNVNKmiimK...",
    ".KMiKKKKUOONNNnnNNNNNVUNKKiiiK..",
    ".KKKWWWHKKONNNNnnNNNNVNKFDKKiK..",
    ".KYWFFVVHyKONNnnNNNVUNKFDdnKK...",
    "KKWFFDVVVMKKnnNNnNnVUNKDddK.K...",
    "KWFDDKKVVVMKnnNNnnNnVKKKKKK.....",
    "KHDDKHHMVniKnmHWHMiVUKKUOOOK....",
    "KHVVMWHmddiKKnNnNnVKddKNNKKKKKK.",
    "KHVVKmiiddiKdKnNnVKdddKKKKSWSsK.",
    "KHVVVnddddiKdKKnVKKdddK..KSsSsK.",
    ".KyVnndddyKNNKMHWiKNNNNNNKssssK.",
    ".KKMindiiKKVVKiiiiKVVVVVVK......",
    "...KKiiKKKKFdDddDddDdKK.........",
    ".........KKdDdKdDKddDKK.........",
    "..........KiiiKKKmiiiK..........",
    "..........mUmUmUKUmUmUm.........",
    "..........UNNNUU.UNNNUUU........",
    "..........KUUUUK.KUUUUKU........",
  ];
  // BOSS 36x36
  const BOSS = [
    "..KK............KKKK............KK..",
    "..YYK........KKKKHMKKK.........KYY..",
    "..yyY......KMHHHHHMmmmiK.......Yyy..",
    "..yyyy....KMMHHHMMmmmmiiK.....yyyy..",
    "..gyyygKKKMMMMMMmMmmmmiiiKKKKYyyyg..",
    "..KYyyyYYYMMMmmmmMmmmmiiiYYYYyyygK..",
    "..KYyyHyyyMMmmmmmMmmmiiiiyyyyyHygK..",
    ".H.KYyKyyKYWYYYWYYYYYyyyYyKyyyKgK.H.",
    ".K..KKHKyKyyyyyyyyyyygggggKyyKHK..K.",
    "KHK..KHKyiimmiiiiMmiiiimmiiygKHK.KMK",
    ".KMK.KHKYymsscsssMmssscssiygKKHKKHK.",
    ".KMKKHHMK.msKKsssMmsssKKsi.KKHHMKHK.",
    "KHMMKmmmKKKsSKEssMmssKEsSKKKKmmKHHMK",
    "KmmmKmmmKmKKSSSssmiSSscSKKHHKmmKmmmK",
    "KmmmKMmmmmmKKmmmimKiiiKKKHMMMMmKmmmK",
    "KHMMMmYmmmmmKmmmmiiimKiKHMMMMmYmmmmm",
    "KHMMmmymmmmiKKmmmimiiiKKHMMmmmymmmmi",
    "HMmmmmmmmmiiiKmmmKiiimKKHMmmmmmmmmii",
    "KmmmmmmmmiiiKKKmmimmiKKKmmmmmmmmiiii",
    "KmmYmmmiiYiiKKKmmKiiKKKKmmmYmmmiiYii",
    "KKmymmiiiyiKKKKmmimimKKKKmmymiiiiyiK",
    "DKKKKKKKKKKKMyYYWYYygKKKKKKKKKKKKKKK",
    "DdKKKKKKKKKiMggggggggKKKiKKKKKKKKKK.",
    "dDKMKKKKKnyiiKKmmKiKiKKiig.KKKKKKK..",
    "dDKMmmiKDngimKKyYWYygKKiig..KKKMMmmK",
    "DDKiimiKnnymmmiKggggKiiiig....KMHmmK",
    "DdKKKKKKnnKUUUUKYyyYKUUUUK....KmMmiK",
    "DdDdDdndnDKNVNNKYKKyKNNNVK....KmmiiK",
    "dDDnddDdnniKKmimKmimKmimKi....KKKKKK",
    "dDdDDnddDnnKKimiKimiKimiK...........",
    "DDdDDD..nn.KKMMmKKKmmiiKK...........",
    "Dd..Dd......KMygKKKKygiK............",
    "Dd.........KOTOTKKKKOTOTOK..........",
    "...........KUOUUUOKKUOUUUOO.........",
    "...........KUUNUUO.KUUNUUON.........",
    "...........KKUUUUK.KKUUUUKK.........",
  ];
  // AXE 18x26
  const AXE = [
    ".....KKKK...KKKK..",
    ".....KHMK.KKKHWKK.",
    ".....KTUKKKmmHHWKK",
    "....KKTUKKmmMMHHWK",
    "....KKWHmmmMMMMHHW",
    "....KmHMMmMMMyMHHW",
    "....KmHMMmMMyyMHHW",
    "....KmHMMmMMyyMHHW",
    "....KmHMMmMMMyMHHW",
    "....KKMmmmmMMMMHHW",
    "....KKTUKKmmMMHHWK",
    ".....KTUKKKmmMMHWK",
    ".....KTUK.KKmmHWKK",
    ".....KONK..KmmHWK.",
    ".....KONK..KKHWKK.",
    ".....KONK...KHKK..",
    ".....KTUK...KKK...",
    ".....KTUK.........",
    ".....KTUK.........",
    ".....KONK.........",
    ".....KONK.........",
    ".....KTUK.........",
    ".....KTUK.........",
    ".....KHMK.........",
    "....KKHMKK........",
    "....KKHMKK........",
  ];
  // BAXE 20x32
  const BAXE = [
    "......KKKK..........",
    "......KHMK...KKKK...",
    "......KHMK.KKKHWKK..",
    "...KKKKOUKKKmmHHWKKK",
    "..KKWHKOUKKmmMMMHHWK",
    ".KKWHHmOUKmmMMMMMHHW",
    "KKWHHmmOUKmmMMMYyHHW",
    "KWHHMmKWHymMMMMyMHHW",
    "KWHyymyHMgmMMMyyYHHW",
    "WHHyMmmHMMmMMMMyMHHW",
    "WHHMymmHMMmMMMMMyHHW",
    "WHHyMmmHMMmMMMMyyHHW",
    "KWHHMmyHMgmMMMMyHHWK",
    "KWHHMmKMmymmMMMMHHWK",
    "KKWHMmmOUKmmMMMHHWKK",
    ".KWHmmKUNKKmmMMHHWK.",
    ".KKWHmKUNKKmmMMHWKK.",
    "..KWHKKUNKKKmmMHWK..",
    "..KKWKKOUK.KmmHWKK..",
    "...KKKKOUK.KKmHWK...",
    "......KOUK..KHWKK...",
    "......KOUK..KKWK....",
    "......KOUK...KWK....",
    "......KUNK...KKK....",
    "......KUNK..........",
    "......KOUK..........",
    "......KOUK..........",
    "......KUNK..........",
    "......KUNK..........",
    ".....KKOUKK.........",
    ".....KKHMKK.........",
    ".....KKMmKK.........",
  ];
  // 16x16 boss skull emblem: ivory with grey shading
  const SKULL = [
    "....WWWWWWWW....",
    "...WWWHHHHHWW...",
    "..WWHHHHHHHHHW..",
    "..WHKKHHHHKKHW..",
    "..WHKKHHHHKKHW..",
    ".WWHHHHHHHHHHWW.",
    ".WHHHHHHHHHHHHW.",
    ".WHHHHKKKKHHHHW.",
    ".WHHHHHHHHHHHHW.",
    "..WHHHKKKKHHHW..",
    "..WHHHHHHHHHHW..",
    "...WHKHHHHKHW...",
    "....WWWWWWWW....",
    "....WKWKWKWK....",
    "....WWWWWWWW....",
    ".....WW..WW.....",
  ];
  // 16x16 crossed axes emblem for normal villages: steel blades, gold haft
  const AXES = [
    "HH............HH",
    "WHH..........HHW",
    ".WHH........HHW.",
    "..WHH......HHW..",
    "...WHH....HHW...",
    "....WHH..HHW....",
    ".....HHHHHH.....",
    "......YYYY......",
    "......NNNN......",
    "......NNNN......",
    ".....HHHHHH.....",
    "....HHW..WHH....",
    "...HHW....WHH...",
    "..HHW......WHH..",
    ".HHW........WHH.",
    "HHW..........WHH",
  ];
  const COIN = [
    "..YYYY..",
    ".YWWYYY.",
    "YWWYYYYY",
    "YWYYYYyY",
    "YWYYYYyY",
    "YYYYYYyY",
    ".YyYyyy.",
    "..yyyy..",
  ];
  // Small 12x16 crew models shown on the deck beside the chieftain.
  const CREW_BERSERKER = [
    "....KKKK....",
    "...KHHHK....",
    "..KHHHHHK...",
    "..KRRRRRK...",
    "..KRRRRRK...",
    "...KRRRK....",
    "....KKKK....",
    "..KKKKKKKK..",
    ".KRRRRRRRRK.",
    ".KRRRRRRRRK.",
    "..KRRRRRRK..",
    "...KK..KK...",
    "...KK..KK...",
    "..KK....KK..",
    "..KK....KK..",
    "..KK....KK..",
  ];
  const CREW_ARCHER = [
    "....KKKK....",
    "...KHHHK....",
    "..KHHHHHK...",
    "..KBBBBBK...",
    "..KBBBBBK...",
    "...KBBBK....",
    "....KKKK....",
    "..KKKKKKKK..",
    ".KBBBBBBBBK.",
    ".KBBBBBBBBK.",
    "..KBBBBBBK..",
    "...KK..KK...",
    "...KK..KK...",
    "..KK....KK..",
    "..KK....KK..",
    "..KK....KK..",
  ];
  const CREW_SHIELD = [
    "....KKKK....",
    "...KHHHK....",
    "..KHHHHHK...",
    "..KGGGGGK...",
    "..KGGGGGK...",
    "...KGGGK....",
    "....KKKK....",
    "..KKKKKKKK..",
    ".KGGGGGGGGK.",
    ".KGGGGGGGGK.",
    "..KGGGGGGK..",
    "...KK..KK...",
    "...KK..KK...",
    "..KK....KK..",
    "..KK....KK..",
    "..KK....KK..",
  ];
  // Small longship drawn beside the LONGSHIP bar: tan sail, brown hull.
  const LONGSHIP = [
    "........KK........",
    "......KJJJKK......",
    "....KJJJJJJJKK....",
    "..KJJJJJJJJJJJKK..",
    "KKZZZZZZZZZZZZZZKK",
    "KKZZZZZZZZZZZZZZKK",
    "..KKZZZZZZZZZZKK..",
  ];
  // Hired specialist types in deck order; each shows one small model.
  const CREW_TYPES = [
    { key: "berserker", map: CREW_BERSERKER },
    { key: "archer", map: CREW_ARCHER },
    { key: "shieldmaiden", map: CREW_SHIELD },
  ];
  function pxRect(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  function drawSprite(map, cx, feetY, cell, palette, flip) {
    const rows = map.length, cols = map[0].length;
    const x0 = Math.round((cx - cols * cell / 2) / cell) * cell;
    const y0 = Math.round((feetY - rows * cell) / cell) * cell;
    for (let r = 0; r < rows; r++) {
      const row = map[r];
      for (let c = 0; c < cols; c++) {
        const ch = row[flip ? cols - 1 - c : c];
        if (ch === "." || ch === " ") continue;
        const col = (palette && palette[ch]) || MD[ch];
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(x0 + c * cell, y0 + r * cell, cell, cell);
      }
    }
  }
  function pxCircle(cx, cy, r, color, cell) {
    cell = cell || 4;
    const ox = Math.round(cx / cell) * cell, oy = Math.round(cy / cell) * cell;
    const n = Math.ceil(r / cell);
    const rr = r * r;
    ctx.fillStyle = color;
    for (let j = -n; j <= n; j++) {
      const dy = (j + 0.5) * cell;
      const span2 = rr - dy * dy;
      if (span2 < 0) continue;
      const half = Math.sqrt(span2) / cell;
      const i0 = Math.ceil(-0.5 - half), i1 = Math.floor(-0.5 + half);
      if (i1 < i0) continue;
      ctx.fillRect(ox + i0 * cell, oy + j * cell, (i1 - i0 + 1) * cell, cell);
    }
  }
  function pxRing(cx, cy, rIn, rOut, color, cell, frac, startAngle) {
    cell = cell || 4;
    const ox = Math.round(cx / cell) * cell, oy = Math.round(cy / cell) * cell;
    const n = Math.ceil(rOut / cell);
    const hasFrac = frac != null;
    const span = hasFrac ? Math.max(0, Math.min(1, frac)) * Math.PI * 2 : Math.PI * 2;
    const start = startAngle == null ? -Math.PI / 2 : startAngle;
    const ro2 = rOut * rOut, ri2 = rIn * rIn;
    ctx.fillStyle = color;
    if (!hasFrac || span >= Math.PI * 2 - 0.001) {
      // full ring: one fillRect per horizontal run
      for (let jj = -n; jj <= n; jj++) {
        const dy = (jj + 0.5) * cell;
        const outer2 = ro2 - dy * dy;
        if (outer2 < 0) continue;
        const ho = Math.sqrt(outer2) / cell;
        const io0 = Math.ceil(-0.5 - ho), io1 = Math.floor(-0.5 + ho);
        const inner2 = ri2 - dy * dy;
        if (inner2 <= 0) {
          if (io1 >= io0) ctx.fillRect(ox + io0 * cell, oy + jj * cell, (io1 - io0 + 1) * cell, cell);
          continue;
        }
        const hi = Math.sqrt(inner2) / cell;
        const hi0 = Math.ceil(-0.5 - hi), hi1 = Math.floor(-0.5 + hi);
        const leftEnd = Math.min(hi0 - 1, io1);
        if (leftEnd >= io0) ctx.fillRect(ox + io0 * cell, oy + jj * cell, (leftEnd - io0 + 1) * cell, cell);
        const rightStart = Math.max(hi1 + 1, io0);
        if (rightStart <= io1) ctx.fillRect(ox + rightStart * cell, oy + jj * cell, (io1 - rightStart + 1) * cell, cell);
      }
      return;
    }
    for (let jj = -n; jj <= n; jj++) {
      for (let ii = -n; ii <= n; ii++) {
        const dx = (ii + 0.5) * cell, dy = (jj + 0.5) * cell;
        const d2 = dx * dx + dy * dy;
        if (d2 < ri2 || d2 > ro2) continue;
        let a = Math.atan2(dy, dx) - start;
        while (a < 0) a += Math.PI * 2;
        if (a > span) continue;
        ctx.fillRect(ox + ii * cell, oy + jj * cell, cell, cell);
      }
    }
  }


  // ---- Screen layout -------------------------------------------------
  // The canvas fills the screen behind the HUD and the bottom controls.
  // Measure those overlays, then keep the village plate, the fighters, the
  // tap target and the longship bar inside the open window between them.
  let lay = null;
  let layKey = "";
  let layAt = -1;
  let lastToastBottom = -1;
  function computeLayout() {
    let hudBottom = 0, abTop = 0, ngTop = 0;
    try {
      if (cv && cv.getBoundingClientRect) {
        const cr = cv.getBoundingClientRect();
        const hud = document.getElementById("hud");
        const ab = document.getElementById("abilities");
        const ng = document.getElementById("nextGoal");
        if (hud && hud.getBoundingClientRect) {
          const r = hud.getBoundingClientRect();
          if (r.height > 0) hudBottom = r.bottom - cr.top;
        }
        if (ab && ab.getBoundingClientRect) {
          const r = ab.getBoundingClientRect();
          if (r.height > 0) abTop = r.top - cr.top;
        }
        if (ng && ng.getBoundingClientRect) {
          const r = ng.getBoundingClientRect();
          if (r.height > 0 && r.width > 0) ngTop = r.top - cr.top;
        }
      }
    } catch (e) {}
    if (!(hudBottom > 0)) hudBottom = H * 0.148;
    if (!(abTop > 0)) abTop = H * 0.814;
    hudBottom = Math.max(0, Math.min(H * 0.38, hudBottom));
    abTop = Math.min(H, Math.max(hudBottom + 140, abTop));
    // short landscape hides the Next Goal card and uses a compact plate so the
    // village name, fighters and deck fit between the HUD and the ability row
    const shortLand = H < 500 && W > H;
    const U = shortLand ? 1 : Math.max(0.85, Math.min(1.3, W / 360));
    const nameY = Math.round(hudBottom + (shortLand ? 10 : 13 * U));
    const barH = 16;
    const barW = Math.min(Math.round(W * 0.56), 270);
    const barY = Math.round(hudBottom + (shortLand ? 21 : 23 * U));
    const plateBottom = Math.round(barY + barH + (shortLand ? 6 : 10));
    // keep clear of the Next Goal card (its slot is 65px above the ability row:
    // gap 8 + card 57); when the card is hidden, reserve its slot anyway so
    // the battle does not jump around.
    const bottomLimit = shortLand ? Math.round(abTop) : Math.round(ngTop > 0 && ngTop <= abTop ? ngTop : abTop - 65);
    const shipBy = Math.round(bottomLimit - 25);
    // quiet "tap deck": the bottom band is where the thumb rests and taps, so
    // only the tap sigil and the longship bar sit there; the fighters and the
    // open scene stay above it, out of the thumb's way
    const avail = Math.max(120, bottomLimit - plateBottom);
    const deckH = Math.max(64, Math.min(112, Math.round(avail * 0.31)));
    const groundY = Math.round(bottomLimit - deckH);
    // fighter sprites are 32-row maps: 3 px per sprite pixel on a 360-wide phone
    // (96 px tall), one step up on tablets, and never taller than the open scene
    const heroCell = Math.max(2, Math.round(Math.min(W, 480) * 3 / 360));
    const maxCell = Math.max(2, Math.floor((groundY - plateBottom - 14) / HERO.length));
    const cell = Math.max(2, Math.min(heroCell, maxCell));
    // tap sigil centred on the deck, between the ground line and the ship bar;
    // R leaves room for the boss tell ring (x1.07) and the breathing pulse
    const sigTop = groundY + 4, sigBot = shipBy - 6;
    const R = Math.max(10, Math.min(34, Math.floor(Math.max(1, (sigBot - sigTop) / 2) / 1.69)));
    const emblemCy = Math.round((sigTop + sigBot) / 2);
    const fxY = Math.round(Math.max(plateBottom + 80, groundY - cell * HERO.length * 0.55));
    // DOM toasts sit just above the Next Goal card, over the quiet deck strip:
    // they never cover the village plate, the fighters' heads or the scene top
    const toastBottom = Math.max(0, Math.round(H - bottomLimit + 8));
    if (toastBottom !== lastToastBottom) {
      lastToastBottom = toastBottom;
      try {
        if (typeof document !== "undefined" && document.documentElement) {
          document.documentElement.style.setProperty("--toast-bottom", toastBottom + "px");
        }
      } catch (e) {}
    }
    return {
      U: U, plateBottom: plateBottom, nameY: nameY, barW: barW, barH: barH, barY: barY,
      bottomLimit: bottomLimit, shipBy: shipBy, groundY: groundY, R: R, emblemCy: emblemCy,
      cell: cell, fxY: fxY,
    };
  }
  function getLayout() {
    if (!lay) lay = computeLayout();
    return lay;
  }

  function loadImage(name, src) {
    const im = new Image();
    im.onload = function () { imgReady[name] = true; };
    im.onerror = function () { imgReady[name] = false; };
    im.src = src;
    images[name] = im;
  }

  Render.init = function (canvas) {
    cv = canvas;
    ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    loadImage("scene_village", "assets/scene_village.webp");
    loadImage("scene_forest", "assets/scene_forest.webp");
    loadImage("scene_fortress", "assets/scene_fortress.webp");
    loadImage("scene_frozen_shore", "assets/scene_frozen_shore.webp");
    loadImage("scene_fjords", "assets/scene_fjords.webp");
    loadImage("scene_marches", "assets/scene_marches.webp");
    loadImage("scene_cliffs", "assets/scene_cliffs.webp");
    loadImage("scene_bosslair", "assets/scene_bosslair.webp");
    for (let i = 0; i < 26; i++) {
      mist.push({
        x: Math.random(), y: Math.random(), r: 30 + Math.random() * 80,
        s: 0.01 + Math.random() * 0.03, a: 0.04 + Math.random() * 0.08,
      });
    }
    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("orientationchange", resize);
  };

  function resize() {
    const batt = G.state && G.state.settings && G.state.settings.batterySaver;
    dpr = batt ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    const rect = cv.getBoundingClientRect();
    W = rect.width;
    H = rect.height;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    lay = null;
  }
  Render.resize = resize;

  // ---- FX API (called by systems) ---------------------------------
  function spawnFloater(x, y, text, color, big) {
    if (floaters.length > CONFIG.MAX_FLOATERS) floaters.shift();
    floaters.push({ x: x, y: y, vy: -0.05 - Math.random() * 0.03, vx: (Math.random() - 0.5) * 0.04, life: 1, text: text, color: color, big: !!big });
  }
  function burst(x, y, color, count) {
    if (G.state && G.state.settings.reducedFx) count = Math.min(count, 4);
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = 0.05 + Math.random() * 0.18;
      sparks.push({ x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 0.05, life: 1, color: color, size: 1.5 + Math.random() * 2.5 });
    }
  }
  function ring(x, y, color) {
    rings.push({ x: x, y: y, r: 6, life: 1, color: color });
  }
  function shake(m) { shakeMag = Math.min(18, shakeMag + m); }

  global.G.fx = {
    tapImpact: function (px, py, dmg, crit, combo) {
      // damage numbers and sparks pop on the raider, above the thumb, not
      // under the finger that tapped the deck
      const ly = getLayout();
      const v = G.village;
      const ecell = foeCell(v, ly);
      const tx = foeX(v);
      const ty = ly.groundY - Math.round(foeMap(v).length * ecell * 0.6) - (combo ? Math.min(28, combo * 0.3) : 0);
      spawnFloater(tx, ty, formatNum(dmg) + (crit ? "!" : ""), crit ? "#ffdb49" : "#ffffff", crit);
      burst(tx, ty, crit ? "#ffdb49" : "#ffb692", crit ? 16 : 7);
      ring(tx, ty, crit ? "rgba(255,219,36,0.9)" : "rgba(255,182,146,0.7)");
      if (crit) shake(6); else shake(2);
    },
    spawnFloater: spawnFloater,
    burst: burst,
    shake: shake,
    comboBurst: function (combo) {
      const cx = W / 2, cy = getLayout().fxY;
      burst(cx, cy, "#ffdb49", 26);
      ring(cx, cy, "rgba(255,219,36,0.8)");
      spawnFloater(cx, cy - 50, "COMBO x" + combo + "!", "#ffdb49", true);
      shake(5);
    },
    frenzyUp: function (stacks) {
      const cx = W / 2, cy = getLayout().fxY;
      const max = stacks >= CONFIG.FRENZY_MAX_STACKS;
      burst(cx, cy, max ? "#ffdb49" : "#ff6d24", 18 + stacks * 6);
      ring(cx, cy, max ? "rgba(255,219,73,0.9)" : "rgba(255,109,36,0.8)");
      spawnFloater(cx, cy - 70, max ? "MAX FRENZY!" : "FRENZY x" + stacks + "!", max ? "#ffdb49" : "#ff9249", true);
      shake(3 + stacks);
    },
    ragnarok: function () {
      const cx = W / 2, cy = getLayout().fxY;
      shockwaves.push({ x: cx, y: cy, r: 10, life: 1.3, color: "#ffdb49" });
      shockwaves.push({ x: cx, y: cy, r: 14, life: 1.6, color: "#ff4924" });
      burst(cx, cy, "#ffdb49", 80);
      burst(cx, cy, "#ff4924", 60);
      spawnFloater(cx, cy - 70, "RAGNAROK!", "#ff9224", true);
      shake(16);
    },
    levelUp: function () {
      const cx = W / 2, cy = getLayout().fxY;
      shockwaves.push({ x: cx, y: cy, r: 10, life: 1, color: "#ffdb49" });
      burst(cx, cy, "#ffdb49", 50);
      spawnFloater(cx, cy - 70, "LEVEL UP!", "#ffdb49", true);
      shake(8);
    },
    abilityAura: function (id) {
      if (id === "berserk") auraState.berserk = 1;
      if (id === "valkyrie") auraState.valkyrie = 1;
      shake(8);
      burst(W / 2, getLayout().fxY, id === "berserk" ? "#ff4924" : "#92b6ff", 40);
    },
    abilityBurst: function (v) {
      const fy = getLayout().fxY;
      burst(W / 2, fy, "#ffdb49", 50);
      shake(10);
      spawnFloater(W / 2, fy, "RAID HORN!", "#ffdb49", true);
    },
    clearBurst: function (boss) {
      const ly = getLayout();
      const ey = ly.emblemCy;
      const c = boss ? "#ffdb49" : "#92dbff";
      for (let i = 0; i < (boss ? 60 : 30); i++) burst(W / 2 + (Math.random() - 0.5) * W * 0.5, ly.fxY + (Math.random() - 0.5) * 60, c, 1);
      // coins / shards arc upward with gravity
      const coins = boss ? 26 : 12;
      for (let i = 0; i < coins; i++) {
        sparks.push({
          x: W / 2 + (Math.random() - 0.5) * 40, y: ey,
          vx: (Math.random() - 0.5) * 0.5, vy: -0.4 - Math.random() * 0.4,
          life: 1.4, color: boss ? "#ffdb49" : "#ffdb49", size: 2.5 + Math.random() * 2, coin: true,
        });
      }
      // emblem shatter: spinning stone shards blasted outward
      const R = ly.R * (boss ? 1.9 : 1.7);
      const n = boss ? 14 : 9;
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2 + Math.random() * 0.5;
        const sp = 2.2 + Math.random() * 3.4;
        debris.push({
          x: W / 2 + Math.cos(ang) * R * 0.4, y: ey + Math.sin(ang) * R * 0.4,
          vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 2.6,
          rot: Math.random() * Math.PI * 2, vr: (Math.random() - 0.5) * 0.4,
          size: R * (0.12 + Math.random() * 0.16), life: 1,
          color: boss ? "#6d4924" : "#494949", edge: boss ? "#ffb649" : "#929292",
        });
      }
      shake(boss ? 14 : 6);
    },
    retreatFx: function () {
      shake(12);
      burst(W / 2, getLayout().shipBy, "#ff4924", 30);
    },
  };

  function formatNum(n) {
    n = Math.floor(n);
    if (n < 1000) return "" + n;
    const units = ["K", "M", "B", "T", "aa", "ab", "ac"];
    let u = -1;
    while (n >= 1000 && u < units.length - 1) { n /= 1000; u++; }
    return n.toFixed(n < 10 ? 1 : 0) + units[u];
  }
  Render.formatNum = formatNum;

  // Current cosmetic accent colour (ship skin).
  function skinAccent() {
    try { return (global.Sys && global.Sys.currentAccent) ? global.Sys.currentAccent() : "#92dbff"; } catch (e) { return "#92dbff"; }
  }

  // Trigger a visible player strike (tap / ability burst).
  Render.swingPlayer = function () { combat.playerSwing = Math.max(combat.playerSwing, 0.22); };
  Render.swingEnemy = function () { combat.enemySwing = Math.max(combat.enemySwing, 0.22); };
  // A landed tap shoves the foe back and flashes it white for a frame or two.
  Render.hitEnemy = function () { combat.enemyRecoil = Math.max(combat.enemyRecoil, 0.18); combat.enemyFlash = 1; };
  // Reset battle-scene state on village/region change or new run.
  Render.resetCombat = function () {
    combat.playerSwing = 0;
    combat.enemySwing = 0;
    combat.enemyRecoil = 0;
    combat.enemyFlash = 0;
    combat.crewTimer = 0;
    combat.enemyTimer = 0;
  };

  // ---- Main frame --------------------------------------------------
  Render.frame = function (dtMs) {
    const dt = Math.min(0.05, dtMs / 1000);
    time += dt;
    if (!ctx) return;
    const s = G.state;
    const v = G.village;
    const reduced = s && (s.settings.reducedFx || s.settings.batterySaver);
    const reducedMotion = s && s.settings.reducedFx;

    // decay shake (off in Reduce Motion and Battery Saver)
    const sx = reduced ? 0 : (Math.random() - 0.5) * shakeMag;
    const sy = reduced ? 0 : (Math.random() - 0.5) * shakeMag;
    shakeMag *= CONFIG.SCREEN_SHAKE_DECAY;
    if (shakeMag < 0.2 || reduced) shakeMag = 0;

    // refresh the measured layout every ~0.35s (HUD can grow: banners, repair)
    const lkey = W + "x" + H;
    if (!lay || lkey !== layKey || time - layAt > 0.35) {
      lay = computeLayout();
      layKey = lkey;
      layAt = time;
    }
    const ly = lay;

    ctx.save();
    ctx.translate(sx, sy);

    drawBackground(ly);
    drawMist(dt, reduced);
    rebuildWeather(v ? v.region : 0);
    drawWeather(dt, reduced);
    drawPlate(v, ly);
    drawTarget(v, ly);
    drawTapHint(ly);
    drawShip(dt, ly);
    updateCombat(v, dt);
    drawCombatants(v, ly);
    drawAuras(dt);

    // particles (reduced motion skips the heavy burst trails, keeps damage numbers)
    if (!reducedMotion) {
      updateSparks(dt);
      drawSparks();
      updateDebris(dt, reduced);
      drawDebris();
      updateRings(dt);
      drawRings();
      updateShockwaves(dt);
      drawShockwaves();
    }
    updateFloaters(dt);
    drawFloaters();

    // full-screen overlays (on top)
    drawOverlays(dt, reducedMotion, ly);

    ctx.restore();

    // aura decay (for visual lerp)
    if (s) {
      auraState.berserk *= 0.96;
      auraState.valkyrie *= 0.96;
      if (s.abilities.shield.activeLeft > 0) auraState.shield = Math.min(1, auraState.shield + dt * 4);
      else auraState.shield *= 0.9;
    }
  };

  function regionArtName(region) {
    const art = DATA.regionArt(region).art;
    return images[art] ? art : "scene_village";
  }
  function artKey() {
    const v = G.village;
    if (v && v.isBoss && images["scene_bosslair"]) return "scene_bosslair";
    return regionArtName(v ? v.region : 0);
  }

  function drawBackground(ly) {
    const key = artKey();
    const im = images[key];
    ctx.imageSmoothingEnabled = false;
    if (im && imgReady[key]) {
      // cover-fit the chunky pixel scene with nearest-neighbour scaling
      const iw = im.naturalWidth, ih = im.naturalHeight;
      const scale = Math.max(W / iw, H / ih);
      const dw = iw * scale, dh = ih * scale;
      ctx.drawImage(im, Math.round((W - dw) / 2), Math.round((H - dh) / 2), Math.round(dw), Math.round(dh));
    } else {
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, W, H);
    }
    const isBossScene = !!(G.village && G.village.isBoss);
    // flat dark band behind the village plate; below the ground line sits a
    // solid dark "tap deck" where the thumb rests, so no scene art hides there.
    // The scene between plate and ground line stays clear and shows the art.
    ctx.fillStyle = "rgba(0,0,0,0.62)";
    ctx.fillRect(0, 0, W, ly.plateBottom);
    ctx.fillStyle = isBossScene ? "#490000" : "#240000";
    ctx.fillRect(0, ly.groundY, W, Math.max(0, H - ly.groundY));
    // thin divider under the plate, ground line and lit deck lip
    pxRect(0, ly.plateBottom - 2, W, 2, "#6d6d6d");
    pxRect(0, ly.groundY, W, 3, "#000000");
    pxRect(0, ly.groundY + 3, W, 2, isBossScene ? "#db2400" : "#924900");
    // vignette so the painted scene frames the fight
    const _vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.max(W, H) * 0.78);
    _vg.addColorStop(0, "rgba(0,0,0,0)");
    _vg.addColorStop(1, "rgba(0,0,0,0.38)");
    ctx.fillStyle = _vg;
    ctx.fillRect(0, 0, W, H);
    // deck planks: low-contrast seams and short joint ticks
    const deckTop = ly.groundY + 5, deckBot = Math.min(ly.bottomLimit, H);
    const rows = 3;
    if (deckBot - deckTop > 18) {
      for (let r = 1; r < rows; r++) pxRect(0, Math.round(deckTop + (deckBot - deckTop) * r / rows), W, 1, "#492400");
      for (let r = 0; r < rows; r++) {
        const y0 = Math.round(deckTop + (deckBot - deckTop) * r / rows) + 2;
        const y1 = Math.round(deckTop + (deckBot - deckTop) * (r + 1) / rows) - 1;
        for (let x = (r % 2 ? 26 : 58); x < W; x += 64) pxRect(x, y0, 1, Math.max(0, y1 - y0), "#492400");
      }
    }
    // boss lair: flaring torch glow on both sides of the scene
    if (isBossScene) {
      const flick = 0.7 + Math.sin(time * 9) * 0.18 + Math.sin(time * 17.3) * 0.12;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const tg = ctx.createRadialGradient(W * 0.12, H * 0.45, 4, W * 0.12, H * 0.45, W * 0.28);
      tg.addColorStop(0, "rgba(255,146,36," + (0.22 * flick) + ")");
      tg.addColorStop(1, "rgba(255,92,36,0)");
      ctx.fillStyle = tg; ctx.fillRect(0, 0, W, H);
      const tg2 = ctx.createRadialGradient(W * 0.88, H * 0.45, 4, W * 0.88, H * 0.45, W * 0.28);
      tg2.addColorStop(0, "rgba(255,146,36," + (0.22 * flick) + ")");
      tg2.addColorStop(1, "rgba(255,92,36,0)");
      ctx.fillStyle = tg2; ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  function drawMist(dt, reduced) {
    const n = reduced ? 8 : mist.length;
    ctx.save();
    ctx.fillStyle = "#b6dbff";
    for (let i = 0; i < n; i++) {
      const m = mist[i];
      m.x += m.s * dt * 6;
      if (m.x > 1.2) m.x = -0.2;
      ctx.globalAlpha = m.a * 1.5;
      const px = Math.round(m.x * W / 4) * 4;
      const py = Math.round((H * 0.5 + m.y * H * 0.45) / 6) * 6;
      ctx.fillRect(px, py, 16, 3);
      ctx.fillRect(px + 8, py - 3, 8, 3);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // ---- Weather (per region) ---------------------------------------
  function rebuildWeather(region) {
    if (region === weatherRegion) return;
    weatherRegion = region;
    const cfg = DATA.weatherFor(region);
    weather = [];
    if (!cfg || cfg.count <= 0) return;
    for (let i = 0; i < cfg.count; i++) {
      weather.push({ x: Math.random(), y: Math.random(), v: 0.4 + Math.random() * 0.8, s: 1 + Math.random() * 1.5 });
    }
  }
  function drawWeather(dt, reduced) {
    if (weatherRegion < 0) return;
    const cfg = DATA.weatherFor(weatherRegion);
    if (!cfg || cfg.count <= 0) return;
    const batt = G.state && G.state.settings && G.state.settings.batterySaver;
    const factor = batt ? 0.15 : (reduced ? 0.4 : 1);
    const count = Math.floor(weather.length * factor);
    ctx.save();
    ctx.strokeStyle = cfg.color;
    ctx.fillStyle = cfg.color;
    ctx.lineWidth = 2;
    for (let i = 0; i < count; i++) {
      const p = weather[i];
      p.y += cfg.speed * p.v * dt * 0.9;
      p.x += cfg.wind * p.v * dt * 0.5;
      if (p.y > 1.05) { p.y = -0.05; p.x = Math.random(); }
      if (p.x > 1.05) p.x = -0.05;
      if (p.x < -0.05) p.x = 1.05;
      const x = p.x * W, y = p.y * H;
      if (cfg.len > 0) {
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - cfg.wind * cfg.len, y + cfg.len);
        ctx.stroke();
      } else {
        ctx.globalAlpha = (cfg.glow ? 0.8 : 0.5) * p.s;
        ctx.fillStyle = cfg.color;
        ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    if (cfg.lightning && !reduced) {
      lightningTimer -= dt;
      if (lightningTimer <= 0) { lightning = 0.5; lightningTimer = 3 + Math.random() * 6; }
      if (lightning > 0) {
        lightning -= dt * 1.5;
        ctx.fillStyle = "rgba(182,219,255," + Math.max(0, lightning) * 0.5 + ")";
        ctx.fillRect(0, 0, W, H);
      }
    }
  }

  // ---- Shockwaves (level-up etc.) ---------------------------------
  function updateShockwaves(dt) {
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const w = shockwaves[i];
      w.r += dt * 900;
      w.life -= dt * 1.4;
      if (w.life <= 0) shockwaves.splice(i, 1);
    }
  }
  function drawShockwaves() {
    for (let i = 0; i < shockwaves.length; i++) {
      const w = shockwaves[i];
      ctx.globalAlpha = Math.max(0, w.life);
      pxRing(w.x, w.y, Math.max(0, w.r - 3), w.r + 3, w.color, 6);
    }
    ctx.globalAlpha = 1;
  }

  // ---- Full-screen overlays (status stack, boss banner, combo, flash, wipe) ----
  function drawOverlays(dt, reducedMotion, ly) {
    const rt = G.runtime;
    const v = G.village;
    if (!rt) return;
    ly = ly || getLayout();
    // status stack under the plate; it must stop above the fighters' heads
    // (allowing for their one-cell bob) so it never covers them on short screens
    const limit = Math.round(ly.groundY - ly.cell * HERO.length - 4);
    let oy = ly.plateBottom + 6;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // boss intro banner: slides in over the scene, clear of the HUD
    if (rt.bossBanner > 0 && v && v.isBoss) {
      const t = 1.5 - rt.bossBanner;
      const inP = Math.min(1, t / 0.35);
      const outP = rt.bossBanner < 0.4 ? rt.bossBanner / 0.4 : 1;
      const a = Math.min(inP, outP);
      const slide = (1 - inP) * 60;
      const bh = Math.max(44, Math.min(64, limit - oy));
      const by = oy + slide;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = "rgba(73,0,0,0.9)";
      ctx.fillRect(0, by, W, bh);
      ctx.fillStyle = "#ff4924";
      ctx.fillRect(0, by, W, 3);
      ctx.fillRect(0, by + bh - 3, W, 3);
      ctx.fillStyle = "#ffdb92";
      ctx.font = "bold " + Math.max(13, Math.floor(W * 0.04)) + "px " + F_TITLE;
      ctx.fillText("BOSS LAIR", W / 2, by + Math.round(bh * 0.36));
      ctx.font = "bold " + Math.max(10, Math.floor(W * 0.03)) + "px " + F_UI;
      ctx.fillStyle = "#ffdb92";
      ctx.fillText(String(v.name || "").toUpperCase(), W / 2, by + Math.round(bh * 0.72));
      ctx.restore();
      oy += bh + 8;
    }

    // boss state pill (stagger / enrage / heavy-strike tell) under the HP bar
    if (v && v.isBoss) {
      let label = "", bg = "#490000", border = "#db2400", fg = "#ffffff";
      if (v.stagger > 0) { label = "STAGGERED - BURST NOW!"; bg = "#002400"; border = "#49db49"; fg = "#b6db6d"; }
      else if (v.fury) { label = "ENRAGED - DEFENSES FURIOUS!"; bg = "#490000"; border = "#db2400"; fg = "#ff6d49"; }
      else if (v.tell > 0) {
        const inWin = v.tell <= CONFIG.BOSS_BRACE_WINDOW_S && !v.braced;
        label = v.braced ? "BRACED!" : (inWin ? "BRACE NOW - TAP!" : "HEAVY STRIKE " + v.tell.toFixed(1) + "s");
        bg = v.braced ? "#006d00" : (inWin ? "#920000" : "#490000");
        border = v.braced ? "#49db49" : (inWin ? "#ffdb24" : "#db2400");
        fg = v.braced ? "#b6db6d" : (inWin ? "#ffdb92" : "#ffffff");
      }
      if (label && oy + 22 <= limit) {
        ctx.font = "bold " + Math.max(10, Math.floor(W * 0.028)) + "px " + F_UI;
        const tw = Math.round(ctx.measureText(label).width + 18);
        const bx = Math.round(W / 2 - tw / 2), by = Math.round(oy);
        pxRect(bx - 2, by - 2, tw + 4, 24, "#000000");
        pxRect(bx, by, tw, 20, bg);
        ctx.strokeStyle = border;
        ctx.lineWidth = 2;
        ctx.strokeRect(bx + 1, by + 1, tw - 2, 18);
        ctx.fillStyle = fg;
        ctx.fillText(label, W / 2, by + 10);
        oy += 23;
      }
    }

    // Plunder Frenzy: burning ember vignette that intensifies with stacks
    if (rt.frenzy > 0) {
      const f = rt.frenzy / CONFIG.FRENZY_MAX_STACKS;
      const flick = 0.85 + Math.sin(time * 11) * 0.08 + Math.sin(time * 23.7) * 0.07;
      const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * (0.44 - f * 0.06), W / 2, H / 2, Math.max(W, H) * 0.78);
      vg.addColorStop(0, "rgba(255,73,36,0)");
      vg.addColorStop(1, "rgba(255," + Math.floor(120 - f * 60) + ",30," + (0.10 + f * 0.22) * flick + ")");
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
      // rising embers, denser at higher stacks (skipped in Reduce Motion / Battery Saver)
      if (!reducedMotion) {
        if (!drawOverlays._embers) drawOverlays._embers = [];
        const em = drawOverlays._embers;
        const want = Math.floor(6 + f * 26);
        while (em.length < want) em.push({ x: Math.random(), y: 1 + Math.random() * 0.2, s: 1 + Math.random() * 2, vx: (Math.random() - 0.5) * 0.04, vy: 0.06 + Math.random() * 0.12 });
        ctx.save();
        for (let i = em.length - 1; i >= 0; i--) {
          const p = em[i];
          p.y -= p.vy * dt; p.x += p.vx * dt + Math.sin(time * 3 + i) * 0.0004;
          if (p.y < -0.05) { if (em.length > want) { em.splice(i, 1); continue; } p.y = 1.02; p.x = Math.random(); }
          ctx.globalAlpha = Math.min(0.8, 0.25 + f * 0.5) * Math.min(1, p.y * 3);
          ctx.fillStyle = i % 3 ? "#ff9224" : "#ffdb24";
          const es = Math.max(2, Math.round(p.s * (1 + f * 0.6) * 2));
          ctx.fillRect(Math.round(p.x * W), Math.round(p.y * H), es, es);
        }
        ctx.restore();
      }
    }

    // tap combo: hits + multiplier + draining window bar (first after the boss
    // state pill: it is the direct feedback while tapping)
    if (rt.combo > 1 && oy + 12 <= limit) {
      const mult = Math.min(CONFIG.COMBO_MULT_CAP, 1 + rt.combo * CONFIG.COMBO_MULT_PER_HIT);
      const cx = W / 2, cy = oy + 6;
      const heat = Math.min(1, rt.combo / 100);
      const full = oy + 22 <= limit; // room for the draining bar too
      ctx.save();
      ctx.globalAlpha = Math.min(1, rt.combo / 5);
      ctx.font = "bold " + (9 + Math.floor(heat * 3)) + "px " + F_TITLE;
      ctx.fillStyle = "#000000";
      ctx.fillText(rt.combo + " HITS " + mult.toFixed(2) + "x", cx + 2, cy + 2);
      ctx.fillStyle = heat > 0.6 ? "#ff6d49" : "#ffdb24";
      ctx.fillText(rt.combo + " HITS " + mult.toFixed(2) + "x", cx, cy);
      if (full) {
        const bw = 120, bf = Math.max(0, rt.comboTimer / (CONFIG.COMBO_WINDOW_MS / 1000));
        ctx.fillStyle = "#000000";
        ctx.fillRect(cx - bw / 2 - 2, cy + 8, bw + 4, 8);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(cx - bw / 2, cy + 10, bw, 4);
        ctx.fillStyle = heat > 0.6 ? "#db2400" : "#ffdb24";
        ctx.fillRect(cx - bw / 2, cy + 10, bw * bf, 4);
      }
      ctx.restore();
      oy += full ? 25 : 15;
    }

    // Plunder Frenzy banner: stacks + draining window bar (vignette above always shows)
    if (rt.frenzy > 0 && oy + 26 <= limit) {
      const bx = W / 2, by = oy + 10;
      const maxed = rt.frenzy >= CONFIG.FRENZY_MAX_STACKS;
      const pulse = maxed ? 1 + Math.sin(time * 8) * 0.05 : 1;
      const frenzyWindow = (window.Sys && Sys.frenzyWindowS) ? Sys.frenzyWindowS() : CONFIG.FRENZY_WINDOW_S;
      const label = "PLUNDER FRENZY X" + rt.frenzy;
      ctx.save();
      ctx.translate(bx, by); ctx.scale(pulse, pulse);
      ctx.font = "bold " + Math.max(9, Math.floor(W * 0.026)) + "px " + F_TITLE;
      const tw = ctx.measureText(label).width + 24;
      ctx.fillStyle = "rgba(36,0,0,0.9)";
      ctx.fillRect(-tw / 2, -10, tw, 20);
      ctx.strokeStyle = maxed ? "#ffdb24" : "#db2400";
      ctx.lineWidth = 3; ctx.strokeRect(-tw / 2 + 1.5, -8.5, tw - 3, 17);
      ctx.fillStyle = maxed ? "#ffdb24" : "#ff9224";
      ctx.fillText(label, 0, 1);
      // draining time bar under the banner
      const bw2 = tw - 20, frac = Math.max(0, rt.frenzyTimer / frenzyWindow);
      ctx.fillStyle = "#000000";
      ctx.fillRect(-bw2 / 2 - 1, 11, bw2 + 2, 5);
      ctx.fillStyle = frac < 0.3 ? "#ff4924" : "#ffdb49";
      ctx.fillRect(-bw2 / 2, 12, bw2 * frac, 3);
      ctx.restore();
      oy += 29;
    }

    // ability ribbon: names the power currently in effect
    const abilState = G.state && G.state.abilities;
    if (abilState) {
      let aid = null;
      Object.keys(abilState).forEach(function (id) { if (abilState[id].activeLeft > 0) aid = id; });
      if (aid && oy + 20 <= limit) {
        const aname = (CONFIG.ABILITIES[aid] ? CONFIG.ABILITIES[aid].name : aid).toUpperCase();
        const acol = ABILITY_TINT[aid] || "#ffdb24";
        ctx.save();
        ctx.font = "bold " + Math.max(10, Math.floor(W * 0.03)) + "px " + F_TITLE;
        const atw = Math.round(ctx.measureText(aname).width + 20);
        const aby = Math.round(oy);
        pxRect(Math.round(W / 2 - atw / 2), aby, atw, 18, "rgba(0,0,0,0.85)");
        ctx.fillStyle = acol; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(aname, W / 2, aby + 9);
        ctx.restore();
        oy += 22;
      }
    }

    if (rt.flash > 0 && !reducedMotion) {
      ctx.fillStyle = "rgba(255,255,182," + Math.min(0.5, rt.flash * 0.6) + ")";
      ctx.fillRect(0, 0, W, H);
    }
    if (rt.regionWipe > 0) {
      const a = rt.regionWipe / 0.7;
      const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.1, W / 2, H / 2, H * 0.8);
      g.addColorStop(0, "rgba(255,255,182,0)");
      g.addColorStop(1, "rgba(255,255,182," + a * 0.5 + ")");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
  }

  // enemy sprite, pixel size and centre: the boss looms one step bigger when
  // the open scene and the screen edge leave room for his 36-row map
  // bosses and rival Jarl duels both use the big lord sprite
  function foeBig(v) { return !!(v && (v.isBoss || v.isDuel)); }
  function foeMap(v) { return foeBig(v) ? BOSS : RAIDER; }
  function foeX(v) { return Math.round(W * (foeBig(v) ? 0.75 : 0.82)); }
  function foeCell(v, ly) {
    if (!foeBig(v)) return ly.cell;
    const fitH = Math.floor((ly.groundY - ly.plateBottom - 14) / BOSS.length);
    const fitW = Math.floor((W - 8 - foeX(v)) / (BOSS[0].length / 2));
    return Math.max(ly.cell, Math.min(ly.cell + 1, fitH, fitW));
  }

  function hpColor(frac) {
    if (frac > 0.5) return "#49db49";
    if (frac > 0.25) return "#ffdb24";
    return "#db2400";
  }

  // --- Battle scene: visible combatants & attack animations ---------
  function updateCombat(v, dt) {
    const s = G.state;
    const d = G.derived;
    // decay swings
    if (combat.playerSwing > 0) combat.playerSwing = Math.max(0, combat.playerSwing - dt * 2.2);
    if (combat.enemySwing > 0) combat.enemySwing = Math.max(0, combat.enemySwing - dt * 2.2);
    if (combat.enemyRecoil > 0) combat.enemyRecoil = Math.max(0, combat.enemyRecoil - dt * 4);
    if (combat.enemyFlash > 0) combat.enemyFlash = Math.max(0, combat.enemyFlash - dt * 6);
    // crew attack rhythm: a visible strike on each crew interval
    if (d && s) {
      combat.crewTimer += dt;
      const iv = Math.max(0.35, d.crewInterval || 1);
      if (combat.crewTimer >= iv) {
        combat.crewTimer = 0;
        combat.playerSwing = Math.max(combat.playerSwing, 0.2);
        const ly = getLayout();
        const cx = foeX(v), cy = ly.groundY - Math.round(foeMap(v).length * foeCell(v, ly) * 0.55);
        const reducedFx = !!(s.settings && (s.settings.reducedFx || s.settings.batterySaver));
        if (G.fx && !reducedFx) G.fx.burst(cx, cy, skinAccent(), 6);
      }
    }
    // enemy attack rhythm: a visible swing on a steady cadence
    combat.enemyTimer += dt;
    if (combat.enemyTimer >= 1.1) {
      combat.enemyTimer = 0;
      Render.swingEnemy();
    }
  }

  // ---- Village plate: name, modifier tag, HP bar (kept out of the fight) ----
  function drawPlate(v, ly) {
    if (!v) return;
    const cx = W / 2;
    const isBoss = v.isBoss;
    const name = String(v.name || "").toUpperCase();
    const modLabel = (v.mod && v.mod.id && v.mod.id !== "none") ? String(v.mod.name || "").toUpperCase() : "";
    const coin = !!(window.Sys && Sys.isCacheVillage && Sys.isCacheVillage(v.region, v.index) && !isBoss);
    const mFont = "bold " + Math.max(8, Math.round(9 * ly.U)) + "px " + F_UI;
    let nSize = Math.max(8, Math.round(10 * ly.U));
    let mw = 0;
    if (modLabel) {
      ctx.font = mFont;
      mw = Math.ceil(ctx.measureText(modLabel).width) + 10;
    }
    ctx.font = "bold " + nSize + "px " + F_TITLE;
    let nw = Math.ceil(ctx.measureText(name).width);
    const coinW = coin ? 16 : 0;
    const maxW = W - 12;
    let total = coinW + nw + (mw ? 8 + mw : 0);
    if (total > maxW && nw > 0) {
      nSize = Math.max(6, Math.floor(nSize * Math.max(20, maxW - coinW - (mw ? 8 + mw : 0)) / nw));
      ctx.font = "bold " + nSize + "px " + F_TITLE;
      nw = Math.ceil(ctx.measureText(name).width);
      total = coinW + nw + (mw ? 8 + mw : 0);
    }
    let x = Math.round(cx - total / 2);
    const ny = ly.nameY;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    if (coin) {
      const bob = Math.round(Math.sin(time * 3)) * 2;
      drawSprite(COIN, x + 7, ny + 4 + bob, 2);
      x += coinW;
    }
    // carved wooden sign behind the village name
    pxRect(x - 6, ny - nSize / 2 - 4, nw + 12, nSize + 8, "#492400");
    pxRect(x - 4, ny - nSize / 2 - 2, nw + 8, nSize + 4, "#240000");
    ctx.font = "bold " + nSize + "px " + F_TITLE;
    ctx.fillStyle = "#000000";
    ctx.fillText(name, x + 1, ny + 1);
    ctx.fillStyle = isBoss ? "#ff9224" : "#ffdb24";
    ctx.fillText(name, x, ny);
    x += nw;
    if (modLabel) {
      x += 8;
      const th = 16, ty = Math.round(ny - th / 2);
      pxRect(x, ty, mw, th, "#000024");
      ctx.strokeStyle = v.fury ? "#db2400" : "#ffdb24";
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, ty + 1, mw - 2, th - 2);
      ctx.font = mFont;
      ctx.fillStyle = v.fury ? "#ff6d49" : "#ffdb24";
      ctx.textAlign = "center";
      ctx.fillText(modLabel, x + mw / 2, ny + 1);
      ctx.textAlign = "left";
    }

    // village HP bar with the numbers inside (same style as the longship bar)
    const bw = ly.barW, bh = ly.barH, bx = Math.round(cx - bw / 2), by = ly.barY;
    const frac = Math.max(0, Math.min(1, v.hp / v.maxHp));
    pxRect(bx - 4, by - 4, bw + 8, bh + 8, "#000000");
    pxRect(bx - 2, by - 2, bw + 4, bh + 4, "#ffffff");
    pxRect(bx, by, bw, bh, "#000024");
    pxRect(bx, by, Math.round(bw * frac), bh, hpColor(frac));
    ctx.fillStyle = "#000000";
    for (let sx = bx + 8; sx < bx + bw; sx += 8) ctx.fillRect(sx, by, 1, bh);
    const hpTxt = (isBoss ? "BOSS " : v.isDuel ? "RIVAL " : "") + formatNum(Math.max(0, v.hp)) + " / " + formatNum(v.maxHp);
    ctx.textAlign = "center";
    ctx.font = "bold " + Math.max(9, Math.round(10 * ly.U)) + "px " + F_UI;
    ctx.fillStyle = "#000000";
    ctx.fillText(hpTxt, cx + 1, by + bh / 2 + 2);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(hpTxt, cx, by + bh / 2 + 1);
  }

  // --- Battle scene: visible combatants & attack animations ---------
  function drawCombatants(v, ly) {
    if (!v) return;
    ly = ly || getLayout();
    const floorY = ly.groundY;
    const reduced = G.state && G.state.settings && (G.state.settings.reducedFx || G.state.settings.batterySaver);

    // Viking chieftain on the left: horned helm, fur mantle, round shield and
    // bearded axe. Two-frame bob, lunges on a swing; the axe is drawn first so
    // the fist grips the haft.
    const cell = ly.cell;
    const vx = Math.round(W * 0.18);
    const bob = reduced ? 0 : (Math.sin(time * 3) > 0.4 ? 1 : 0);
    const vy = floorY - bob * cell;
    const hitP = combat.playerSwing > 0.08;
    const hx = vx + (hitP ? cell * 2 : 0);
    // ability moment: a tinted palette recolours the hero and his axe
    const abil = G.state && G.state.abilities;
    let heroPal = null;
    if (abil) {
      if (abil.berserk.activeLeft > 0) heroPal = BERSERK_PAL;
      else if (abil.valkyrie.activeLeft > 0) heroPal = VALKYRIE_PAL;
    }
    pxRect(vx - cell * 12, floorY - 1, cell * 24, 4, "rgba(0,0,0,0.5)");
    drawSprite(AXE, hx + cell * 14, vy - cell * 2 - (hitP ? cell * 2 : 0), cell, heroPal);
    drawSprite(HERO, hx, vy, cell, heroPal);

    // Warband on the deck: one small model per hired specialist type.
    // Berserkers lunge, archers loose arrows at the foe, shieldmaidens raise
    // a shield during a boss wind-up or enemy swing.
    const units = (G.state && G.state.units) || {};
    const crewCell = cell - 1; // cell is never below 2
    const fxX = foeX(v);
    const foeTopY = floorY - Math.round(foeMap(v).length * foeCell(v, ly) * 0.55);
    const arrows = [];
    let ci = 0;
    for (const t of CREW_TYPES) {
      if (Roster.count(units[t.key]) <= 0) continue;
      // compact spacing (12 crew pixels) keeps all three models on the deck
      // between the chieftain and a boss even on a 320px-wide phone
      let ccx = vx + cell * 16 + ci * crewCell * 12;
      if (t.key === "berserker" && !reduced) {
        const ph = (time * 1.8 + ci * 0.4) % 1;
        if (ph < 0.25) ccx += Math.round(Math.sin((ph / 0.25) * Math.PI) * crewCell * 2);
      }
      if (t.key === "archer") {
        const ph = (time * 1.15 + ci * 0.3) % 1;
        if (ph > 0.05 && ph < 0.85) {
          const f = (ph - 0.05) / 0.8;
          const sx = ccx + crewCell * 7, sy = floorY - crewCell * 11;
          arrows.push({ x: Math.round(sx + (fxX - sx) * f), y: Math.round(sy + (foeTopY - sy) * f) });
        }
      }
      const guard = t.key === "shieldmaiden" && !reduced && ((v.isBoss && v.tell > 0) || combat.enemySwing > 0.08);
      if (guard) ccx += crewCell * 2;
      const cbob = reduced ? 0 : (Math.sin(time * 3 + ci * 1.3) > 0.5 ? 1 : 0);
      pxRect(ccx - crewCell * 6, floorY - 1, crewCell * 12, 3, "rgba(0,0,0,0.4)");
      drawSprite(t.map, ccx, floorY - cbob * crewCell, crewCell);
      if (guard) {
        // round shield held up in front
        const sx = ccx + crewCell * 5, sy = floorY - crewCell * 12;
        pxRect(sx, sy, crewCell * 5, crewCell * 8, "#492400");
        pxRect(sx + 1, sy + crewCell, crewCell * 3, crewCell * 6, "#b6dbff");
        pxRect(sx + 2, sy + crewCell * 3, crewCell, crewCell * 2, "#ffdb24");
      }
      ci++;
    }

    // Enemy on the right, facing left: an iron raider, or the boss warlord with
    // gold horns, spiked pauldrons and a great double axe (bigger; lunges too)
    const isBoss = !!v.isBoss;
    const ecell = foeCell(v, ly);
    const ex = foeX(v);
    const ebob = reduced ? 0 : (Math.sin(time * 2.6 + 1) > 0.4 ? 1 : 0);
    const ey = floorY - ebob * ecell;
    const ehit = combat.enemySwing > 0.08;
    const recoil = Math.round(combat.enemyRecoil * ecell * 6);
    const exx = ex - (ehit ? ecell * 2 : 0) + recoil;
    const shw = (isBoss ? 30 : 24) * ecell;
    pxRect(ex - shw / 2, floorY - 1, shw, 4, "rgba(0,0,0,0.5)");
    const foeAxe = isBoss ? BAXE : AXE;
    const axeX = exx - ecell * (isBoss ? 18 : 15);
    const axeY = ey - ecell * 2 - (ehit ? ecell * 2 : 0);
    drawSprite(foeAxe, axeX, axeY, ecell, null, true);
    drawSprite(foeMap(v), exx, ey, ecell, null, true);
    // hit flash: axe and body turn white for a few frames (classic 16-bit hit)
    if (combat.enemyFlash > 0.05) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.85, combat.enemyFlash);
      drawSprite(foeAxe, axeX, axeY, ecell, WHITE_PAL, true);
      drawSprite(foeMap(v), exx, ey, ecell, WHITE_PAL, true);
      ctx.restore();
    }
    // archer arrows in flight, drawn above the foe so they stay readable
    for (const a of arrows) {
      pxRect(a.x - crewCell * 2, a.y, crewCell * 3, Math.max(1, crewCell >> 1), "#ffdb92");
      pxRect(a.x + crewCell, a.y - 1, Math.max(1, crewCell >> 1), 3, "#ffffff");
    }
  }

  // ---- Tap sigil: compact rune shield on the tap deck ----------------
  function drawTarget(v, ly) {
    if (!v) return;
    const cx = W / 2;
    const cy = ly.emblemCy;
    const still = G.state && G.state.settings && (G.state.settings.reducedFx || G.state.settings.batterySaver);
    const pulse = still ? 0 : Math.sin(time * 4) * 0.03; // slow breath: invites the next tap
    const big = foeBig(v);
    const R0 = ly.R * (big ? 1.07 : 1);
    v.wobble *= 0.86;
    v.hitFlash *= 0.86;
    const R = R0 * (1 + v.wobble * 0.12 + pulse);
    const cell = 3;
    const frac = Math.max(0, v.hp / v.maxHp);
    const main = big ? "#db2400" : "#ffdb24";

    // stepped pixel disc with runic border
    pxCircle(cx, cy, R * 1.04, "#000000", cell);
    pxCircle(cx, cy, R, big ? "#920000" : "#6d2400", cell);
    pxRing(cx, cy, R * 0.85, R * 0.98, main, cell);
    pxCircle(cx, cy, R * 0.83, "#000024", cell);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + time * 0.2;
      pxRect(cx + Math.cos(a) * R * 0.915 - 2, cy + Math.sin(a) * R * 0.915 - 2, 4, 4, "#000024");
    }
    // hit flash: short pixel sparks on the rim (keeps the emblem readable)
    if (v.hitFlash > 0.05) {
      ctx.globalAlpha = Math.min(0.85, v.hitFlash);
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4 + 0.35;
        pxRect(cx + Math.cos(a) * R * 0.8 - 2, cy + Math.sin(a) * R * 0.8 - 2, 4, 4, "#ffffff");
      }
      ctx.globalAlpha = 1;
    }

    // centre sprite: skull for bosses, crossed axes for villages; scaled from
    // the resting radius so it always fits inside the dark centre disc
    const scell = Math.max(1, Math.floor((R0 * 1.5) / 16));
    drawSprite(big ? SKULL : AXES, cx, cy + 8 * scell, scell);

    // chunky HP ring
    pxRing(cx, cy, R * 1.06, R * 1.29, "#000000", cell);
    pxRing(cx, cy, R * 1.09, R * 1.26, "#6d2400", cell);
    pxRing(cx, cy, R * 1.09, R * 1.26, hpColor(frac), cell, frac);

    // boss heavy-strike tell ring around the shield (the label sits under the HP bar)
    if (v.isBoss && v.tell > 0) {
      const inWin = v.tell <= CONFIG.BOSS_BRACE_WINDOW_S && !v.braced;
      const fracT = 1 - Math.max(0, Math.min(1, v.tell / CONFIG.BOSS_TELL_WARN_S));
      pxRing(cx, cy, R * 1.33, R * 1.46, "#000000", cell);
      pxRing(cx, cy, R * 1.36, R * 1.43, inWin ? "#ffdb24" : "#db2400", cell, fracT);
      // fast white pulse while the brace window is open
      if (inWin && !still) {
        ctx.save();
        ctx.globalAlpha = 0.45 + Math.sin(time * 24) * 0.35;
        pxRing(cx, cy, R * 1.48, R * 1.56, "#ffffff", cell);
        ctx.restore();
      }
    }
  }

  // ---- "TAP" cue beside the sigil on the deck (pulses, never covers art) --
  function drawTapHint(ly) {
    if (!G.state) return;
    const still = G.state.settings && (G.state.settings.reducedFx || G.state.settings.batterySaver);
    const v = G.village;
    const brace = !!(v && v.isBoss && v.tell > 0 && v.tell <= CONFIG.BOSS_BRACE_WINDOW_S && !v.braced);
    const label = brace ? "BRACE" : "TAP";
    const cx = W / 2, cy = ly.emblemCy;
    const off = Math.round(ly.R * 1.46) + 10;
    const a = still ? 0.8 : (brace ? 0.72 + Math.sin(time * 22) * 0.28 : 0.66 + Math.sin(time * 4) * 0.24);
    ctx.save();
    ctx.globalAlpha = Math.max(0.3, Math.min(1, a));
    ctx.fillStyle = brace ? "#ffffff" : "#ffdb24";
    ctx.font = "bold 9px " + F_UI;
    ctx.textBaseline = "middle";
    ctx.textAlign = "right";
    ctx.fillText(label, cx - off - 14, cy + 1);
    ctx.textAlign = "left";
    ctx.fillText(label, cx + off + 14, cy + 1);
    // small pixel chevrons pointing at the sigil
    const lx = cx - off - 8, rx = cx + off;
    ctx.fillRect(lx, cy - 7, 4, 4); ctx.fillRect(lx + 4, cy - 3, 4, 4); ctx.fillRect(lx, cy + 1, 4, 4);
    ctx.fillRect(rx + 4, cy - 7, 4, 4); ctx.fillRect(rx, cy - 3, 4, 4); ctx.fillRect(rx + 4, cy + 1, 4, 4);
    ctx.restore();
  }

  function drawShip(dt, ly) {
    const s = G.state;
    const d = G.derived;
    if (!s || !d) return;
    const frac = Math.max(0, Math.min(1, s.shipHp / d.shipMaxHp));
    const bw = Math.round(Math.min(W - 72, 280)), bh = 16, bx = Math.round((W - bw) / 2), by = ly.shipBy;
    pxRect(bx - 4, by - 4, bw + 8, bh + 8, "#000000");
    pxRect(bx - 2, by - 2, bw + 4, bh + 4, "#ffffff");
    pxRect(bx, by, bw, bh, "#000024");
    pxRect(bx, by, bw * frac, bh, hpColor(frac));
    // small longship at the bar's prow so the ship you defend is visible
    drawSprite(LONGSHIP, bx - 18, by + bh + 2, 2);
    // segment notches
    ctx.fillStyle = "#000000";
    for (let x = bx + 8; x < bx + bw; x += 8) ctx.fillRect(x, by, 1, bh);
    ctx.font = "bold 10px " + F_UI;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const label = "LONGSHIP " + Math.ceil(s.shipHp) + "/" + Math.ceil(d.shipMaxHp);
    ctx.fillStyle = "#000000"; ctx.fillText(label, W / 2 + 1, by + bh / 2 + 1);
    ctx.fillStyle = "#ffffff"; ctx.fillText(label, W / 2, by + bh / 2);
    if (s.abilities.shield.activeLeft > 0) {
      ctx.strokeStyle = "#24b6ff";
      ctx.lineWidth = 3;
      ctx.strokeRect(bx - 7, by - 7, bw + 14, bh + 14);
    }
  }

  function drawAuras(dt) {
    // flat Mega Drive palette tints instead of soft radial glows
    if (auraState.berserk > 0.02) {
      ctx.fillStyle = "rgba(219,36,0," + (0.22 * auraState.berserk) + ")";
      ctx.fillRect(0, 0, W, H);
    }
    if (auraState.valkyrie > 0.02) {
      ctx.fillStyle = "rgba(36,182,255," + (0.22 * auraState.valkyrie) + ")";
      ctx.fillRect(0, 0, W, H);
    }
  }

  function updateSparks(dt) {
    const reduced = G.state && G.state.settings.reducedFx;
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.x += p.vx; p.y += p.vy;
      p.vy += p.coin ? 0.02 : 0.004;
      p.life -= dt * (reduced ? 3 : p.coin ? 1.1 : 1.6);
      if (p.life <= 0) sparks.splice(i, 1);
    }
  }
  function drawSparks() {
    for (let i = 0; i < sparks.length; i++) {
      const p = sparks[i];
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      const sz = Math.max(2, Math.round(p.size * p.life));
      ctx.fillRect(Math.round(p.x - sz / 2), Math.round(p.y - sz / 2), sz, sz);
    }
    ctx.globalAlpha = 1;
  }
  function updateDebris(dt, reduced) {
    for (let i = debris.length - 1; i >= 0; i--) {
      const p = debris[i];
      p.x += p.vx; p.y += p.vy;
      p.vy += 0.14;          // heavy gravity — chunks feel weighty
      p.vx *= 0.995;
      p.rot += p.vr;
      p.life -= dt * (reduced ? 2.4 : 0.8);
      if (p.life <= 0 || p.y > H + 60) debris.splice(i, 1);
    }
  }
  function drawDebris() {
    for (let i = 0; i < debris.length; i++) {
      const p = debris[i];
      const a = Math.max(0, Math.min(1, p.life * 1.4));
      const s = Math.round(p.size);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
      ctx.fillStyle = p.edge;
      ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, 2);
    }
    ctx.globalAlpha = 1;
  }
  function updateRings(dt) {
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.r += dt * 260; r.life -= dt * 2.2;
      if (r.life <= 0) rings.splice(i, 1);
    }
  }
  function drawRings() {
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      ctx.globalAlpha = Math.max(0, r.life);
      pxRing(r.x, r.y, Math.max(0, r.r - 2), r.r + 2, r.color, 4);
    }
    ctx.globalAlpha = 1;
  }
  function updateFloaters(dt) {
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      f.x += f.vx; f.y += f.vy;
      f.life -= dt / (CONFIG.FLOATER_LIFE_MS / 1000);
      if (f.life <= 0) floaters.splice(i, 1);
    }
  }
  function drawFloaters() {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < floaters.length; i++) {
      const f = floaters[i];
      const a = Math.max(0, f.life);
      ctx.globalAlpha = a;
      const size = f.big ? 26 : 18;
      ctx.font = "bold " + size + "px " + F_UI;
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(0,0,0," + (0.9 * a) + ")";
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = "rgba(0,0,0," + (0.75 * a) + ")";
      ctx.fillText(f.text, f.x + 2, f.y + 2);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

})(typeof window !== "undefined" ? window : this);

'use strict';

/**
 * 为橘柚团子（Yuzu）生成其余 7 个状态的高精度透明 SVG（512x512，脚底统一对齐 y=470），
 * 严格匹配 AI 原生 yuzu/idle.png 的奶黄质感、深棕粗描边（#4A3222）、头顶鲜绿柚子叶与晴空蓝口袋围裙。
 */

const fs = require('node:fs');
const path = require('node:path');

const OUT_DIR = path.resolve(__dirname, '..', 'src', 'renderer', 'assets', 'themes', 'yuzu');

const OUTLINE = '#4A3222';
const BODY_FILL = '#FFF4B5';
const BODY_SHADE = '#F8DA7E';
const APRON_FILL = '#81CEF4';
const APRON_SHADE = '#63B8E8';
const CHEEK = '#F7A36B';
const LEAF_LIGHT = '#8BD448';
const LEAF_DARK = '#64B235';
const WOOD_FILL = '#B56E32';
const WOOD_LIGHT = '#D58C45';
const STRAW_FILL = '#F0C05A';
const STRAW_DARK = '#D49A34';

function baseDefs() {
  return `
  <defs>
    <radialGradient id="yuzuBody" cx="38%" cy="32%" r="68%">
      <stop offset="0%" stop-color="#FFF9D2"/>
      <stop offset="68%" stop-color="${BODY_FILL}"/>
      <stop offset="100%" stop-color="${BODY_SHADE}"/>
    </radialGradient>
    <linearGradient id="apronGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#96D9FA"/>
      <stop offset="100%" stop-color="${APRON_FILL}"/>
    </linearGradient>
    <linearGradient id="glassGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#E6F8FF" stop-opacity="0.92"/>
      <stop offset="100%" stop-color="#9BDDF6" stop-opacity="0.72"/>
    </linearGradient>
    <linearGradient id="boxGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#E5B075"/>
      <stop offset="100%" stop-color="#C98D50"/>
    </linearGradient>
  </defs>`;
}

function drawFeet() {
  return `
  <path d="M180 416 C178 450, 198 470, 214 470 C230 470, 240 452, 238 424 Z" fill="url(#yuzuBody)" stroke="${OUTLINE}" stroke-width="8" stroke-linejoin="round"/>
  <path d="M274 424 C272 452, 282 470, 298 470 C314 470, 334 450, 332 416 Z" fill="url(#yuzuBody)" stroke="${OUTLINE}" stroke-width="8" stroke-linejoin="round"/>`;
}

function drawLeaf(dx = 0, dy = 0, rot = 0) {
  return `
  <g transform="translate(${256 + dx}, ${144 + dy}) rotate(${rot})">
    <path d="M0 4 C4 -26, 28 -48, 60 -52 C56 -18, 36 4, 2 8 Z" fill="${LEAF_LIGHT}" stroke="${OUTLINE}" stroke-width="8" stroke-linejoin="round"/>
    <path d="M2 6 C18 -14, 38 -30, 56 -48 C48 -20, 30 0, 2 6 Z" fill="${LEAF_DARK}" opacity="0.55"/>
    <path d="M6 2 Q28 -20 48 -38" fill="none" stroke="${OUTLINE}" stroke-width="5.5" stroke-linecap="round"/>
  </g>`;
}

function drawTorsoAndApron({ hideApronPocket = false } = {}) {
  return `
  <ellipse cx="256" cy="348" rx="108" ry="86" fill="url(#yuzuBody)" stroke="${OUTLINE}" stroke-width="8.5"/>
  <path d="M196 292 L192 328 L208 328 L210 294 Z" fill="#FFFFFF" stroke="${OUTLINE}" stroke-width="6.5" stroke-linejoin="round"/>
  <path d="M316 292 L320 328 L304 328 L302 294 Z" fill="#FFFFFF" stroke="${OUTLINE}" stroke-width="6.5" stroke-linejoin="round"/>
  <path d="M342 356 L362 346 L360 364 L340 374 Z" fill="#FFFFFF" stroke="${OUTLINE}" stroke-width="6" stroke-linejoin="round"/>
  <path d="M174 324 Q256 334 338 324 L344 414 Q256 436 168 414 Z" fill="url(#apronGrad)" stroke="${OUTLINE}" stroke-width="8" stroke-linejoin="round"/>
  <path d="M172 396 Q256 416 340 396 L342 412 Q256 432 170 412 Z" fill="${APRON_SHADE}" opacity="0.65"/>
  ${hideApronPocket ? '' : `<path d="M214 352 Q256 358 298 352 L294 388 Q256 404 218 388 Z" fill="${APRON_FILL}" stroke="${OUTLINE}" stroke-width="7" stroke-linejoin="round"/>`}`;
}

function drawHead({ tilt = 0, expr = 'happy', lookDown = false } = {}) {
  const eyeY = lookDown ? 242 : 234;
  let eyes = `
    <circle cx="206" cy="${eyeY}" r="18" fill="${OUTLINE}"/>
    <circle cx="200" cy="${eyeY - 6}" r="6.5" fill="#FFFFFF"/>
    <circle cx="212" cy="${eyeY + 6}" r="3.2" fill="#8C5934"/>
    <circle cx="306" cy="${eyeY}" r="18" fill="${OUTLINE}"/>
    <circle cx="300" cy="${eyeY - 6}" r="6.5" fill="#FFFFFF"/>
    <circle cx="312" cy="${eyeY + 6}" r="3.2" fill="#8C5934"/>`;
  let brows = '';
  let mouth = `<path d="M236 254 Q256 270 276 254" fill="none" stroke="${OUTLINE}" stroke-width="7.5" stroke-linecap="round"/>`;

  if (expr === 'curious') {
    mouth = `<ellipse cx="256" cy="260" rx="11" ry="13" fill="#E88B72" stroke="${OUTLINE}" stroke-width="7"/>`;
  } else if (expr === 'sparkle') {
    eyes = `
      <circle cx="206" cy="${eyeY}" r="20" fill="${OUTLINE}"/>
      <circle cx="199" cy="${eyeY - 7}" r="7.5" fill="#FFFFFF"/>
      <circle cx="213" cy="${eyeY + 5}" r="4" fill="#FFFFFF"/>
      <circle cx="306" cy="${eyeY}" r="20" fill="${OUTLINE}"/>
      <circle cx="299" cy="${eyeY - 7}" r="7.5" fill="#FFFFFF"/>
      <circle cx="313" cy="${eyeY + 5}" r="4" fill="#FFFFFF"/>`;
  } else if (expr === 'determined') {
    brows = `
      <path d="M188 206 L220 214" stroke="${OUTLINE}" stroke-width="7.5" stroke-linecap="round"/>
      <path d="M324 206 L292 214" stroke="${OUTLINE}" stroke-width="7.5" stroke-linecap="round"/>`;
  } else if (expr === 'cheer') {
    eyes = `
      <path d="M186 238 Q206 212 226 238" fill="none" stroke="${OUTLINE}" stroke-width="8.5" stroke-linecap="round"/>
      <path d="M286 238 Q306 212 326 238" fill="none" stroke="${OUTLINE}" stroke-width="8.5" stroke-linecap="round"/>`;
    mouth = `
      <path d="M234 252 Q256 258 278 252 C278 282, 234 282, 234 252 Z" fill="#8D3F30" stroke="${OUTLINE}" stroke-width="7" stroke-linejoin="round"/>
      <ellipse cx="256" cy="270" rx="12" ry="6" fill="#EE8368"/>`;
  } else if (expr === 'concerned') {
    brows = `
      <path d="M186 214 Q202 204 218 206" fill="none" stroke="${OUTLINE}" stroke-width="7" stroke-linecap="round"/>
      <path d="M326 214 Q310 204 294 206" fill="none" stroke="${OUTLINE}" stroke-width="7" stroke-linecap="round"/>`;
    mouth = `<path d="M236 264 Q246 254 256 264 Q266 274 276 264" fill="none" stroke="${OUTLINE}" stroke-width="7" stroke-linecap="round"/>`;
  } else if (expr === 'calm') {
    mouth = `<path d="M240 256 Q256 268 272 256" fill="none" stroke="${OUTLINE}" stroke-width="7" stroke-linecap="round"/>`;
  }

  return `
  <g transform="rotate(${tilt}, 256, 232)">
    ${drawLeaf(0, 0, tilt * 0.4)}
    <ellipse cx="256" cy="226" rx="128" ry="96" fill="url(#yuzuBody)" stroke="${OUTLINE}" stroke-width="8.5"/>
    <ellipse cx="182" cy="176" rx="22" ry="11" transform="rotate(-34, 182, 176)" fill="#FFFFFF" opacity="0.88"/>
    <circle cx="158" cy="198" r="7" fill="#FFFFFF" opacity="0.82"/>
    <ellipse cx="168" cy="260" rx="22" ry="12" fill="${CHEEK}" opacity="0.9"/>
    <ellipse cx="344" cy="260" rx="22" ry="12" fill="${CHEEK}" opacity="0.9"/>
    ${brows}
    ${eyes}
    ${mouth}
  </g>`;
}

function drawBroom({ x = 386, y = 320, rot = 0, scale = 1 } = {}) {
  return `
  <g transform="translate(${x}, ${y}) rotate(${rot}) scale(${scale})">
    <rect x="-10" y="-145" width="20" height="162" rx="10" fill="${WOOD_FILL}" stroke="${OUTLINE}" stroke-width="7.5"/>
    <rect x="-4" y="-136" width="5" height="142" rx="2.5" fill="${WOOD_LIGHT}" opacity="0.7"/>
    <rect x="-19" y="14" width="38" height="16" rx="7" fill="${STRAW_DARK}" stroke="${OUTLINE}" stroke-width="7"/>
    <path d="M-18 30 L-44 128 L-24 124 L-16 136 L2 128 L18 136 L26 122 L44 128 L18 30 Z" fill="${STRAW_FILL}" stroke="${OUTLINE}" stroke-width="7.5" stroke-linejoin="round"/>
    <path d="M-10 42 L-22 114 M2 42 L4 120 M14 42 L24 112" stroke="${OUTLINE}" stroke-width="4.5" stroke-linecap="round"/>
  </g>`;
}

function drawStar(cx, cy, r = 20) {
  const ir = r * 0.38;
  const pts = [
    [cx, cy - r], [cx + ir, cy - ir], [cx + r, cy], [cx + ir, cy + ir],
    [cx, cy + r], [cx - ir, cy + ir], [cx - r, cy], [cx - ir, cy - ir]
  ].map((p) => p.join(',')).join(' ');
  return `<polygon points="${pts}" fill="#FFE052" stroke="${OUTLINE}" stroke-width="6" stroke-linejoin="round"/>`;
}

const POSES = {
  scanning: `
    ${drawFeet()}
    ${drawTorsoAndApron()}
    <path d="M342 308 C374 324, 386 356, 366 370 C350 380, 326 358, 324 334 Z" fill="url(#yuzuBody)" stroke="${OUTLINE}" stroke-width="8" stroke-linejoin="round"/>
    ${drawHead({ tilt: -3, expr: 'curious' })}
    <g transform="translate(132, 232) rotate(-14)">
      <rect x="-11" y="64" width="22" height="72" rx="11" fill="${WOOD_FILL}" stroke="${OUTLINE}" stroke-width="7.5"/>
      <circle cx="0" cy="0" r="66" fill="${WOOD_FILL}" stroke="${OUTLINE}" stroke-width="8"/>
      <circle cx="0" cy="0" r="50" fill="url(#glassGrad)" stroke="${OUTLINE}" stroke-width="6.5"/>
      <path d="M-30 -24 A36 36 0 0 1 12 -36" fill="none" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round" opacity="0.9"/>
      <circle cx="-34" cy="-6" r="5" fill="#FFFFFF" opacity="0.85"/>
    </g>
    <ellipse cx="144" cy="336" rx="22" ry="18" fill="url(#yuzuBody)" stroke="${OUTLINE}" stroke-width="7.5"/>
  `,
  confirm: `
    ${drawFeet()}
    ${drawTorsoAndApron({ hideApronPocket: true })}
    ${drawHead({ tilt: 0, expr: 'sparkle' })}
    <g transform="translate(256, 362)">
      <rect x="-56" y="-58" width="46" height="44" rx="4" transform="rotate(-8, -33, -36)" fill="#FFFDF5" stroke="${OUTLINE}" stroke-width="6.5"/>
      <rect x="-18" y="-66" width="54" height="48" rx="4" transform="rotate(4, 9, -42)" fill="#F9E8C9" stroke="${OUTLINE}" stroke-width="6.5"/>
      <rect x="18" y="-54" width="42" height="42" rx="4" transform="rotate(11, 39, -33)" fill="#D9F0FB" stroke="${OUTLINE}" stroke-width="6.5"/>
      <path d="M-76 -26 L76 -26 L70 54 L-70 54 Z" fill="url(#boxGrad)" stroke="${OUTLINE}" stroke-width="7.5" stroke-linejoin="round"/>
      <path d="M-76 -26 L-94 -2 L-14 4 L-4 -26 Z" fill="#EBBF88" stroke="${OUTLINE}" stroke-width="7" stroke-linejoin="round"/>
      <path d="M76 -26 L94 -2 L14 4 L4 -26 Z" fill="#D9A163" stroke="${OUTLINE}" stroke-width="7" stroke-linejoin="round"/>
    </g>
    <ellipse cx="176" cy="366" rx="24" ry="18" transform="rotate(14, 176, 366)" fill="url(#yuzuBody)" stroke="${OUTLINE}" stroke-width="7.5"/>
    <ellipse cx="336" cy="366" rx="24" ry="18" transform="rotate(-14, 336, 366)" fill="url(#yuzuBody)" stroke="${OUTLINE}" stroke-width="7.5"/>
  `,
  cleaning: `
    ${drawFeet()}
    ${drawTorsoAndApron()}
    <g transform="translate(116, 434) rotate(-8)">
      <path d="M-46 -22 L10 -34 L54 14 L-12 36 Z" fill="#BDD0DE" stroke="${OUTLINE}" stroke-width="7" stroke-linejoin="round"/>
      <path d="M-34 -14 L6 -22 L38 12 L-8 26 Z" fill="#DCE9F2" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
      <path d="M-44 -18 L-68 -36 C-76 -42, -66 -54, -56 -48 L-30 -28 Z" fill="#9BB5C7" stroke="${OUTLINE}" stroke-width="7" stroke-linejoin="round"/>
    </g>
    ${drawHead({ tilt: 4, expr: 'determined' })}
    ${drawBroom({ x: 318, y: 368, rot: -52, scale: 0.96 })}
    <ellipse cx="222" cy="316" rx="22" ry="17" fill="url(#yuzuBody)" stroke="${OUTLINE}" stroke-width="7.5"/>
    <ellipse cx="294" cy="356" rx="22" ry="17" fill="url(#yuzuBody)" stroke="${OUTLINE}" stroke-width="7.5"/>
    <g fill="#D5C8B8" stroke="${OUTLINE}" stroke-width="6">
      <path d="M220 448 C212 436, 224 422, 236 428 C246 420, 260 432, 252 446 C260 458, 242 468, 232 460 C220 466, 210 456, 220 448 Z"/>
      <path d="M276 446 C270 436, 282 426, 292 432 C302 426, 312 438, 304 448 C308 458, 294 466, 284 458 C274 462, 268 452, 276 446 Z"/>
      <circle cx="408" cy="404" r="14"/>
    </g>
  `,
  success: `
    ${drawFeet()}
    ${drawTorsoAndApron()}
    <path d="M168 318 C134 294, 118 264, 134 248 C150 236, 174 264, 184 296 Z" fill="url(#yuzuBody)" stroke="${OUTLINE}" stroke-width="8" stroke-linejoin="round"/>
    <path d="M340 314 C372 288, 392 254, 376 240 C362 228, 336 258, 326 292 Z" fill="url(#yuzuBody)" stroke="${OUTLINE}" stroke-width="8" stroke-linejoin="round"/>
    ${drawHead({ tilt: 0, expr: 'cheer' })}
    ${drawBroom({ x: 392, y: 214, rot: 166, scale: 0.92 })}
    <ellipse cx="378" cy="256" rx="20" ry="17" fill="url(#yuzuBody)" stroke="${OUTLINE}" stroke-width="7.5"/>
    ${drawStar(112, 152, 24)}
    ${drawStar(148, 212, 16)}
    ${drawStar(428, 128, 22)}
    ${drawStar(440, 216, 15)}
  `,
  empty: `
    ${drawFeet()}
    ${drawTorsoAndApron()}
    <path d="M174 326 C138 320, 110 304, 116 286 C122 270, 152 284, 180 302 Z" fill="url(#yuzuBody)" stroke="${OUTLINE}" stroke-width="8" stroke-linejoin="round"/>
    <path d="M338 326 C374 320, 402 304, 396 286 C390 270, 360 284, 332 302 Z" fill="url(#yuzuBody)" stroke="${OUTLINE}" stroke-width="8" stroke-linejoin="round"/>
    ${drawHead({ tilt: -5, expr: 'happy' })}
  `,
  partial_fail: `
    ${drawFeet()}
    ${drawTorsoAndApron()}
    <path d="M334 320 C354 338, 344 368, 314 368 C294 368, 292 346, 312 332 Z" fill="url(#yuzuBody)" stroke="${OUTLINE}" stroke-width="8" stroke-linejoin="round"/>
    ${drawHead({ tilt: 2, expr: 'concerned', lookDown: true })}
    <g transform="translate(154, 348) rotate(-14)">
      <rect x="-46" y="-62" width="92" height="120" rx="14" fill="${WOOD_FILL}" stroke="${OUTLINE}" stroke-width="7.5"/>
      <rect x="-34" y="-46" width="68" height="92" rx="6" fill="#FFF9E6" stroke="${OUTLINE}" stroke-width="5.5"/>
      <rect x="-20" y="-68" width="40" height="22" rx="7" fill="#C4CCD4" stroke="${OUTLINE}" stroke-width="6"/>
      <path d="M-22 -22 L-14 -14 L-2 -28" fill="none" stroke="${OUTLINE}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
      <line x1="6" y1="-20" x2="24" y2="-20" stroke="${OUTLINE}" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M-22 4 L-14 12 L-2 -2" fill="none" stroke="${OUTLINE}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
      <line x1="6" y1="6" x2="24" y2="6" stroke="${OUTLINE}" stroke-width="5.5" stroke-linecap="round"/>
      <line x1="-20" y1="28" x2="-6" y2="28" stroke="#CF5656" stroke-width="5.5" stroke-linecap="round"/>
      <line x1="6" y1="28" x2="24" y2="28" stroke="${OUTLINE}" stroke-width="5.5" stroke-linecap="round"/>
    </g>
    <ellipse cx="114" cy="364" rx="20" ry="17" fill="url(#yuzuBody)" stroke="${OUTLINE}" stroke-width="7.5"/>
  `,
  cancelled: `
    ${drawFeet()}
    ${drawTorsoAndApron()}
    <path d="M174 314 C146 332, 140 364, 158 372 C172 378, 186 356, 188 330 Z" fill="url(#yuzuBody)" stroke="${OUTLINE}" stroke-width="8" stroke-linejoin="round"/>
    <path d="M338 314 C366 332, 372 364, 354 372 C340 378, 326 356, 324 330 Z" fill="url(#yuzuBody)" stroke="${OUTLINE}" stroke-width="8" stroke-linejoin="round"/>
    ${drawHead({ tilt: 0, expr: 'calm' })}
    ${drawBroom({ x: 108, y: 364, rot: -20, scale: 0.86 })}
  `
};

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const [name, body] of Object.entries(POSES)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">${baseDefs()}${body}</svg>\n`;
  const target = path.join(OUT_DIR, `${name}.svg`);
  fs.writeFileSync(target, svg, 'utf8');
  console.log(`WRITTEN: ${target}`);
}

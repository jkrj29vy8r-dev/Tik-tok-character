// Generează clipul promo: randare cadru cu cadru (Playwright) + sunet sintetizat (ffmpeg).
// Rulare: node promo/make-promo.cjs  -> dist-out/vlad-promo.mp4
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const DIR = __dirname;
const OUT = process.env.PROMO_OUT || path.join(DIR, '..', 'dist-out');
// Cadrele merg într-un folder nou, unic (nu ștergem nimic).
const FRAMES = path.join(OUT, `frames-${Date.now()}`);
const FPS = 30;
const DUR = 15;

const svg = fs.readFileSync(path.join(DIR, 'vlad-svg.html'), 'utf8');
const html = fs.readFileSync(path.join(DIR, 'promo.template.html'), 'utf8').replace('<!--VLAD-->', svg);
fs.writeFileSync(path.join(DIR, 'promo.html'), html);
fs.mkdirSync(FRAMES, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await page.goto('file://' + path.join(DIR, 'promo.html'));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800);
  const total = FPS * DUR;
  for (let i = 0; i < total; i++) {
    await page.evaluate((t) => window.renderFrame(t), i / FPS);
    await page.screenshot({ path: path.join(FRAMES, `f${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 93 });
    if (i % 90 === 0) console.log(`cadru ${i}/${total}`);
  }
  await browser.close();

  // ── Sunet: drone întunecat + inimă + impacturi + clopoței + glitch ──
  const hit = (a, f = 42, d = 3.5, v = 0.9) =>
    `between(t,${a},${a + 1.6})*exp(-(t-${a})*${d})*(${v}*sin(2*PI*${f}*(t-${a}))+0.35*(random(0)-0.5))`;
  const chime = (a) => `between(t,${a},${a + 1.2})*exp(-(t-${a})*5)*(0.22*sin(2*PI*1318*t)+0.16*sin(2*PI*1760*t)+0.1*sin(2*PI*2637*t))`;
  const beat = (p, o, f, d, v) => `${v}*exp(-mod(t+${p}-${o},${p})*${d})*sin(2*PI*${f}*t)`;
  const drone = `(0.10*sin(2*PI*55*t)+0.07*sin(2*PI*82.41*t)+0.05*sin(2*PI*110.6*t))*(0.6+0.4*sin(2*PI*0.25*t))*(0.4+0.6*between(t,1.6,15))*(1-0.85*between(t,6.4,7.6))`;
  const heart = `(1-between(t,6.4,7.75))*(${beat(0.8, 0, 52, 16, 0.55)}+${beat(0.8, 0.2, 46, 20, 0.38)})*(1+0.8*between(t,3.6,6.4))`;
  const glitch = `between(t,10.5,11.6)*0.18*(random(0)-0.5)*gt(sin(2*PI*14*t),0.3)`;
  const riser = `between(t,11.9,12.4)*0.25*sin(2*PI*(200+1600*(t-11.9))*t)*((t-11.9)/0.5)`;
  const expr = [drone, heart, hit(0.36, 38, 3, 1.0), hit(6.4, 34, 2.6, 1.1), hit(12.4, 45, 3.2, 0.8),
    chime(7.85), chime(8.3), chime(8.8), chime(9.0), glitch, riser].join('+');
  const wav = path.join(OUT, 'promo-audio.wav');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i',
    `aevalsrc='${expr}':s=44100:d=${DUR}`, '-af', 'lowpass=f=9000,volume=1.6,alimiter=limit=0.95', wav]);

  const mp4 = path.join(OUT, 'vlad-promo.mp4');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(FRAMES, 'f%04d.jpg'),
    '-i', wav, '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-profile:v', 'high',
    '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', mp4]);
  console.log('Gata:', mp4);
})();

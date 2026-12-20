// Browser smoke test: node e2e/smoke.mjs [baseUrl] [screenshotDir]
// Uses the system Chrome (channel "chrome"); set PW_CHANNEL= to use Playwright's bundled Chromium.
import { chromium } from 'playwright';

const base = process.argv[2] ?? 'http://localhost:4173/MineSweeper/';
const shots = process.argv[3];
const channel = process.env.PW_CHANNEL ?? 'chrome';
const browser = await chromium.launch(channel ? { channel } : {});
const errors = [];
let failed = 0;
const check = (ok, msg) => {
  console.log(`${ok ? '✓' : '✗'} ${msg}`);
  if (!ok) failed++;
};

async function page(viewport) {
  const ctx = await browser.newContext({ viewport, hasTouch: viewport.width < 600 });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.goto(base);
  return p;
}

const p = await page({ width: 1280, height: 800 });
check((await p.locator('.cell').count()) === 81, 'Easy board has 81 cells');
if (shots) await p.screenshot({ path: `${shots}/1-start.png` });

await p.locator('.cell').nth(40).click();
const opened = await p.locator('.cell.open').count();
check(opened > 1, `first click opens an area (${opened} cells)`);
await p.waitForTimeout(600);
if (shots) await p.screenshot({ path: `${shots}/2-first-click.png` });

const hidden = p.locator('.cell.hidden').first();
await hidden.click({ button: 'right' });
check((await p.locator('.cell.flag').count()) === 1, 'right-click plants a flag');
check((await p.locator('.counter').first().innerText()).includes('9'), 'mine counter drops to 9');

// Dig until the game ends; banner must appear.
for (let k = 0; k < 81 && !(await p.locator('.banner').count()); k++) {
  const h = p.locator('.cell.hidden');
  if (!(await h.count())) break;
  await h.first().click();
}
check((await p.locator('.banner').count()) === 1, `game ends with a banner (${await p.locator('.banner strong').innerText()})`);
await p.waitForTimeout(500);
if (shots) await p.screenshot({ path: `${shots}/3-end.png` });

await p.getByRole('tab', { name: 'Hard' }).click();
check((await p.locator('.cell').count()) === 480, 'Hard tab switches to 30×16 instantly');
await p.keyboard.press('2');
check((await p.locator('.cell').count()) === 256, 'key 2 switches to Medium');
await p.reload();
check((await p.locator('.cell').count()) === 256, 'difficulty remembered after reload');

await p.getByRole('tab', { name: 'Custom' }).click();
check(await p.locator('.custom').isVisible(), 'Custom shows sliders');
if (shots) await p.screenshot({ path: `${shots}/4-custom.png` });

const m = await page({ width: 390, height: 844 });
await m.getByRole('tab', { name: 'Easy' }).click();
await m.locator('.cell').nth(40).tap();
await m.waitForTimeout(600);
const overflow = await m.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
check(!overflow, 'no horizontal page scroll on a phone (Easy)');
const wrap = await m.evaluate(() => {
  const w = document.querySelector('.board-wrap');
  return w.scrollWidth <= w.clientWidth;
});
check(wrap, 'Easy board fits a phone screen without scrolling');
if (shots) await m.screenshot({ path: `${shots}/5-phone.png` });

check(errors.length === 0, `no console errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
await browser.close();
process.exit(failed ? 1 : 0);

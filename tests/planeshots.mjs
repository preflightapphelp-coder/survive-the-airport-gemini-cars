// screenshots of the gallery's planes from several angles: node planeshots.mjs <indices> [yaw,el;yaw,el...]
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
const errs = []; page.on('pageerror', e => errs.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await page.goto('http://localhost:8765/gallery.html'); try { await page.waitForFunction(() => window.__gallery, null, { timeout: 90000 }); } catch (e) { console.log('ERR', errs); process.exit(1); }
await page.addStyleTag({ content: '#side,#nav,#hint{display:none!important}' });
const ids = process.argv[2].split(',').map(Number);
const views = (process.argv[3] || '0.7,0.36;2.4,0.2;4.0,0.5;5.5,-0.12').split(';').map(v => { const [yaw, el, zoom] = v.split(',').map(Number); return { yaw, el, zoom }; });
for (const i of ids) for (let k = 0; k < views.length; k++) {
  await page.evaluate(([i, v]) => { __gallery.view(v); __gallery.go(i); }, [i, views[k]]); await page.waitForTimeout(500);
  await page.screenshot({ path: `/tmp/p_${i}_${k}.png` });
}
console.log('errors', JSON.stringify(errs));
await browser.close();

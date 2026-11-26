// render a thumbnail per home: node thumbs.cjs id1 id2 ...
const { chromium } = require('playwright');
const { execSync } = require('child_process');
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const id of process.argv.slice(2)) {
    const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
    await page.goto(`http://127.0.0.1:5180/?home=${id}&view=_&ui=0`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 300000, polling: 1000 });
    await page.addStyleTag({ content: '.top,.card,.bottom,.loading,.toast{display:none!important}' });
    await page.waitForTimeout(2500);
    const out = `/home/user/cuby-src/live/public/assets/thumbs/${id}.png`;
    await page.screenshot({ path: out, timeout: 120000 });
    execSync(`python3 -c "from PIL import Image; Image.open('${out}').convert('RGB').save('${out.replace('.png', '.webp')}', quality=82)" && rm ${out}`);
    console.log('thumb', id);
    await page.close();
  }
  await browser.close();
})();

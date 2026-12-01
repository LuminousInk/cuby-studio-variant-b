// Run in headed Chromium under the same sandbox and CSP as the artifact viewer.
const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { openViewer } = require('../view-harness.cjs');

const [distArg, shotsArg = '/tmp/cuby-shots/borg-export-1'] = process.argv.slice(2);
const dist = resolve(distArg), shots = resolve(shotsArg);
mkdirSync(shots, { recursive: true });

async function ready(viewer) {
  await viewer.navigate();
  await viewer.page.frameLocator('#a').locator('body[data-ready="1"]').waitFor({ timeout: 180000 });
  const app = await viewer.app();
  await app.evaluate(() => {
    window.engine.renderPaused = true;
    window.exportQaSaves = [];
    window.claude = { use: async (namespace) => {
      if (namespace !== 'downloads') throw new Error('Unexpected host capability ' + namespace);
      return { save: async ({ filename, data }) => {
        const blob = data instanceof Blob ? data : new Blob([data]);
        window.exportQaSaves.push({ filename, size: blob.size, header: await blob.slice(0, 32).text() });
        return { status: 'saved' };
      } };
    } };
  });
  return app;
}

async function download(app, label, suffix, header) {
  const previous = await app.evaluate(() => window.exportQaSaves.length);
  await app.getByRole('region', { name: 'Export' }).getByRole('button', { name: label, exact: true }).click();
  await app.waitForFunction((count) => window.exportQaSaves.length > count, previous, { timeout: 30000 });
  const saved = await app.evaluate(() => window.exportQaSaves.at(-1));
  assert.ok(saved.filename.endsWith(suffix), saved.filename);
  assert.ok(saved.header.startsWith(header) && saved.size > 1000, JSON.stringify(saved));
  console.error('Saved ' + saved.filename);
  return saved;
}

function expectNoErrors(viewer) {
  const errors = viewer.log.filter((entry) => /CSP|security policy|^\[error\]|^\[pageerror\]/i.test(entry));
  assert.deepEqual(errors, []);
}

async function authored() {
  const viewer = await openViewer({ dist, home: 'woodland-modern', view: 'hero', q: 'low' });
  try {
    const app = await ready(viewer);
    console.error('Canyon Modern ready');
    assert.ok(!viewer.downloads.some(({ path }) => /\/download-|\/jspdf\./.test(path)));
    await app.getByRole('button', { name: 'Share configuration', exact: true }).click();
    await app.getByRole('dialog', { name: 'Share and export' }).waitFor();
    await viewer.takeScreenshot(app, join(shots, 'share-export-ui.png'));
    const saves = [];
    saves.push(await download(app, 'Drawings (PDF)', '.pdf', '%PDF'));
    saves.push(await download(app, 'CAD plan (DXF)', '.dxf', '0\nSECTION'));
    saves.push(await download(app, 'Plan (SVG)', '.zip', 'PK'));
    saves.push(await download(app, 'BIM (IFC)', '.ifc', 'ISO-10303-21;'));
    assert.ok(viewer.downloads.some(({ path }) => /\/download-/.test(path)));
    assert.ok(viewer.downloads.some(({ path }) => /\/jspdf\./.test(path)));
    expectNoErrors(viewer);
    return saves;
  } finally {
    await viewer.close();
  }
}

async function blank() {
  const viewer = await openViewer({ dist, qs: 'start=new', view: 'hero', q: 'low' });
  try {
    const app = await ready(viewer);
    console.error('Blank editor ready');
    const file = app.getByRole('button', { name: 'file', exact: true });
    await file.click();
    const button = app.getByRole('region', { name: 'Export' }).getByRole('button', { name: 'CAD plan (DXF)' });
    assert.equal(await button.isDisabled(), true);
    assert.equal(await app.getByText('Add a wall to enable drawing, CAD and BIM exports.').count(), 1);
    await app.getByRole('button', { name: 'layout', exact: true }).click();
    await app.getByRole('button', { name: 'Wall', exact: true }).click();
    const plan = app.getByRole('region', { name: '2D floor plan' });
    const size = await plan.boundingBox();
    await plan.click({ position: { x: size.width * 0.32, y: size.height * 0.45 } });
    await plan.click({ position: { x: size.width * 0.66, y: size.height * 0.45 } });
    await file.click();
    assert.equal(await button.isEnabled(), true);
    const save = await download(app, 'CAD plan (DXF)', '.dxf', '0\nSECTION');
    expectNoErrors(viewer);
    return save;
  } finally {
    await viewer.close();
  }
}

(async () => {
  console.log(JSON.stringify({ canyon: await authored(), blank: await blank() }, null, 2));
})().catch((error) => { console.error(error); process.exitCode = 1; });

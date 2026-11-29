const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { chromium } = require(process.env.RESTO_PLAYWRIGHT_MODULE || 'playwright-core');

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.RESTO_BROWSER_PATH, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const origin = 'https://resto-menu-fixture.pages.dev';
    let available = true;
    await page.route(origin + '/**', (route) => {
      const path = new URL(route.request().url()).pathname;
      const assets = { '/': ['index.html', 'text/html'], '/menu.css': ['menu.css', 'text/css'], '/menu.js': ['menu.js', 'text/javascript'] };
      if (assets[path]) {
        const [name, contentType] = assets[path];
        return route.fulfill({ contentType, body: readFileSync('public-menu/' + name, 'utf8') });
      }
      if (path !== '/menus/fixture-token.json') return route.fulfill({ status: 404 });
      return route.fulfill({ json: {
        restaurant: { name: 'Fixture Dining' },
        categories: [{ id: 'cat', name: 'Lunch' }],
        foods: [{ category_id: 'cat', name: '<b>Dosa</b>', description: 'Served warm', available, price_paise: 12550 }],
      } });
    });
    const url = origin + '/?menu=fixture-token';
    await page.goto(url);
    await page.getByRole('heading', { name: 'Fixture Dining' }).waitFor();
    await page.getByRole('heading', { name: '<b>Dosa</b>' }).waitFor();
    assert.match(await page.locator('article').innerText(), /125\.50/);
    assert.equal(await page.getByRole('button').count(), 0);
    available = false;
    await page.reload();
    await page.getByText('Currently unavailable').waitFor();
    await page.goto(origin + '/?menu=unknown');
    await page.getByText('This menu is unavailable.', { exact: false }).waitFor();
    assert.equal(await page.locator('article').count(), 0);
    console.log('Public menu passed anonymous browsing, price, literal rendering, refresh and unknown-token tests.');
  } finally {
    await browser.close();
  }
}

void run().catch((error) => { console.error(error); process.exitCode = 1; });

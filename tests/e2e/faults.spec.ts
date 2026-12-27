import { expect, test, type Page, type Route } from '@playwright/test';

const SERVICE = 'https://post-office.invalid';
const LETTER = `/l/${'A'.repeat(43)}`;
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const envelope = {
  stampTheme: 'peacock_mitrata', eventTag: null, allowEcho: true, desk: null,
  psNote: null, senderDisplayName: 'Asha', recipientDisplayName: 'Meera', displayDate: null, messageNote: null,
};
const ready = (image: string) => ({
  state: 'ready', lockType: 'none', envelope, expiresAt: null,
  letter: {
    title: null, allowDownload: true, hasEcho: false, pageCount: 1, photos: [],
    pages: [{ order: 0, url: `${SERVICE}/image/${image}`, width: 600, height: 800 }],
  },
});
const reply = (route: Route, status: number, body: unknown) =>
  route.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });

/** Answers calls to the cloud service. The last part of the address says which function was called. */
async function service(page: Page, answer: (route: Route, name: string, body: Record<string, unknown>) => unknown) {
  await page.route(`${SERVICE}/**`, (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const name = new URL(request.url()).pathname.split('/').pop()!;
    return answer(route, name, request.method() === 'POST' ? (request.postDataJSON() ?? {}) : {});
  });
}

for (const [name, fail] of [
  ['the connection drops', (route: Route) => route.abort()],
  ['the server has a fault', (route: Route) => reply(route, 503, { error: 'try_again' })],
] as const) {
  test(`offers a retry when ${name}`, async ({ page }) => {
    let working = false;
    await service(page, (route, name) => {
      if (name === 'ok') return route.fulfill({ status: 200, headers: CORS, contentType: 'image/png', body: PIXEL });
      return working ? reply(route, 200, ready('ok')) : fail(route);
    });
    await page.goto(LETTER);
    await expect(page.getByText("We couldn't fetch your letter")).toBeVisible();
    working = true;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('button', { name: 'Skip to letter' })).toBeVisible();
  });
}

test('says a letter is unavailable only when it really is', async ({ page }) => {
  await service(page, (route) => reply(route, 404, { error: 'letter_unavailable' }));
  await page.goto(LETTER);
  await expect(page.getByText('This letter is unavailable')).toBeVisible();
});

test('a letter with a retired lock says what to do about it', async ({ page }) => {
  await service(page, (route) => reply(route, 200, { state: 'locked', envelope }));
  await page.goto(LETTER);
  await expect(page.getByText(/Ask Asha to pack it again/)).toBeVisible();
});

test('renews expired images without counting another opening', async ({ page }) => {
  const asked: unknown[] = [];
  await service(page, (route, name, body) => {
    if (name === 'fresh') return route.fulfill({ status: 200, headers: CORS, contentType: 'image/png', body: PIXEL });
    if (name === 'expired') return reply(route, 400, {});
    if (name === 'resolve-delivery') {
      asked.push(body.record);
      return reply(route, 200, ready(body.record === false ? 'fresh' : 'expired'));
    }
    return route.fulfill({ status: 204, headers: CORS });
  });
  await page.goto(LETTER);
  await page.getByRole('button', { name: 'Skip to letter' }).click();
  const sheet = page.getByAltText('Handwritten letter page 1');
  await expect.poll(() => sheet.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);
  expect(asked).toContain(false);
});

test('offers a retry when images cannot be loaded at all', async ({ page }) => {
  let working = false;
  await service(page, (route, name) => {
    if (name === 'resolve-delivery') return reply(route, 200, ready('sheet'));
    if (name === 'sheet') {
      return working
        ? route.fulfill({ status: 200, headers: CORS, contentType: 'image/png', body: PIXEL })
        : route.abort();
    }
    return route.fulfill({ status: 204, headers: CORS });
  });
  await page.goto(LETTER);
  await expect(page.getByText('Part of the letter didn’t load')).toBeVisible();
  working = true;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('button', { name: 'Skip to letter' })).toBeVisible();
});

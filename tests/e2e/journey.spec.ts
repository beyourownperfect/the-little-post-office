import { expect, test, type Locator, type Page } from '@playwright/test';

/** A made-up handwritten page. Never use a real letter here. */
async function photo(page: Page, text: string) {
  const base64 = await page.evaluate((label) => {
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 800;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#eee8dc';
    ctx.fillRect(0, 0, 600, 800);
    ctx.fillStyle = '#223';
    ctx.font = 'italic 48px serif';
    ctx.fillText(label, 60, 200);
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1]!;
  }, text);
  return { name: `${text}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') };
}

async function writeLetter(page: Page, pages = ['Page one']) {
  await page.goto('/sign-in');
  await page.getByLabel('Email address').fill('sender@example.com');
  await page.getByRole('button', { name: 'Open my local desk' }).click();
  await expect(page).toHaveURL(/\/letters$/);
  await page.goto('/letters/new');
  await page.getByLabel(/Who is it for/).fill('Meera');
  await page.getByRole('button', { name: 'Continue to pages' }).click();
  await expect(page.getByText('Add handwritten pages')).toBeVisible();
  await addPages(page, pages);
  return page.url().match(/letters\/([^/]+)/)![1]!;
}

const pageImages = (page: Page) => page.getByAltText(/^Handwritten page \d/);

async function addPages(page: Page, names: string[]) {
  const before = await pageImages(page).count();
  const files = [];
  for (const name of names) files.push(await photo(page, name));
  await page.locator('input[type=file][multiple]').first().setInputFiles(files);
  await expect(pageImages(page)).toHaveCount(before + names.length);
}

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });

/** Does every step on the desk with the button, the way someone who cannot drag would. */
async function doSteps(page: Page, until: Locator) {
  const step = button(page, 'Do this step');
  await expect(step).toBeVisible();
  await expect(async () => {
    if (!(await until.isVisible())) await step.click({ timeout: 10_000 });
    await expect(until).toBeVisible({ timeout: 4000 });
  }).toPass();
}

async function openDetails(page: Page, id: string) {
  await page.goto(`/letters/${id}/envelope`);
  await button(page, 'Details').click();
  await expect(page.getByRole('heading', { name: 'Letter details' })).toBeVisible();
}

/** Sends the letter from the details, without packing it by hand. */
async function seal(page: Page, id: string, choose?: () => Promise<void>) {
  await openDetails(page, id);
  await choose?.();
  await button(page, 'Finish without packing').click();
  await button(page, 'Create private share link').click();
  return page.getByLabel(/^Private link$/).inputValue();
}

const choosePuzzle = (page: Page, name: RegExp) => () => page.getByRole('radio', { name }).check();

/** The letter lies open on the desk. */
const unfolded = (page: Page) => button(page, /^Read (letter|all)/);

async function openEnvelope(page: Page) {
  await doSteps(page, unfolded(page));
}

async function openLetterBox(page: Page) {
  await button(page, 'Just open it').click();
  await button(page, 'Slide the lid off').click();
  await button(page, 'Take out your letter').click();
}

async function history(page: Page, id: string) {
  await page.goto(`/letters/${id}`);
  await expect(page.getByRole('heading', { name: 'Postmark history' })).toBeVisible();
  return page.getByRole('listitem').allInnerTexts();
}

test('a letter is packed by hand, opened through a puzzle, read and answered', async ({ page }) => {
  test.slow();
  const id = await writeLetter(page, ['Page one', 'Page two']);
  await openDetails(page, id);
  await page.getByLabel('From').fill('Asha');
  await page.getByLabel(/^P\.S\./).fill('Bring the umbrella');
  await choosePuzzle(page, /letter box/i)();
  await page.getByRole('checkbox', { name: 'Peacock feather' }).check();
  await button(page, 'Back to the desk').click();

  await page.getByLabel('Choose a photo to tuck in').setInputFiles(await photo(page, 'Us'));
  await expect(button(page, 'Change photo')).toBeVisible();
  await doSteps(page, page.getByRole('heading', { name: 'Before it goes' }));
  await button(page, 'Get the private link').click();
  await button(page, 'Create private share link').click();
  const url = await page.getByLabel(/^Private link$/).inputValue();

  await page.goto(url);
  await openLetterBox(page);
  await openEnvelope(page);
  await expect(button(page, 'View photo')).toBeVisible();
  await button(page, 'Read all 2 pages').click();
  const upClose = page.getByRole('dialog', { name: 'The letter, up close' });
  await expect(upClose.getByText('Page 1 of 2')).toBeVisible();
  await upClose.getByRole('button', { name: /next/i }).click();
  await expect(upClose.getByText('Page 2 of 2')).toBeVisible();
  await upClose.getByRole('button', { name: /next/i }).click();
  await expect(upClose.getByText('Bring the umbrella')).toBeVisible();
  await upClose.getByRole('button', { name: 'Close', exact: true }).click();

  await button(page, 'Keep it or write back').click();
  for (const n of [1, 2]) {
    const sheet = page.getByAltText(`Handwritten letter page ${n}`);
    await expect.poll(() => sheet.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  }
  await expect(page.getByText('Peacock feather')).toBeVisible();
  await page.getByLabel(/Leave a line back/).fill('It made my day');
  await button(page, 'Send once').click();
  await expect(page.getByText('Your note back was sent.')).toBeVisible();
  await button(page, 'Back to the desk').click();
  await expect(unfolded(page)).toBeVisible();

  const events = await history(page, id);
  expect(events.join(' ')).toContain('Opened by recipient');
  expect(events.filter((e) => e.includes('Read completely'))).toHaveLength(1);
  await expect(page.getByText('It made my day')).toBeVisible();
});

test('the choices made on the desk are still there after leaving it', async ({ page }) => {
  const id = await writeLetter(page);
  await openDetails(page, id);
  await page.getByLabel('From').fill('Asha');
  await page.getByRole('checkbox', { name: 'Paper monkey' }).check();
  await page.getByRole('img', { name: 'Postage stamp: Lotus' }).click();
  await button(page, 'Back to the desk').click();
  await page.waitForTimeout(4000); // Choices save themselves a moment after they are made
  await openDetails(page, id);
  await expect(page.getByLabel('From')).toHaveValue('Asha');
  await expect(page.getByRole('checkbox', { name: 'Paper monkey' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Lotus' })).toBeChecked();
});

test('the music box can be skipped to its answer', async ({ page }) => {
  const id = await writeLetter(page);
  await page.goto(await seal(page, id, choosePuzzle(page, /music box/i)));
  await button(page, 'Give me a hint').click();
  await button(page, 'Show me the answer').click();
  await button(page, 'Go on to your letter').click();
  await openEnvelope(page);
});

test('a browser without 3D can still pack and open a letter', async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind.includes('webgl') ? null : Reflect.apply(real, this, [kind, ...rest]);
    } as typeof real;
  });
  const id = await writeLetter(page);
  await page.goto(`/letters/${id}/envelope`);
  await expect(page.getByRole('heading', { name: 'Pack your letter' })).toBeVisible();
  await choosePuzzle(page, /letter box/i)();
  await button(page, 'Seal it and get the link').click();
  await button(page, 'Create private share link').click();
  await page.goto(await page.getByLabel(/^Private link$/).inputValue());
  await openLetterBox(page);
  await expect(page.getByAltText('Handwritten letter page 1')).toBeVisible();
});

test('previewing your own letter does not count as opening it', async ({ page }) => {
  const id = await writeLetter(page);
  await seal(page, id);
  await page.getByRole('link', { name: 'Preview what they will see' }).click();
  await openEnvelope(page);
  await button(page, 'Read letter').click();
  await button(page, 'Close').click();
  await button(page, 'Keep it').click();
  await expect(page.getByAltText('Handwritten letter page 1')).toBeVisible();
  await expect(page.getByLabel(/Leave a line back/)).toHaveCount(0);
  expect((await history(page, id)).join(' ')).not.toMatch(/Opened|Read/);
});

test('a new link keeps the puzzle', async ({ page }) => {
  const id = await writeLetter(page);
  const first = await seal(page, id, choosePuzzle(page, /letter box/i));
  await page.goto(`/letters/${id}`);
  await button(page, 'New link').click();
  await button(page, 'Issue new link').click();
  const field = page.getByLabel('Active private share link');
  await expect(field).not.toHaveValue(first);
  await page.goto(await field.inputValue());
  await expect(button(page, 'Just open it')).toBeVisible();
});

test('a new link keeps the delivery time', async ({ page }) => {
  const id = await writeLetter(page);
  await seal(page, id, async () => {
    await page.getByRole('radio', { name: 'Pick a date and time' }).check();
    await page.getByLabel('Date and time it arrives').fill('2099-01-01T09:00');
  });
  await page.goto(`/letters/${id}`);
  await button(page, 'Revoke').click();
  await button(page, 'Revoke access').click();
  await button(page, 'Issue new share link').click();
  await page.goto(await page.getByLabel('Active private share link').inputValue());
  await expect(page.getByText(/Scheduled arrival/)).toBeVisible();
});

test('a sealed letter cannot be edited until its link is revoked', async ({ page }) => {
  const id = await writeLetter(page);
  const url = await seal(page, id, choosePuzzle(page, /music box/i));
  for (const path of ['pages', 'envelope']) {
    await page.goto(`/letters/${id}/${path}`);
    await expect(page.getByRole('heading', { name: 'This letter is sealed' })).toBeVisible();
  }
  await page.goto(`/letters/${id}/send`);
  await expect(page.getByLabel(/^Private link$/)).toHaveValue(url);

  await page.goto(`/letters/${id}`);
  await button(page, 'Revoke').click();
  await button(page, 'Revoke access').click();
  await page.getByRole('link', { name: 'Edit pages' }).click();
  await addPages(page, ['Page two']);

  await openDetails(page, id);
  await expect(page.getByRole('radio', { name: /music box/i })).toBeChecked();
});

test('pages can be reordered when a photograph was added first', async ({ page }) => {
  await writeLetter(page, []);
  await page.locator('input[type=file][multiple]').nth(1).setInputFiles(await photo(page, 'Photo'));
  await expect(page.getByLabel('Remove photograph 1')).toBeVisible();
  await addPages(page, ['Page one', 'Page two']);
  const sources = () => pageImages(page).evaluateAll((imgs) => imgs.map((i) => (i as HTMLImageElement).src));
  const [one, two] = await sources();
  await page.getByRole('button', { name: 'Move Page 1 later' }).click();
  await expect.poll(sources).toEqual([two, one]);
});

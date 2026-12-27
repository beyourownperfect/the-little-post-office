// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import { ASHA, BILAL, as, faults, loadFunction, openPostOffice } from './postOffice';

type Call = Awaited<ReturnType<typeof loadFunction>>;
let manage: Call;
let resolve: Call;

beforeAll(async () => {
  await openPostOffice();
  manage = await loadFunction(import('../../supabase/functions/manage-delivery-link/index.ts'));
  resolve = await loadFunction(import('../../supabase/functions/resolve-delivery/index.ts'));
}, 60_000);

async function addPage(sender: string, letterId: string, path: string, order = 0) {
  return as(
    sender,
    `insert into letter_pages (letter_id, original_image_path, processed_image_path, page_order)
     values ($1, $2, $3, $4)`,
    [letterId, `${sender}/${letterId}/p${order}/original.jpg`, path, order],
  );
}

async function writeLetter(sender = ASHA) {
  const { rows } = await as(sender, `insert into letters (sender_id, title) values ($1, 'Hello') returning id`, [sender]);
  const id = rows[0]!.id as string;
  const path = `${sender}/${id}/p0/processed.webp`;
  await addPage(sender, id, path);
  await as(sender, `insert into envelopes (letter_id) values ($1)`, [id]);
  await as(sender, `insert into storage.objects (bucket_id, name) values ('letter-pages', $1)`, [path]);
  return { id, path };
}

/** Gives a sent letter one of the code locks from before the letter desk. */
const addOldLock = (id: string) =>
  as('server', `update delivery_links set lock_type = 'dial_code', lock_secret_hash = 'h', lock_secret_salt = 's' where letter_id = $1`, [id]);

const letterRow = async (id: string) =>
  (await as('server', 'select status, opened_at, scheduled_delivery_at from letters where id = $1', [id])).rows[0]!;

describe('sending and opening', () => {
  it('delivers a letter, and records the opening', async () => {
    const { id, path } = await writeLetter();
    const { body } = await manage({ action: 'issue', letterId: id }, ASHA);
    const opened = await resolve({ token: body.link.token });
    expect(opened.body.state).toBe('ready');
    expect(opened.body.letter.pages.map((p: { url: string }) => p.url)).toEqual([`https://signed.example/${path}`]);
    expect((await letterRow(id)).status).toBe('opened');
  });

  it.each(['letter_box', 'music_box'])('delivers a letter behind the %s puzzle as it was packed', async (lockType) => {
    const { id } = await writeLetter();
    const desk = { paper: 'parchment', keepsakes: [], stamp: null, puzzleLevel: 1 };
    await as(ASHA, 'update envelopes set desk = $2 where letter_id = $1', [id, JSON.stringify(desk)]);
    const { body } = await manage({ action: 'issue', letterId: id, lockType }, ASHA);
    const opened = (await resolve({ token: body.link.token })).body;
    // The puzzle holds no secret, so the letter comes with it
    expect(opened).toMatchObject({ state: 'ready', lockType, envelope: { desk } });
    expect((await manage({ action: 'rotate', letterId: id }, ASHA)).body.link).toMatchObject({ lockType });
  });

  it('keeps a letter with a retired lock closed, says nothing about what is inside, and records no opening', async () => {
    const { id } = await writeLetter();
    await as(ASHA, `update envelopes set desk = '{"paper":"parchment"}', ps_note = 'secret' where letter_id = $1`, [id]);
    const { body } = await manage({ action: 'issue', letterId: id }, ASHA);
    await addOldLock(id);
    const { body: closed } = await resolve({ token: body.link.token });
    expect(closed.state).toBe('locked');
    expect(closed.letter).toBeUndefined();
    expect(JSON.stringify(closed)).not.toMatch(/parchment|secret/);
    expect((await letterRow(id)).status).toBe('sent');

    // A new link does not get around the lock either
    const next = await manage({ action: 'rotate', letterId: id }, ASHA);
    expect((await resolve({ token: next.body.link.token })).body.state).toBe('locked');
  });

  it('makes no new link with a retired lock', async () => {
    const { id } = await writeLetter();
    const { body } = await manage({ action: 'issue', letterId: id, lockType: 'dial_code' }, ASHA);
    expect(body.link.lockType).toBe('none');
  });

  it('does not record a preview or an image renewal as an opening', async () => {
    const { id } = await writeLetter();
    const { body } = await manage({ action: 'issue', letterId: id }, ASHA);
    expect((await resolve({ token: body.link.token, record: false })).body.state).toBe('ready');
    expect(await letterRow(id)).toMatchObject({ status: 'sent', opened_at: null });
  });

  it('asks for a retry when the server has a fault, and says 404 only when the letter is gone', async () => {
    const { id } = await writeLetter();
    const { body } = await manage({ action: 'issue', letterId: id }, ASHA);
    const token = body.link.token;
    for (const fault of ['select delivery_links', 'select letters', 'select envelopes', 'select letter_pages', 'sign']) {
      faults.add(fault);
      expect((await resolve({ token })).status, fault).toBe(503);
      expect(faults.size, fault).toBe(0);
    }
    await manage({ action: 'revoke', letterId: id }, ASHA);
    expect(await resolve({ token })).toEqual({ status: 404, body: { error: 'letter_unavailable' } });
  });
});

describe('replacing a link', () => {
  it('keeps the puzzle and the delivery time', async () => {
    const { id } = await writeLetter();
    const later = new Date(Date.now() + 86_400_000).toISOString();
    const first = await manage(
      { action: 'issue', letterId: id, lockType: 'music_box', scheduledDeliveryAt: later },
      ASHA,
    );
    const second = await manage({ action: 'rotate', letterId: id }, ASHA);
    expect(second.body.link).toMatchObject({ lockType: 'music_box' });
    expect((await resolve({ token: first.body.link.token })).status).toBe(404);
    expect((await resolve({ token: second.body.link.token })).body).toMatchObject({ state: 'in_transit', unlocksAt: expect.anything() });

    await as('server', 'update letters set scheduled_delivery_at = null where id = $1', [id]);
    expect((await resolve({ token: second.body.link.token })).body.state).toBe('ready');
  });

  it('never replaces the link of a sealed letter by re-sealing it', async () => {
    const { id } = await writeLetter();
    const { body } = await manage({ action: 'issue', letterId: id }, ASHA);
    expect((await manage({ action: 'issue', letterId: id }, ASHA)).status).toBe(409);
    expect((await resolve({ token: body.link.token })).status).toBe(200);
  });

  it.each(['insert delivery_links', 'update letters'])('leaves the old link working when "%s" fails', async (fault) => {
    const { id } = await writeLetter();
    const { body } = await manage({ action: 'issue', letterId: id }, ASHA);
    faults.add(fault);
    expect((await manage({ action: 'rotate', letterId: id }, ASHA)).status).toBe(500);
    expect((await resolve({ token: body.link.token })).status).toBe(200);
  });

  it('remembers the puzzle after the link is revoked, and refuses other senders', async () => {
    const { id } = await writeLetter();
    await manage({ action: 'issue', letterId: id, lockType: 'letter_box' }, ASHA);
    expect((await manage({ action: 'rotate', letterId: id }, BILAL)).status).toBe(404);
    await manage({ action: 'revoke', letterId: id }, ASHA);
    expect((await manage({ action: 'get', letterId: id }, ASHA)).body).toEqual({
      link: null,
      lastLock: { lockType: 'letter_box' },
    });
  });
});

describe('a sealed letter cannot change', () => {
  const edits = (id: string, path: string): Array<[string, string, unknown[]]> => [
    ['title', `update letters set title = 'New' where id = $1`, [id]],
    ['status', `update letters set status = 'draft' where id = $1`, [id]],
    ['page', `update letter_pages set caption = 'New' where letter_id = $1`, [id]],
    ['envelope', `update envelopes set ps_note = 'New' where letter_id = $1`, [id]],
    ['stored image', `update storage.objects set name = name where name = $1`, [path]],
    ['remove stored image', `delete from storage.objects where name = $1`, [path]],
    ['remove page', `delete from letter_pages where letter_id = $1`, [id]],
  ];

  it('blocks every edit until the link is revoked, then allows them', async () => {
    const { id, path } = await writeLetter();
    await manage({ action: 'issue', letterId: id }, ASHA);
    for (const [name, sql, params] of edits(id, path)) {
      expect((await as(ASHA, sql, params)).changed, name).toBe(0);
    }
    await expect(addPage(ASHA, id, `${ASHA}/${id}/p1/processed.webp`, 1)).rejects.toThrow(/row-level security/);

    await manage({ action: 'revoke', letterId: id }, ASHA);
    for (const [name, sql, params] of edits(id, path).filter(([n]) => n !== 'status')) {
      expect((await as(ASHA, sql, params)).changed, name).toBe(1);
    }
  });

  it('can still be deleted by its sender', async () => {
    const { id } = await writeLetter();
    await manage({ action: 'issue', letterId: id }, ASHA);
    expect((await as(ASHA, 'delete from letters where id = $1', [id])).changed).toBe(1);
    expect((await as('server', 'select id from letter_pages where letter_id = $1', [id])).rows).toEqual([]);
  });
});

describe('privacy between senders', () => {
  it('shows a sender only their own letters, and a visitor none', async () => {
    const { id } = await writeLetter();
    for (const table of ['letters', 'letter_pages', 'envelopes', 'delivery_links', 'letter_events']) {
      const column = table === 'letters' ? 'id' : 'letter_id';
      for (const who of [BILAL, null]) {
        expect((await as(who, `select * from ${table} where ${column} = $1`, [id])).rows, table).toEqual([]);
      }
    }
  });

  it("refuses a page that points at someone else's image, or at another letter's", async () => {
    const theirs = await writeLetter(ASHA);
    const mine = await writeLetter(BILAL);
    const other = await writeLetter(BILAL);
    for (const path of [theirs.path, other.path, `${BILAL}/${mine.id}/../../${theirs.path}`]) {
      await expect(addPage(BILAL, mine.id, path, 1), path).rejects.toThrow(/row-level security/);
    }
    await expect(
      as(BILAL, 'update letter_pages set processed_image_path = $1 where letter_id = $2', [theirs.path, mine.id]),
    ).rejects.toThrow(/row-level security/);
  });

  it('never signs such an image, even if a row for it exists', async () => {
    const theirs = await writeLetter(ASHA);
    const mine = await writeLetter(BILAL);
    await as('server', `insert into letter_pages (letter_id, original_image_path, processed_image_path, page_order) values ($1, 'x', $2, 2)`, [mine.id, theirs.path]);
    const { body } = await manage({ action: 'issue', letterId: mine.id }, BILAL);
    const urls = (await resolve({ token: body.link.token })).body.letter.pages.map((p: { url: string }) => p.url);
    expect(urls).toEqual([`https://signed.example/${mine.path}`]);
  });
});

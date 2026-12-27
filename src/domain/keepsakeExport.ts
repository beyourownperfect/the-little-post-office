function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function urlToDataUri(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Could not fetch page image for backup.');
  const blob = await res.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not encode image.'));
    reader.readAsDataURL(blob);
  });
}

export interface ArchivalExportInput {
  title: string | null;
  senderName: string;
  recipientName: string;
  displayDate: string | null;
  messageNote: string | null;
  /** Names of the things tucked in with the letter. */
  tuckedIn: string[];
  eventTag?: string | null;
  psNote: string | null;
  pageUrls: string[];
  photos?: Array<{ url: string; caption?: string | null; photoDate?: string | null }>;
}

async function tryLoadParchmentDataUri(): Promise<string | null> {
  try {
    return await urlToDataUri(`${import.meta.env.BASE_URL}textures/parchment.webp`);
  } catch {
    return null;
  }
}

/**
 * Generates a self-contained offline archival HTML keepsake file with embedded
 * processed letter images (plus inline parchment backdrop) so recipients can
 * treasure or print the letter forever without any network access.
 */
export async function exportArchivalKeepsakeHtml(input: ArchivalExportInput): Promise<void> {
  const [dataUris, photoUris, parchmentUri] = await Promise.all([
    Promise.all(input.pageUrls.map((u) => urlToDataUri(u))),
    Promise.all((input.photos ?? []).map((ph) => urlToDataUri(ph.url))),
    tryLoadParchmentDataUri(),
  ]);
  const paperBgCss = parchmentUri
    ? `background-image:linear-gradient(180deg,rgba(251,243,226,.72),rgba(242,226,194,.68)),url(${parchmentUri});background-size:100% 100%,cover;background-position:center;`
    : '';
  const title = escapeHtml(input.title || (input.recipientName ? `A letter for ${input.recipientName}` : 'Handwritten Letter'));
  const sender = escapeHtml(input.senderName || 'Someone dear');
  const recipient = escapeHtml(input.recipientName || 'You');
  const dateLabel = escapeHtml(input.displayDate || new Date().toISOString().slice(0, 10));

  const noteBlock = input.messageNote
    ? `<p class="note">“${escapeHtml(input.messageNote)}”</p>`
    : '';
  const psBlock = input.psNote
    ? `<div class="ps"><strong>P.S.</strong> ${escapeHtml(input.psNote)}</div>`
    : '';
  const tuckedIn = escapeHtml(input.tuckedIn.join(', '));
  const keepsakeBlock = tuckedIn ? `<div class="keepsake-tag">Tucked inside: ${tuckedIn}</div>` : '';
  const eventBlock = input.eventTag
    ? `<div class="event-tag">${escapeHtml(input.eventTag)}</div>`
    : '';
  const savedDate = new Date().toISOString().slice(0, 10);

  const pagesHtml = dataUris
    .map(
      (uri, i) => `
      <figure class="sheet">
        <img src="${uri}" alt="Handwritten letter page ${i + 1}" />
        <figcaption>Page ${i + 1} of ${dataUris.length}</figcaption>
      </figure>`,
    )
    .join('\n');

  const photosHtml =
    photoUris.length > 0
      ? `<section class="prints">${photoUris
          .map((uri, i) => {
            const ph = input.photos?.[i];
            const meta = [ph?.photoDate, ph?.caption].filter(Boolean).map((s) => escapeHtml(String(s))).join(' — ');
            return `<figure class="print"><img src="${uri}" alt="Enclosed photograph ${i + 1}" />${
              meta ? `<figcaption>${meta}</figcaption>` : ''
            }</figure>`;
          })
          .join('\n')}</section>`
      : '';

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${title} — Keepsake Archive</title>
<style>
  body{margin:0;background:#3a2214;color:#f5ebd4;font-family:Georgia,'Times New Roman',serif;padding:24px 14px 48px;}
  .wrap{max-width:780px;margin:0 auto;}
  .header{background:#f5e9d0;${paperBgCss}color:#1c1b18;border:2px solid #c89a3f;border-radius:10px;padding:22px;margin-bottom:24px;text-align:center;}
  .kicker{font-size:11px;color:#1e3e6e;}
  h1{margin:8px 0 4px;font-size:28px;font-weight:500;}
  .meta{font-size:12px;color:#5c4e3c;}
  .note{font-style:italic;color:#5c4e3c;margin:14px auto 0;max-width:520px;}
  .keepsake-tag{margin-top:12px;display:inline-block;padding:4px 12px;border:1px dashed #c89a3f;border-radius:999px;font-size:11px;color:#78532c;background:#fbf3e2;}
  .event-tag{margin-top:8px;display:inline-block;padding:2px 10px;border:1px solid #961e26;border-radius:4px;font-size:10px;color:#961e26;background:#fffaf0;}
  .colophon{margin-top:28px;border-top:1px dashed rgba(245,235,212,.35);padding-top:16px;text-align:center;font-size:11px;line-height:1.7;color:#d6cbb3;}
  .sheet{background:#fbf3e2;${paperBgCss}border:1.5px solid #c89a3f;border-radius:8px;padding:16px;margin:0 0 22px;box-shadow:0 14px 32px rgba(0,0,0,.35);}
  .sheet img{display:block;width:100%;height:auto;border-radius:2px;}
  .prints{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:18px;margin:26px 0;}
  .print{background:#fdfbf7;color:#2b231d;border:1px solid #d4c8b4;padding:10px 10px 16px;margin:0;box-shadow:0 12px 26px rgba(0,0,0,.38);text-align:center;}
  .print img{display:block;width:100%;height:auto;}
  .print figcaption{margin-top:10px;text-align:center;font-size:11px;color:#5c4e3c;}
  figcaption{margin-top:10px;text-align:right;font-size:11px;color:#5c4e3c;}
  .ps{background:#f3e5c8;color:#1c1b18;border:1px dashed #961e26;border-radius:8px;padding:14px 18px;margin-bottom:20px;font-style:italic;}
  .foot{text-align:center;font-size:11px;color:#cfcfc1;opacity:.85;}
  @media print{body{background:#fff;padding:0;}.sheet,.header{box-shadow:none;break-inside:avoid;}}
</style>
</head>
<body>
<div class="wrap">
  <header class="header">
    <div class="kicker">The Little Post Office · Keepsake Archive</div>
    <h1>${title}</h1>
    <div class="meta">For ${recipient} · From ${sender} · ${dateLabel}</div>
    ${eventBlock}
    ${noteBlock}
    ${keepsakeBlock}
  </header>
  ${pagesHtml}
  ${psBlock}
  ${photosHtml}
  <footer class="colophon">
    <div>Archived ${escapeHtml(savedDate)} · Original handwriting untouched.</div>
    <div>From ${sender} to ${recipient} · Dated ${dateLabel}${input.eventTag ? ` · ${escapeHtml(input.eventTag)}` : ''}</div>
  </footer>
</div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const safeSlug = (input.title || input.recipientName || 'handwritten-letter')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48) || 'handwritten-letter';

  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = `${safeSlug}-keepsake.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

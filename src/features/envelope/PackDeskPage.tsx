import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/Button';
import { SealedNotice } from '../../components/SealedNotice';
import {
  DESK_PAPER_IDS,
  STAMP_IDS,
  createDefaultEnvelopeConfig,
  stampIndex,
  isPuzzle,
  type DeskKeepsakeId,
  type LockType,
} from '../../domain/envelope';
import { isLetterSealed } from '../../domain/letter';
import type { LetterPageRecord } from '../../domain/page';
import type { DeskHandle } from '../../scenes/desk.js';
import { getEnvelope, getLastLock, saveEnvelope } from '../../services/deliveryService';
import { prepareImage } from '../../services/ingestImage';
import { getLetterRepository } from '../../services/letterRepository';
import { useAuth } from '../auth/AuthContext';
import { DeskShell } from '../desk/DeskShell';
import { LetterDesk } from '../desk/LetterDesk';
import { itemsWithPhoto, loadPicture, photoBack, type LetterSource } from '../desk/letterSource';
import { DetailsDrawer, ParcelDetails, type ParcelChoices } from './ParcelDetails';

const SEALING_DRAFT_KEY = 'lpo:pending_send_options:';

/** Carried to the next page, where the private link is made. */
export interface PendingSendOptions {
  lockType: LockType;
  scheduledDeliveryAt: string | null;
}

function arrivalTime(choices: ParcelChoices): string | null {
  if (choices.timing === 'now') return null;
  if (choices.timing === 'evening') {
    const at = new Date();
    at.setHours(20, 0, 0, 0);
    if (at.getTime() <= Date.now()) at.setDate(at.getDate() + 1);
    return at.toISOString();
  }
  const at = new Date(choices.customDateTime);
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
}

const toLocalInput = (at: Date) =>
  new Date(at.getTime() - at.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

const kindOf = (page: LetterPageRecord) => page.kind ?? 'letter_page';

/** Packing a letter by hand: tuck things in, fold, seal, stamp, and send it on its way. */
export function PackDeskPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [state, setState] = useState<'loading' | 'ready' | 'sealed' | 'failed'>('loading');
  const [pages, setPages] = useState<LetterPageRecord[]>([]);
  const [choices, setChoices] = useState<ParcelChoices | null>(null);
  const [drawer, setDrawer] = useState<'details' | 'leaving' | null>(null);
  const [flat, setFlat] = useState(false);
  const [folded, setFolded] = useState(false);
  const [stampPlaced, setStampPlaced] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [oldLock, setOldLock] = useState(false);
  const desk = useRef<DeskHandle | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const stored = useRef<ParcelChoices | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const detail = await getLetterRepository().getLetter(id);
      if (!detail) throw new Error('Letter not found.');
      if (isLetterSealed(detail.letter.status)) {
        if (!cancelled) setState('sealed');
        return;
      }
      const envelope = await getEnvelope(id);
      // Sealing again after taking a letter back starts from the puzzle and time it had
      const lastLock = detail.letter.sentAt ? await getLastLock(id) : null;
      if (cancelled) return;
      const at = detail.letter.scheduledDeliveryAt ? new Date(detail.letter.scheduledDeliveryAt) : null;
      const scheduled = at !== null && at.getTime() > Date.now();
      const hasPhoto = detail.pages.some((p) => kindOf(p) === 'photo');
      const layout = envelope.desk;
      setPages(detail.pages);
      setOldLock(Boolean(lastLock && lastLock !== 'none' && !isPuzzle(lastLock)));
      const start: ParcelChoices = {
        envelope: {
          ...envelope,
          senderDisplayName: envelope.senderDisplayName || user?.displayName || '',
          recipientDisplayName: envelope.recipientDisplayName || detail.letter.recipientName,
        },
        desk: { ...layout, keepsakes: itemsWithPhoto(layout.keepsakes, hasPhoto), stamp: null },
        puzzle: lastLock && isPuzzle(lastLock) ? lastLock : 'none',
        messageNote: detail.letter.messageNote ?? '',
        allowDownload: detail.letter.allowDownload,
        timing: scheduled ? 'custom' : 'now',
        customDateTime: scheduled ? toLocalInput(at) : '',
      };
      stored.current = start;
      setChoices(start);
      setState('ready');
    }
    load().catch(() => !cancelled && setState('failed'));
    return () => {
      cancelled = true;
    };
  }, [id, user?.displayName]);

  const letterPages = pages.filter((p) => kindOf(p) === 'letter_page');
  const photos = pages.filter((p) => kindOf(p) === 'photo');
  const hasPhoto = photos.length > 0;

  const change = useCallback((patch: Partial<ParcelChoices>) => {
    setChoices((prev) => prev && { ...prev, ...patch });
  }, []);

  const to = choices?.envelope.recipientDisplayName ?? '';
  useEffect(() => {
    // Writing the name on the envelope redraws it, so wait for a pause in the typing
    const timer = window.setTimeout(() => desk.current?.setAddress(to), 250);
    return () => window.clearTimeout(timer);
  }, [to]);

  const stampNo = stampIndex(choices?.envelope.stampTheme ?? STAMP_IDS[0]);
  useEffect(() => {
    desk.current?.preferStamp(stampNo);
  }, [stampNo]);

  const psNote = choices?.envelope.psNote ?? null;
  const layout = choices?.desk;
  const source = useMemo<LetterSource>(() => {
    const letter = pages.filter((p) => kindOf(p) === 'letter_page');
    return {
      to,
      paper: Math.max(0, DESK_PAPER_IDS.indexOf(layout?.paper ?? 'parchment')),
      stamp: { n: stampNo },
      items: layout?.keepsakes ?? [],
      psNote,
      pageCount: letter.length,
      loadPage: async (index) => ({ picture: await loadPicture(letter[index]?.processedUrl ?? '') }),
      photos: pages
        .filter((p) => kindOf(p) === 'photo')
        .map((photo) => ({ caption: photoBack(photo), load: () => loadPicture(photo.processedUrl) })),
    };
  }, [pages, to, layout, psNote, stampNo]);

  const store = useCallback(
    async (current: ParcelChoices) => {
      const envelope = createDefaultEnvelopeConfig({ ...current.envelope, desk: current.desk });
      await saveEnvelope(id, { ...envelope, displayDate: current.envelope.displayDate });
      await getLetterRepository().updateLetterMetadata(id, {
        recipientName: current.envelope.recipientDisplayName.trim() || undefined,
        messageNote: current.messageNote.trim() || null,
        allowDownload: current.allowDownload,
      });
      stored.current = current;
    },
    [id],
  );

  // Keeps every choice as it is made, in case the sender wanders off before finishing
  useEffect(() => {
    if (!choices || saving || choices === stored.current) return;
    const timer = window.setTimeout(() => {
      store(choices).catch(() => setNotice('Your choices could not be saved yet. They are still here.'));
    }, 600);
    return () => window.clearTimeout(timer);
  }, [choices, saving, store]);

  function closeDrawer() {
    setDrawer(null);
    setError(null);
  }

  async function finish() {
    if (!choices) return;
    if (choices.timing === 'custom') {
      const at = arrivalTime(choices);
      if (!at || new Date(at).getTime() <= Date.now()) {
        setError('Pick a date and time that is still to come.');
        return;
      }
    }
    setSaving(true);
    setError(null);
    try {
      await store(choices);
      const pending: PendingSendOptions = {
        lockType: choices.puzzle,
        scheduledDeliveryAt: arrivalTime(choices),
      };
      try {
        window.sessionStorage.setItem(`${SEALING_DRAFT_KEY}${id}`, JSON.stringify(pending));
      } catch {
        // Some in-app browsers forbid this. The choices also travel with the page change below.
      }
      navigate(`/letters/${id}/send`, { state: { pending } });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the letter. Please try again.');
      setSaving(false);
    }
  }

  async function addPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setNotice('Printing your photo…');
    try {
      const prepared = await prepareImage(file, 'photo');
      const repo = getLetterRepository();
      const first = photos[0];
      const saved = first
        ? await repo.replacePage({ letterId: id, pageId: first.id, ...prepared })
        : await repo.addPage({ letterId: id, kind: 'photo', ...prepared });
      const picture = await loadPicture(saved.processedUrl);
      setPages((prev) => (first ? prev.map((p) => (p.id === saved.id ? saved : p)) : [...prev, saved]));
      setChoices(
        (prev) =>
          prev && { ...prev, desk: { ...prev.desk, keepsakes: itemsWithPhoto(prev.desk.keepsakes, true) } },
      );
      desk.current?.setPhoto(picture, photoBack(saved));
      setNotice(null);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'That picture would not open. Try a JPG or PNG.');
    }
  }

  function setPaper(index: number) {
    const paper = DESK_PAPER_IDS[index];
    if (!paper) return;
    setChoices((prev) => prev && { ...prev, desk: { ...prev.desk, paper } });
    void desk.current?.setPaper(index);
  }

  function setKeepsake(keepsake: DeskKeepsakeId, inside: boolean) {
    // The desk answers with where the keepsake landed
    if (desk.current) {
      desk.current.toggleItem(keepsake, inside);
      return;
    }
    setChoices((prev) => {
      if (!prev) return prev;
      const others = prev.desk.keepsakes.filter((k) => k.id !== keepsake);
      const place = {
        id: keepsake,
        x: -0.7 + others.length * 0.35,
        y: others.length % 2 ? 0.12 : -0.1,
        r: 0.1,
      };
      return { ...prev, desk: { ...prev.desk, keepsakes: inside ? [...others, place] : others } };
    });
  }

  if (state === 'sealed') {
    return (
      <div className="px-4 py-10">
        <SealedNotice letterId={id} />
      </div>
    );
  }

  const backLink = (
    <Link to={`/letters/${id}/pages`} className="desk-btn">
      ‹ Pages
    </Link>
  );

  if (state !== 'ready' || !choices || letterPages.length === 0) {
    return (
      <DeskShell label="Packing your letter" back={backLink}>
        {() => (
          <div className="desk-loading" role={state === 'loading' ? 'status' : 'alert'}>
            {state === 'loading' && 'Laying out your letter…'}
            {state === 'failed' &&
              'Your letter could not be fetched. Check your connection, then reload this page.'}
            {state === 'ready' && (
              <>
                <p>Add at least one handwritten page before packing the letter.</p>
                <Link to={`/letters/${id}/pages`} className="desk-btn light">
                  Add your letter
                </Link>
              </>
            )}
          </div>
        )}
      </DeskShell>
    );
  }

  const details = (
    <>
      {oldLock && (
        <p className="mb-5 rounded-[8px] border border-[#c89a3f] bg-[#fffdf8] px-3 py-2 text-sm">
          This letter had one of the older locks. Those have been replaced by the letter box and the music
          box, so choose one of them if you still want a puzzle.
        </p>
      )}
      <ParcelDetails
        choices={choices}
        onChange={change}
        hasPhoto={hasPhoto}
        keepsakesFixed={folded}
        stampFixed={stampPlaced}
        onPaper={setPaper}
        onKeepsake={setKeepsake}
        leaving={drawer === 'leaving'}
      />
      {error && (
        <p
          role="alert"
          className="mt-5 rounded-[8px] border border-[#d6989b] bg-[#f6dfdf] px-3 py-2 text-sm text-[#961e26]"
        >
          {error}
        </p>
      )}
    </>
  );

  // Everything the desk does by hand can also be chosen here, for browsers that cannot draw it
  if (flat) {
    return (
      <div className="mx-auto max-w-xl space-y-5 px-4 py-6">
        <Link
          to={`/letters/${id}/pages`}
          className="inline-flex min-h-[44px] items-center text-sm text-[#e7dcc5]"
        >
          ‹ Pages
        </Link>
        <div className="paper-surface p-5 sm:p-6">
          <h1 className="mb-2 text-2xl font-medium">Pack your letter</h1>
          <p className="mb-5 text-sm text-[#5c4e3c]">
            This browser can’t show the 3D desk, so choose everything here. Your letter arrives just the same.
          </p>
          {details}
          <Button size="lg" className="mt-6 w-full" disabled={saving} onClick={() => void finish()}>
            {saving ? 'Sealing…' : 'Seal it and get the link'}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
      <DeskShell label="Packing your letter" back={backLink}>
        {(startSound) => (
          <>
            <LetterDesk
              mode="pack"
              source={source}
              startSound={startSound}
              paused={drawer !== null}
              notice={notice}
              onHandle={(handle) => {
                desk.current = handle;
              }}
              onUnsupported={() => setFlat(true)}
              events={{
                change: ({ items, stamp }) => {
                  setStampPlaced(stamp !== null);
                  setChoices(
                    (prev) =>
                      prev && {
                        ...prev,
                        envelope: {
                          ...prev.envelope,
                          stampTheme: (stamp && STAMP_IDS[stamp.n]) || prev.envelope.stampTheme,
                        },
                        desk: {
                          ...prev.desk,
                          keepsakes: items,
                          stamp: stamp && { x: stamp.x, y: stamp.y, r: stamp.r },
                        },
                      },
                  );
                },
                pickPhoto: () => photoInput.current?.click(),
                photoStays: () => {
                  setNotice('Your photo stays with the letter. You can remove it from Pages.');
                  window.setTimeout(() => setNotice(null), 4000);
                },
                posted: () => setDrawer('leaving'),
              }}
              controls={(step, at) => (
                <PackControls
                  step={step.index}
                  onFolded={setFolded}
                  hasPhoto={hasPhoto}
                  doStep={at.doStep}
                  read={at.read}
                  choosePhoto={() => photoInput.current?.click()}
                  changePaper={() =>
                    setPaper((DESK_PAPER_IDS.indexOf(choices.desk.paper) + 1) % DESK_PAPER_IDS.length)
                  }
                  openDetails={() => setDrawer('details')}
                />
              )}
            />
            {drawer && (
              <DetailsDrawer
                title={drawer === 'leaving' ? 'Before it goes' : 'Letter details'}
                onClose={() => {
                  if (drawer === 'leaving') desk.current?.restart();
                  if (drawer === 'leaving') setStampPlaced(false);
                  closeDrawer();
                }}
                actions={
                  <>
                    <Button
                      disabled={saving}
                      onClick={() => void finish()}
                      variant={drawer === 'leaving' ? 'primary' : 'secondary'}
                    >
                      {saving
                        ? 'Saving…'
                        : drawer === 'leaving'
                          ? 'Get the private link'
                          : 'Finish without packing'}
                    </Button>
                    <Button
                      variant={drawer === 'leaving' ? 'ghost' : 'primary'}
                      disabled={saving}
                      onClick={() => {
                        if (drawer === 'leaving') {
                          desk.current?.restart();
                          setStampPlaced(false);
                        }
                        closeDrawer();
                      }}
                    >
                      {drawer === 'leaving' ? 'Pack it again' : 'Back to the desk'}
                    </Button>
                  </>
                }
              >
                {details}
              </DetailsDrawer>
            )}
          </>
        )}
      </DeskShell>
      <input
        ref={photoInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        aria-label="Choose a photo to tuck in"
        onChange={(e) => void addPhoto(e)}
      />
    </>
  );
}

function PackControls({
  step,
  onFolded,
  hasPhoto,
  doStep,
  read,
  choosePhoto,
  changePaper,
  openDetails,
}: {
  step: number;
  onFolded: (folded: boolean) => void;
  hasPhoto: boolean;
  doStep: () => void;
  read: () => void;
  choosePhoto: () => void;
  changePaper: () => void;
  openDetails: () => void;
}) {
  const open = step === 0;
  useEffect(() => onFolded(!open), [open, onFolded]);
  return (
    <>
      {open && (
        <>
          <button type="button" className="desk-btn" onClick={changePaper}>
            Change paper
          </button>
          <button type="button" className="desk-btn light" onClick={choosePhoto}>
            {hasPhoto ? 'Change photo' : 'Add your photo'}
          </button>
          <button type="button" className="desk-btn light" onClick={read}>
            Read letter
          </button>
        </>
      )}
      <button type="button" className="desk-btn" onClick={openDetails}>
        Details
      </button>
      <button type="button" className="desk-btn" onClick={doStep}>
        Do this step
      </button>
    </>
  );
}

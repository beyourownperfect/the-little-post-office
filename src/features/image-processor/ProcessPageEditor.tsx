import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Crop,
  Eye,
  Redo2,
  RotateCcw,
  RotateCw,
  Scan,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { Button } from '../../components/Button';
import { SealedNotice } from '../../components/SealedNotice';
import { isLetterSealed } from '../../domain/letter';
import { detectPaperQuadFromImageData } from '../../domain/edgeDetect';
import { isValidCropQuad } from '../../domain/homography';
import { MAX_PROCESSED_LONG_EDGE } from '../../domain/page';
import {
  FULL_FRAME_QUAD,
  PAPER_PRESETS,
  PAPER_PRESET_LIST,
  PAPER_TEXTURES,
  PAPER_TEXTURE_LIST,
  computeAspectQuad,
  configsEqual,
  createHistory,
  createOriginalProcessingConfig,
  pushHistory,
  redoHistory,
  rotateQuad90,
  undoHistory,
  type CropAspectPreset,
  type CropQuad,
  type HistoryState,
  type PaperTextureId,
  type ProcessingConfig,
  type ProcessingPresetId,
} from '../../domain/processing';
import { playPaperSelect } from '../../domain/foley';
import {
  canvasToCleanBlob,
  decodeImageNormalized,
  renderProcessedCanvasAsync,
  rotateCanvas,
} from '../../services/imagePipeline';
import { getLetterRepository } from '../../services/letterRepository';
import { CropQuadOverlay } from './CropQuadOverlay';

type EditorMode = 'finish' | 'crop';

const PREVIEW_MAX_EDGE = 960;

export function ProcessPageEditor() {
  const { id: letterId, pageId } = useParams<{ id: string; pageId: string }>();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [sealed, setSealed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [mode, setMode] = useState<EditorMode>('finish');
  const [compareOriginal, setCompareOriginal] = useState(false);
  const [pageIndex, setPageIndex] = useState<number>(0);

  const [originalCanvas, setOriginalCanvas] = useState<HTMLCanvasElement | null>(null);
  const [rotatedPreviewUrl, setRotatedPreviewUrl] = useState<string>('');
  const [rotatedSize, setRotatedSize] = useState<{ w: number; h: number }>({ w: 1, h: 1 });
  const [processedPreviewUrl, setProcessedPreviewUrl] = useState<string>('');

  const [history, setHistory] = useState<HistoryState<ProcessingConfig> | null>(null);
  const [liveQuad, setLiveQuad] = useState<CropQuad>(FULL_FRAME_QUAD);
  const initialConfigRef = useRef<ProcessingConfig | null>(null);
  const rotatedUrlRef = useRef<string>('');
  const processedUrlRef = useRef<string>('');

  const config = history?.present ?? null;

  useEffect(() => {
    return () => {
      if (rotatedUrlRef.current) URL.revokeObjectURL(rotatedUrlRef.current);
      if (processedUrlRef.current) URL.revokeObjectURL(processedUrlRef.current);
    };
  }, []);

  useEffect(() => {
    if (!letterId || !pageId) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const repo = getLetterRepository();
        const detail = await repo.getLetter(letterId!);
        if (!detail) {
          setError('Letter not found.');
          return;
        }
        if (isLetterSealed(detail.letter.status)) {
          if (!cancelled) setSealed(true);
          return;
        }
        const page = detail.pages.find((p) => p.id === pageId);
        if (!page) {
          setError('Page not found.');
          return;
        }
        const letterPages = detail.pages.filter((p) => p.kind !== 'photo');
        const idx = Math.max(0, letterPages.findIndex((p) => p.id === pageId));
        const originalBlob = await repo.getPageOriginalBlob(letterId!, pageId!);
        const decoded = await decodeImageNormalized(originalBlob);
        if (cancelled) return;

        setPageIndex(idx);
        setOriginalCanvas(decoded);
        initialConfigRef.current = page.processingConfig;
        setHistory(createHistory(page.processingConfig));
        setLiveQuad(page.processingConfig.cropQuad);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not open photograph.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [letterId, pageId]);

  const rotation = config?.rotation ?? 0;

  // Update rotated crop-view image whenever original or rotation changes
  useEffect(() => {
    if (!originalCanvas) return;
    let active = true;
    const rotated = rotateCanvas(originalCanvas, rotation);
    const scale = Math.min(1, PREVIEW_MAX_EDGE / Math.max(rotated.width, rotated.height));
    const downscaled = document.createElement('canvas');
    downscaled.width = Math.max(16, Math.round(rotated.width * scale));
    downscaled.height = Math.max(16, Math.round(rotated.height * scale));
    const ctx = downscaled.getContext('2d');
    ctx?.drawImage(rotated, 0, 0, downscaled.width, downscaled.height);
    setRotatedSize({ w: downscaled.width, h: downscaled.height });

    void canvasToCleanBlob(downscaled, 0.85).then(({ blob }) => {
      if (!active) return;
      const nextUrl = URL.createObjectURL(blob);
      if (rotatedUrlRef.current) URL.revokeObjectURL(rotatedUrlRef.current);
      rotatedUrlRef.current = nextUrl;
      setRotatedPreviewUrl(nextUrl);
    });

    return () => {
      active = false;
    };
  }, [originalCanvas, rotation]);

  // Render live processed preview (fast downscaled canvas + lazy paper texture)
  useEffect(() => {
    if (!originalCanvas || !config || mode !== 'finish') return;
    let active = true;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          let textureMissing = false;
          const rendered = await renderProcessedCanvasAsync(
            originalCanvas,
            config,
            PREVIEW_MAX_EDGE,
            () => {
              textureMissing = true;
            },
          );
          const { blob } = await canvasToCleanBlob(rendered, 0.86);
          if (!active) return;
          const nextUrl = URL.createObjectURL(blob);
          if (processedUrlRef.current) URL.revokeObjectURL(processedUrlRef.current);
          processedUrlRef.current = nextUrl;
          setProcessedPreviewUrl(nextUrl);
          if (textureMissing) {
            setNotice('Paper texture could not load offline — showing smooth tone until reconnected.');
          }
        } catch (err) {
          if (active) {
            setError(err instanceof Error ? err.message : 'Preview rendering failed.');
          }
        }
      })();
    }, 60);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [originalCanvas, config, mode]);

  const commitConfig = useCallback((next: ProcessingConfig) => {
    setHistory((prev) => (prev ? pushHistory(prev, next) : createHistory(next)));
    setLiveQuad(next.cropQuad);
    setNotice(null);
  }, []);

  function updateField<K extends keyof ProcessingConfig>(key: K, value: ProcessingConfig[K]) {
    if (!config) return;
    commitConfig({ ...config, [key]: value });
  }

  function handlePresetSelect(presetId: ProcessingPresetId) {
    if (!config) return;
    playPaperSelect();
    const preset = PAPER_PRESETS[presetId];
    commitConfig({
      ...config,
      preset: presetId,
      agingIntensity: preset.defaultAging,
    });
  }

  function handleTextureSelect(textureId: PaperTextureId) {
    if (!config) return;
    playPaperSelect();
    const meta = PAPER_TEXTURES[textureId];
    commitConfig({
      ...config,
      texture: textureId,
      textureIntensity: textureId === 'none' ? 0 : config.textureIntensity || meta.defaultIntensity,
    });
  }

  function handleAspectPreset(preset: CropAspectPreset) {
    if (!config || !originalCanvas) return;
    playPaperSelect();
    const quad = computeAspectQuad(rotatedSize.w, rotatedSize.h, preset);
    commitConfig({ ...config, cropQuad: quad });
  }

  function handleRotate(direction: 'cw' | 'ccw') {
    if (!config) return;
    const nextRot = ((config.rotation + (direction === 'cw' ? 90 : 270)) % 360) as
      | 0
      | 90
      | 180
      | 270;
    const nextQuad = rotateQuad90(config.cropQuad, direction);
    commitConfig({ ...config, rotation: nextRot, cropQuad: nextQuad });
  }

  function handleAutoDetectPaper() {
    if (!originalCanvas || !config) return;
    const rotated = rotateCanvas(originalCanvas, config.rotation);
    const scale = Math.min(1, 320 / Math.max(rotated.width, rotated.height));
    const tiny = document.createElement('canvas');
    tiny.width = Math.max(40, Math.round(rotated.width * scale));
    tiny.height = Math.max(40, Math.round(rotated.height * scale));
    const ctx = tiny.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(rotated, 0, 0, tiny.width, tiny.height);
    const data = ctx.getImageData(0, 0, tiny.width, tiny.height);
    const detected = detectPaperQuadFromImageData(data);

    if (!detected) {
      setNotice('Edges were hard to tell apart from the background — drag the 4 corners manually.');
      return;
    }
    commitConfig({ ...config, cropQuad: detected.quad });
    setNotice('Paper outline found — fine-tune any corner if needed.');
  }

  function handleRestoreOriginal() {
    commitConfig(createOriginalProcessingConfig());
    setMode('finish');
    setCompareOriginal(false);
    setNotice('Restored to untouched original framing and tone.');
  }

  function handleUndo() {
    setHistory((prev) => {
      if (!prev) return prev;
      const next = undoHistory(prev);
      setLiveQuad(next.present.cropQuad);
      return next;
    });
  }

  function handleRedo() {
    setHistory((prev) => {
      if (!prev) return prev;
      const next = redoHistory(prev);
      setLiveQuad(next.present.cropQuad);
      return next;
    });
  }

  async function handleSave() {
    if (!originalCanvas || !config || !letterId || !pageId) return;
    if (!isValidCropQuad(config.cropQuad)) {
      setError('The crop corners cross or cover too little of the page. Adjust them before saving.');
      setMode('crop');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const rendered = await renderProcessedCanvasAsync(originalCanvas, config, MAX_PROCESSED_LONG_EDGE);
      const { blob } = await canvasToCleanBlob(rendered, 0.88);
      await getLetterRepository().updatePageProcessing({
        letterId,
        pageId,
        processedBlob: blob,
        processingConfig: config,
        processedWidth: rendered.width,
        processedHeight: rendered.height,
        processedBytes: blob.size,
      });
      navigate(`/letters/${letterId}/pages`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save changes.');
    } finally {
      setSaving(false);
    }
  }

  if (sealed) return <SealedNotice letterId={letterId ?? ''} />;

  if (loading) {
    return (
      <div className="py-16 text-center text-sm text-[#d6cbb3]">
        Loading your handwritten page…
      </div>
    );
  }

  if (!originalCanvas || !config) {
    return (
      <div className="paper-surface mx-auto max-w-md p-8 text-center">
        <p className="text-[var(--color-ink)]">{error ?? 'Could not load editor.'}</p>
        <div className="mt-4">
          <Link to={`/letters/${letterId ?? ''}/pages`} className="text-sm font-medium text-[var(--color-terracotta)] underline">
            Back to pages
          </Link>
        </div>
      </div>
    );
  }

  const isDirty = initialConfigRef.current
    ? !configsEqual(initialConfigRef.current, config)
    : false;
  const displayedImageUrl = compareOriginal ? rotatedPreviewUrl : processedPreviewUrl || rotatedPreviewUrl;

  return (
    <div className="space-y-5">
      {/* Top Studio Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to={`/letters/${letterId}/pages`}
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm text-[#e7dcc5] hover:text-[#fffdf7] transition-colors"
        >
          <ArrowLeft className="h-4 w-4 text-[#c49a48]" aria-hidden="true" />
          <span>Page {pageIndex + 1}</span>
        </Link>

        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            aria-label="Undo"
            className="!text-[#fbf4e4] hover:!bg-[#4a2c18]"
            disabled={!history || history.past.length === 0}
            onClick={handleUndo}
          >
            <Undo2 className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Redo"
            className="!text-[#fbf4e4] hover:!bg-[#4a2c18]"
            disabled={!history || history.future.length === 0}
            onClick={handleRedo}
          >
            <Redo2 className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button size="sm" disabled={saving} onClick={() => void handleSave()}>
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>{saving ? 'Saving…' : isDirty ? 'Save page' : 'Done'}</span>
          </Button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-[10px] border border-[#e3c3c1] bg-[#fbefee] px-4 py-2.5 text-sm text-[var(--color-danger)]">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-[10px] border border-[#8db8a2] bg-[#e2f0e8] px-4 py-2.5 text-sm text-[#174d36] shadow-sm">
          {notice}
        </div>
      )}

      {/* Main Split Studio */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        {/* Preview / Crop Canvas */}
        <div className="space-y-3">
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setMode('finish');
                setCompareOriginal(false);
              }}
              className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-colors cursor-pointer ${
                mode === 'finish'
                  ? 'bg-[#fbf4e4] text-[#1c1b18] border border-[#c49a48]/80 shadow-sm'
                  : 'bg-[#1c0f07]/75 text-[#e7dcc5] border border-[#c49a48]/40 hover:bg-[#4a2c18]'
              }`}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Paper finish</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('crop')}
              className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-colors cursor-pointer ${
                mode === 'crop'
                  ? 'bg-[#fbf4e4] text-[#1c1b18] border border-[#c49a48]/80 shadow-sm'
                  : 'bg-[#1c0f07]/75 text-[#e7dcc5] border border-[#c49a48]/40 hover:bg-[#4a2c18]'
              }`}
            >
              <Crop className="h-4 w-4" aria-hidden="true" />
              <span>Crop &amp; align</span>
            </button>
          </div>

          <div className="paper-surface p-3 sm:p-5">
            {mode === 'crop' ? (
              <CropQuadOverlay
                imageUrl={rotatedPreviewUrl}
                quad={liveQuad}
                aspectWidth={rotatedSize.w}
                aspectHeight={rotatedSize.h}
                onChange={setLiveQuad}
                onCommit={(nextQuad) => commitConfig({ ...config, cropQuad: nextQuad })}
              />
            ) : (
              <div className="relative flex items-center justify-center rounded-[8px] bg-[#2a1a10] p-3 sm:p-5 min-h-[300px] border border-[#c49a48]/35">
                {displayedImageUrl && (
                  <img
                    src={displayedImageUrl}
                    alt={compareOriginal ? 'Original photograph' : 'Processed letter preview'}
                    className="max-h-[65dvh] w-auto rounded-[2px] shadow-md"
                  />
                )}
                {compareOriginal && (
                  <span className="absolute left-4 top-4 rounded-full bg-[#2b231d]/85 px-3 py-1 font-semibold text-[13px] text-[#fffdf9] shadow-sm">
                    Original
                  </span>
                )}
              </div>
            )}

            {mode === 'finish' && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <Button
                  variant={compareOriginal ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setCompareOriginal((v) => !v)}
                >
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  <span>{compareOriginal ? 'Showing original' : 'Compare original'}</span>
                </Button>
                <p className="text-xs text-[var(--color-ink-muted)]">
                  Original photo is preserved untouched.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right Controls Panel */}
        <aside className="paper-card p-5 space-y-6">
          {mode === 'crop' ? (
            <>
              <div className="space-y-2.5">
                <h2 className="text-lg font-medium text-[var(--color-ink)]">Align paper</h2>
                <p className="text-xs text-[var(--color-ink-muted)] leading-relaxed">
                  Drag the four corners onto the edges of your paper to straighten perspective distortion.
                </p>
                <Button variant="secondary" className="w-full" onClick={handleAutoDetectPaper}>
                  <Scan className="h-4 w-4" aria-hidden="true" />
                  <span>Detect paper edges</span>
                </Button>
                <Button
                  variant="ghost"
                  className="w-full"
                  onClick={() => commitConfig({ ...config, cropQuad: FULL_FRAME_QUAD })}
                >
                  Use full frame
                </Button>
              </div>

              <div className="space-y-2.5 border-t border-[var(--color-linen)] pt-5">
                <h2 className="text-base font-medium text-[var(--color-ink)]">Frame shape</h2>
                <p className="text-[11px] text-[var(--color-ink-muted)]">
                  Pick Portrait for tall pages or Landscape for horizontal letters.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ['free', 'Full / Free'],
                      ['portrait', 'Portrait (3:4)'],
                      ['landscape', 'Landscape (4:3)'],
                      ['square', 'Square (1:1)'],
                    ] as const
                  ).map(([id, label]) => (
                    <Button
                      key={id}
                      variant="secondary"
                      size="sm"
                      onClick={() => handleAspectPreset(id)}
                    >
                      <span>{label}</span>
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 border-t border-[var(--color-linen)] pt-5">
                <h2 className="text-base font-medium text-[var(--color-ink)]">Rotate</h2>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="secondary" onClick={() => handleRotate('ccw')}>
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>Left 90°</span>
                  </Button>
                  <Button variant="secondary" onClick={() => handleRotate('cw')}>
                    <RotateCw className="h-4 w-4" aria-hidden="true" />
                    <span>Right 90°</span>
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-3">
                <h2 className="text-lg font-medium text-[var(--color-ink)]">Paper treatment</h2>
                <div className="space-y-2">
                  {PAPER_PRESET_LIST.map((preset) => {
                    const selected = config.preset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handlePresetSelect(preset.id)}
                        className={`flex w-full min-h-[52px] items-center gap-3 rounded-[10px] border px-3 py-2 text-left transition-colors cursor-pointer ${
                          selected
                            ? 'border-[var(--color-terracotta)] bg-[var(--color-parchment)]'
                            : 'border-[var(--color-linen)] bg-[#fffdf9] hover:bg-[var(--color-ivory)]'
                        }`}
                      >
                        <span
                          className="h-7 w-7 shrink-0 rounded-full border border-[#8b6d52]/35 shadow-inner"
                          style={{ backgroundColor: preset.swatchHex }}
                          aria-hidden="true"
                        />
                        <span className="min-w-0">
                          <span className="block text-sm font-medium text-[var(--color-ink)]">
                            {preset.label}
                          </span>
                          <span className="block text-xs text-[var(--color-ink-muted)] truncate">
                            {preset.description}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3 border-t border-[var(--color-linen)] pt-5">
                <h2 className="text-lg font-medium text-[var(--color-ink)]">Paper texture</h2>
                <div className="grid grid-cols-2 gap-2">
                  {PAPER_TEXTURE_LIST.map((tex) => {
                    const selected = config.texture === tex.id;
                    const thumbUrl = tex.fileName
                      ? `${import.meta.env.BASE_URL}textures/${tex.fileName}`
                      : null;
                    return (
                      <button
                        key={tex.id}
                        type="button"
                        onClick={() => handleTextureSelect(tex.id)}
                        className={`flex flex-col gap-1.5 rounded-[10px] border p-2 text-left transition-colors cursor-pointer ${
                          selected
                            ? 'border-[var(--color-terracotta)] bg-[var(--color-parchment)]'
                            : 'border-[var(--color-linen)] bg-[#fffdf9] hover:bg-[var(--color-ivory)]'
                        }`}
                      >
                        <span
                          className="block h-10 w-full rounded-[6px] border border-[#8b6d52]/30 bg-[#fbf3e2] bg-cover bg-center"
                          style={thumbUrl ? { backgroundImage: `url("${thumbUrl}")` } : undefined}
                          aria-hidden="true"
                        />
                        <span>
                          <span className="block text-xs font-medium text-[var(--color-ink)]">
                            {tex.label}
                          </span>
                          <span className="block text-[10px] leading-snug text-[var(--color-ink-muted)]">
                            {tex.description}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                {config.texture !== 'none' && (
                  <SliderField
                    id="texture-intensity-slider"
                    label="Texture intensity"
                    hint="Applied only to paper areas so ink stays sharp; auto-rotates on landscape pages."
                    value={config.textureIntensity}
                    min={0}
                    max={100}
                    onChange={(v) => updateField('textureIntensity', v)}
                  />
                )}
              </div>

              <div className="space-y-4 border-t border-[var(--color-linen)] pt-5">
                <SliderField
                  id="aging-slider"
                  label="Aging warmth"
                  value={config.agingIntensity}
                  min={0}
                  max={100}
                  onChange={(v) => updateField('agingIntensity', v)}
                />
                <SliderField
                  id="readability-slider"
                  label="Paper brightening"
                  hint="Gently lifts dim lighting while keeping ink sharp."
                  value={config.readabilityBoost}
                  min={0}
                  max={100}
                  onChange={(v) => updateField('readabilityBoost', v)}
                />
                <SliderField
                  id="contrast-slider"
                  label="Ink contrast"
                  value={config.contrast}
                  min={-30}
                  max={50}
                  onChange={(v) => updateField('contrast', v)}
                />
                <SliderField
                  id="brightness-slider"
                  label="Exposure"
                  value={config.brightness}
                  min={-40}
                  max={40}
                  onChange={(v) => updateField('brightness', v)}
                />
              </div>
            </>
          )}

          <div className="border-t border-[var(--color-linen)] pt-4">
            <Button variant="ghost" size="sm" className="w-full" onClick={handleRestoreOriginal}>
              Restore untouched original
            </Button>
          </div>
        </aside>
      </div>
    </div>
  );
}

interface SliderFieldProps {
  id: string;
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}

function SliderField({ id, label, hint, value, min, max, onChange }: SliderFieldProps) {
  return (
    <div>
      <div className="flex items-center justify-between text-sm mb-1">
        <label htmlFor={id} className="font-medium text-[var(--color-ink)]">
          {label}
        </label>
        <span className="font-semibold text-[13px] text-[var(--color-ink-muted)]">{value}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[var(--color-terracotta)] cursor-pointer"
      />
      {hint && <p className="mt-0.5 text-[11px] text-[var(--color-ink-muted)]">{hint}</p>}
    </div>
  );
}

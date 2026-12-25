import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Archive, Feather, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { KeepsakeEmblem } from '../../components/KeepsakeEmblem';
import { ENVELOPE_THEMES, SEAL_THEMES } from '../../domain/envelope';
import {
  listSavedKeepsakes,
  removeFromKeepsakeBox,
  type SavedKeepsakeRecord,
} from '../../services/keepsakeService';

export function KeepsakeBoxPage() {
  const [items, setItems] = useState<SavedKeepsakeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [removeTarget, setRemoveTarget] = useState<SavedKeepsakeRecord | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await listSavedKeepsakes());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function confirmRemove() {
    if (!removeTarget) return;
    await removeFromKeepsakeBox(removeTarget.shareToken);
    setItems((prev) => prev.filter((item) => item.shareToken !== removeTarget.shareToken));
    setRemoveTarget(null);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono-meta text-xs uppercase tracking-[0.18em] text-[#e5c378]">
            Private Treasury
          </p>
          <h1 className="mt-1 text-3xl font-medium text-[#fbf3e2]">Keepsake Box</h1>
          <p className="mt-1 text-sm text-[#cfcfc1]">
            Letters someone took the time to write for you — kept safe on this device (and synced when signed in).
          </p>
        </div>
        <Link
          to="/letters/new"
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[8px] border border-[#c89a3f]/55 bg-[#961e26] px-4 text-sm font-medium text-[#fff7eb] hover:bg-[#75151c]"
        >
          <Feather className="h-4 w-4" aria-hidden="true" />
          <span>Write a letter</span>
        </Link>
      </div>

      <div className="walnut-tray rounded-[16px] p-4 sm:p-6">
        <div className="baize-mat rounded-[12px] p-4 sm:p-6 min-h-[260px]">
          {loading ? (
            <p className="py-12 text-center text-sm text-[#cfcfc1]">Opening the drawer…</p>
          ) : items.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <Archive className="mx-auto h-9 w-9 text-[#c89a3f]/75" aria-hidden="true" />
              <h2 className="text-xl font-medium text-[#fbf3e2]">Your box is waiting for its first letter</h2>
              <p className="mx-auto max-w-md text-sm text-[#cfcfc1]">
                Whenever someone sends you a letter, tap <strong>“Keep in my Keepsake Box”</strong> while reading to tuck it inside here forever.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item, idx) => {
                const envTheme = ENVELOPE_THEMES[item.envelopeTheme];
                const seal = SEAL_THEMES[item.sealTheme];
                const tilt = idx % 2 === 0 ? '-rotate-1' : 'rotate-1';
                return (
                  <article
                    key={item.shareToken}
                    className={`relative rounded-[10px] overflow-hidden shadow-[0_14px_28px_rgba(0,0,0,0.35)] transition-transform hover:rotate-0 hover:-translate-y-1 ${tilt}`}
                    style={{
                      backgroundColor: envTheme.bgHex,
                      border: `1.5px solid ${envTheme.paperEdgeHex}`,
                      color: envTheme.textHex,
                    }}
                  >
                    {envTheme.hasAirmailStripe && <div className="airmail-stripe w-full" aria-hidden="true" />}
                    <div className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono-meta text-[10px] uppercase tracking-[0.14em]" style={{ color: envTheme.mutedTextHex }}>
                            {item.displayDate || 'KEEPSAKE'}
                          </p>
                          <h2 className="mt-0.5 font-serif-display text-lg font-medium leading-snug">
                            {item.title || (item.senderDisplayName ? `From ${item.senderDisplayName}` : 'Saved letter')}
                          </h2>
                          {item.senderDisplayName && (
                            <p className="text-xs" style={{ color: envTheme.mutedTextHex }}>
                              From {item.senderDisplayName}
                            </p>
                          )}
                        </div>
                        <span
                          className="h-7 w-7 shrink-0 rounded-full border shadow-sm"
                          style={{ backgroundColor: seal.waxHex, borderColor: seal.rimHex }}
                          aria-hidden="true"
                        />
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: `${envTheme.paperEdgeHex}88` }}>
                        <Link
                          to={`/l/${encodeURIComponent(item.shareToken)}`}
                          className="inline-flex min-h-[36px] items-center rounded-[6px] bg-[#961e26] px-3 text-xs font-medium text-[#fff7eb] hover:bg-[#75151c]"
                        >
                          Open again
                        </Link>
                        <div className="flex items-center gap-1.5">
                          <KeepsakeEmblem id={item.keepsake} size={28} />
                          <button
                            type="button"
                            aria-label={`Remove ${item.title || 'letter'} from Keepsake Box`}
                            onClick={() => setRemoveTarget(item)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-[6px] hover:bg-black/10 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4 opacity-70" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove from Keepsake Box?"
        description="This only removes the bookmark from your drawer. If you downloaded an offline backup file, that file stays safe."
        confirmLabel="Remove"
        onConfirm={() => void confirmRemove()}
        onCancel={() => setRemoveTarget(null)}
      />
    </div>
  );
}

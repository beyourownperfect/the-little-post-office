/** The licences of some recordings ask for these names to be shown wherever they can be heard. */
export function SoundCredits() {
  return (
    <details className="text-sm font-normal leading-relaxed [&_a]:underline [&_a]:underline-offset-2">
      <summary className="flex min-h-[44px] cursor-pointer items-center font-semibold">Sound credits</summary>
      <p>
        Rain by <a href="https://freesound.org/people/alex36917/sounds/524605/">alex36917</a> and ocean by{' '}
        <a href="https://freesound.org/people/Luftrum/sounds/48412/">Luftrum</a>, both CC BY, edited by
        Porrumentzio and trimmed here.
      </p>
      <p className="mt-2">
        Music box notes from the{' '}
        <a href="https://github.com/gleitz/midi-js-soundfonts">FluidR3 soundfont by Frank Wen</a>, prepared by
        Benjamin Gleitzman, <a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a>, trimmed
        here.
      </p>
      <p className="mt-2">
        Fire by <a href="https://soundbible.com/1543-Fireplace.html">ezwa</a>, public domain, and river by{' '}
        <a href="https://freesound.org/people/gluckose/sounds/333987/">gluckose</a>, CC0. The hands-on sounds
        are public domain or CC0, by bb, CaptSubtle, Kenney, plinkfx, rubberduck and others, collected in the{' '}
        <a href="https://github.com/Robj1925/free-sfx-library">free SFX library</a>.
      </p>
    </details>
  );
}

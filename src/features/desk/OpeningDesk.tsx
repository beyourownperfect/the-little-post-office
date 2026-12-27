import { useState, type ReactNode } from 'react';
import type { PuzzleId } from '../../domain/envelope';
import { DeskShell } from './DeskShell';
import { LetterDesk } from './LetterDesk';
import type { LetterSource } from './letterSource';
import { PuzzleStage } from './PuzzleStage';

interface OpeningDeskProps {
  source: LetterSource;
  puzzle: PuzzleId | null;
  puzzleLevel: number;
  hidden?: boolean;
  onReadLetter?: () => void;
  onUnsupported: () => void;
  /** Leaves the opening for the page with everything on it. */
  onSkip: () => void;
  /** Buttons for when the letter lies open. */
  afterwards: ReactNode;
}

/** What someone who receives a letter sees: the puzzle if there is one, then the envelope, then the letter. */
export function OpeningDesk({
  source,
  puzzle,
  puzzleLevel,
  hidden = false,
  onReadLetter,
  onUnsupported,
  onSkip,
  afterwards,
}: OpeningDeskProps) {
  const [playing, setPlaying] = useState(puzzle !== null);
  return (
    <DeskShell label="Your letter" hidden={hidden}>
      {(startSound) =>
        playing && puzzle ? (
          <PuzzleStage
            puzzle={puzzle}
            level={puzzleLevel}
            to={source.to}
            startSound={startSound}
            onSolved={() => setPlaying(false)}
          />
        ) : (
          <LetterDesk
            mode="open"
            source={source}
            startSound={startSound}
            paused={hidden}
            onReadLetter={onReadLetter}
            onUnsupported={onUnsupported}
            controls={(step, desk) =>
              step.done ? (
                <>
                  <button type="button" className="desk-btn light" onClick={desk.read}>
                    {source.pageCount > 1 ? `Read all ${source.pageCount} pages` : 'Read letter'}
                  </button>
                  {source.photos.length > 0 && (
                    <button type="button" className="desk-btn light" onClick={desk.viewPhotos}>
                      {source.photos.length > 1 ? `View ${source.photos.length} photos` : 'View photo'}
                    </button>
                  )}
                  {afterwards}
                </>
              ) : (
                <>
                  <button type="button" className="desk-btn" onClick={desk.doStep}>
                    Do this step
                  </button>
                  <button type="button" className="desk-btn" onClick={onSkip}>
                    Skip to letter
                  </button>
                </>
              )
            }
          />
        )
      }
    </DeskShell>
  );
}

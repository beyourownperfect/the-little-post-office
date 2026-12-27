import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Feather } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { DeskShell } from '../desk/DeskShell';
import { LetterDesk } from '../desk/LetterDesk';
import { sampleLetter } from '../desk/sampleLetter';

/** Wide screens have room for the words beside the desk. Matches the media query in desk.css. */
const WIDE = '(min-width: 960px) and (min-height: 540px)';

function useWide() {
  const [wide, setWide] = useState(() => window.matchMedia?.(WIDE).matches ?? false);
  useEffect(() => {
    const query = window.matchMedia?.(WIDE);
    if (!query) return;
    const change = () => setWide(query.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  return wide;
}

const STEPS = [
  ['Write it on paper', 'Then take a photo of the page. Your handwriting arrives just as you wrote it.'],
  ['Pack it by hand', 'Tuck in a photo or a keepsake, fold it, seal it with wax and pick a stamp.'],
  ['Send one private link', 'They open the envelope on their phone or computer. No account needed.'],
] as const;

/** The front door says what the post office is for, beside a sample letter anyone can open. */
export function HomePage() {
  const { user } = useAuth();
  const wide = useWide();
  const [flat, setFlat] = useState(false);
  const [laid, setLaid] = useState(false);
  const [opened, setOpened] = useState(false);

  const write = (
    <Link to="/letters/new" className="desk-btn wax desk-write">
      <Feather aria-hidden="true" />
      Write a letter
    </Link>
  );

  return (
    <div className="desk-home">
      <DeskShell
        label="The Little Post Office"
        back={
          <nav aria-label="Primary navigation" className="desk-links">
            <Link to={user ? '/letters' : '/sign-in'} className="desk-btn">
              {user ? 'My letters' : 'Sign in'}
            </Link>
            <Link to="/box" className="desk-btn">
              Keepsake box
            </Link>
          </nav>
        }
      >
        {(startSound) => (
          <>
            <div className={`desk-home-intro ${opened ? 'opened' : ''}`}>
              {wide && <p className="desk-home-name">The Little Post Office</p>}
              <h1>Write to someone you love, by hand.</h1>
              <p className="desk-home-why">
                {wide
                  ? 'A message gets scrolled past. A letter in your own handwriting gets read slowly, and kept.'
                  : 'Photograph your handwritten page, seal it in an envelope and send it as a private link.'}
              </p>
              {wide && (
                <>
                  <ol className="desk-home-steps">
                    {STEPS.map(([title, text]) => (
                      <li key={title}>
                        <strong>{title}</strong>
                        <span>{text}</span>
                      </li>
                    ))}
                  </ol>
                  {write}
                  {!user && <p className="desk-home-note">Sign in with your email. No password to remember.</p>}
                </>
              )}
            </div>
            {!wide && (flat || !laid) && (
              <footer className="desk-bar bottom desk-home-wait">{write}</footer>
            )}
            {!flat && (
              <LetterDesk
                mode="open"
                source={sampleLetter}
                startSound={startSound}
                onUnsupported={() => setFlat(true)}
                onStep={(step) => {
                  setLaid(true);
                  setOpened(step.index > 0 || step.done);
                }}
                headroom={wide || opened ? undefined : 230}
                controls={(step, desk) => (
                  <>
                    {step.done ? (
                      <>
                        <button type="button" className="desk-btn light" onClick={desk.read}>
                          Read letter
                        </button>
                        <button type="button" className="desk-btn light" onClick={desk.viewPhotos}>
                          View photo
                        </button>
                      </>
                    ) : (
                      <button type="button" className="desk-btn light" onClick={desk.doStep}>
                        {opened ? 'Do this step' : 'Open a sample letter'}
                      </button>
                    )}
                    {/* last, so the hint stays beside the sample letter it talks about */}
                    {!wide && write}
                  </>
                )}
              />
            )}
          </>
        )}
      </DeskShell>
    </div>
  );
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { DeskShell } from '../desk/DeskShell';
import { LetterDesk } from '../desk/LetterDesk';
import { sampleLetter } from '../desk/sampleLetter';

/** The front door is the desk itself, with a sealed letter on it that anyone can open. */
export function HomePage() {
  const { user } = useAuth();
  const [flat, setFlat] = useState(false);
  const [laid, setLaid] = useState(false);
  const [opened, setOpened] = useState(false);

  const write = (
    <Link to="/letters/new" className="desk-btn wax">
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
            {(flat || !laid) && <footer className="desk-bar bottom desk-home-wait">{write}</footer>}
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
                headroom={opened ? undefined : 230}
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
                        {opened ? 'Do this step' : 'Open this letter'}
                      </button>
                    )}
                    {write}
                  </>
                )}
              />
            )}
            <div className={`desk-home-title ${opened ? 'off' : ''}`}>
              <h1>Some things are still worth writing down.</h1>
              <p>Send your own handwriting, folded, sealed and stamped by hand.</p>
            </div>
          </>
        )}
      </DeskShell>
    </div>
  );
}

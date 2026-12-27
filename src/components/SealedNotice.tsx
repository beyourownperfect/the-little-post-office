import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';

/** Shown in place of the editing screens once a letter is in the recipient's hands. */
export function SealedNotice({ letterId }: { letterId: string }) {
  return (
    <div className="paper-surface mx-auto max-w-md p-8 text-center space-y-3">
      <Lock className="mx-auto h-7 w-7 text-[#8e1b22]" aria-hidden="true" />
      <h1 className="text-2xl font-medium text-[#1c1b18]">This letter is sealed</h1>
      <p className="text-sm text-[#5c4e3c]">
        What you sent stays exactly as it is. To change it, revoke its link first. The person you
        sent it to can&apos;t open it again until you seal it and share the new link.
      </p>
      <Link
        to={`/letters/${letterId}`}
        className="inline-flex min-h-[44px] items-center rounded-full border border-[#c49a48]/55 bg-[#8e1b22] px-5 text-sm font-medium text-[#fff7eb] hover:bg-[#6f1218]"
      >
        Go to letter details
      </Link>
    </div>
  );
}

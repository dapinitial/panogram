"use client";

import { useState } from "react";
import { Field } from "./controls";
import { useStudio } from "./useStudio";
import { useStudioActions } from "./useStudioActions";

// Team: who can edit trips, pending invites, invite by email. Revoking asks first,
// and nobody can revoke themselves or an admin.

export default function TeamSection({ userId }: { userId: string }) {
  const editors = useStudio((s) => s.editors);
  const invites = useStudio((s) => s.invites);
  const { invite, unInvite, revokeEditor } = useStudioActions();
  const [inviteEmail, setInviteEmail] = useState("");
  const [pendingRevoke, setPendingRevoke] = useState<string | null>(null);

  async function sendInvite() { if (await invite(inviteEmail)) setInviteEmail(""); }
  async function revoke(handle: string) { await revokeEditor(handle); setPendingRevoke(null); }

  return (<>
    <ul className="st-list">
      {editors.map((e) => {
        const me = e.id === userId;
        return (
          <li className="st-person" key={e.id}>
            <span>@{e.handle}{e.isAdmin && <em> · admin</em>}{me && <em> · you</em>}</span>
            {!e.isAdmin && !me && (pendingRevoke === e.handle ? (
              <span className="st-confirm-row">
                <button type="button" className="st-x" title="Confirm remove access" aria-label={`Confirm remove @${e.handle}`} onClick={() => revoke(e.handle)}>✓</button>
                <button type="button" className="st-undo" title="Cancel" aria-label="Cancel" onClick={() => setPendingRevoke(null)}>↩</button>
              </span>
            ) : (
              <button type="button" className="st-x" title="Remove access" aria-label={`Remove @${e.handle}`} onClick={() => setPendingRevoke(e.handle)}>✕</button>
            ))}
          </li>
        );
      })}
      {invites.map((em) => (
        <li className="st-person is-invite" key={em}>
          <span>{em} <em>· invited</em></span>
          <button type="button" className="st-x" title="Cancel invite" aria-label={`Cancel invite for ${em}`} onClick={() => unInvite(em)}>✕</button>
        </li>
      ))}
    </ul>
    <Field label="Invite an editor">
      <input type="email" placeholder="invite by email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") sendInvite(); }} />
    </Field>
    <button type="button" className="st-btn" onClick={sendInvite}>Invite</button>
    <p className="st-hint">They sign in with a magic link at /studio and are let in automatically.</p>
  </>);
}

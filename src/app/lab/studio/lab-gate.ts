// Whether the dev page may show the Studio. It runs the real Studio with the browser's session,
// and the /studio sign-in cookie is on the same origin: signed in, a Save here would be accepted
// and could write this page's local photo previews into a real trip, and userId "dev" would hide
// the "cannot revoke yourself" guard. So it is shown only to a signed-out visitor.

export type LabGate = "checking" | "signed-in" | "open";

/** `session`: undefined while the first check is running, else whether a session exists. No database configured counts as signed out. */
export function labGate(session: boolean | undefined): LabGate {
  if (session === undefined) return "checking";
  return session ? "signed-in" : "open";
}

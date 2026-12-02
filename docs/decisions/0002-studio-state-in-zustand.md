# 0002 — The Studio's state lives in one Zustand store (2026-12-02)

**Decided.** The Studio's state (the draft trip, the open section, the view, the selected marker,
playing or not) is one Zustand store, `useStudio` in `src/components/studio/useStudio.ts`. The store is
synchronous and has no network calls, so it is tested in node; network calls are in
`useStudioActions.ts`. The reel's playhead stays outside React and is read by subscription.

**Why.** The top bar, rail, inspector, timeline and map all read and change the same draft. One store
replaces about twenty `useState` calls in one component, and nothing re-renders sixty times a second.

**Rejected.** React context with a reducer (every consumer re-renders, more ceremony). Redux (far more
than this needs). Web Components inside the app (a second component model beside React).

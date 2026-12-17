// No 'use client' here on purpose: Next.js (webpack) rejects `export *` in a client module. components.js and runtime.js
// carry the directive, so they are the client boundary; this entry only re-exports them.
// The React components are generated from the Custom Elements Manifest (scripts/wrappers/react.ts).
// Relative specifiers end in `.js`: Node ESM and `moduleResolution: nodenext` need it (tests/wrappers/react-dist.test.ts).
export * from './components.js';

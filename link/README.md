# The app from a link

Builds the whole app as one page that runs in a browser, with its own database saved in that browser. Nothing is sent anywhere, and two visitors never see each other's changes.

    cd link && npm install && npm run build && npm run serve

Then open http://localhost:4600. `check.cjs` opens every page as each person. `check-steps.cjs` signs, stamps, pays and reads a slip.

- Preview wording is replaced in `build.mjs`. The build stops if a phrase it should replace has changed.
- The replacements stay truthful: no real money moves, stamping is not live, and identity is not checked.
- The starting records come from `scripts/demo-story.ts`, the same story as `npm run demo`.

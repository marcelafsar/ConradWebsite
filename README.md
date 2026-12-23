# AquaTrace

Run npm ci and npm run dev with Node 24. Open the printed localhost URL. Use npm run build and npm run preview to test the static dist folder. Serve dist at the web root over HTTP or HTTPS. Keep source/ private.

The original STEP and simulator ZIP are in source/. Run node convert.cjs to regenerate parts.json and public/station.dat together if the original model needs reconverting. Mesh indices in main.js correspond to parts.txt. The CAD lid is shifted for assembly. Water, cables, materials and separation distances are illustrative.

The Simulation Lab is in simulator/. simulator/model.js is the supplied calculation code from source/simulator/model.js with only its export line changed. npm test checks that every output still matches the original. Results are simulated. The previous simulator page is kept in source/previous-simulator/ and is not published. AquaTrace is a working name. Confirm the brand and copy with the team before publication.

With npm run preview running and Chrome installed, node check.mjs tests the built site and saves screenshots to previews/. Pass another address as the first argument if port 4173 is taken. Add --poster to refresh the model poster after a model change, then rebuild. The build writes third-party licences to dist/licenses.md.

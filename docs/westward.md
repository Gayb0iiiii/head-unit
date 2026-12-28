# Westward Maps

Edit only the files under `maps/`. Run `npm run build` and `npm test` with Node 24.
Run `npm start` and open http://127.0.0.1:8095/ for the shell preview, or /maps/ for the standalone UI.
Serve over localhost or HTTPS for GPS and offline storage. Do not open the HTML as a file.
Export to the Westward Sites checkout with `node scripts/export-maps.mjs /path/to/site/dist`.
This checks the complete static payload against the local build. Publish separately. No kiosk code or IPC goes to Sites.
Keep the Mac copy in sync by exporting to its web directory with the same command.

The Orange Pi kiosk embeds a separate sandboxed WebContentsView backed by a static loopback server
on 127.0.0.1 port 8796. A conflict disables Maps. It has no headunit API. The preload provides
close, hide notification and a current fix only while visible. Camera, projection and cluster take priority.
No changes to native music ownership. Use the close control to get back. Recording is foreground only.
Saved places, GPX logs and caches are local per origin and browser profile. They do not transfer.
OpenStreetMap receives tile requests, Nominatim receives online searches, and OSRM receives route endpoints.
The postcode index checks GitHub daily. Local caches can be evicted. No offline route engine is included.

The unchanged starter atlas comes from Gayb0iiiii/wa-maps-data at b231c10923c82dae328ee17a2c2cb7b05abbbec5,
validation-starter/starter-atlas.zip. See maps/credits.txt for attribution and licences.
Do not interpret names, overview roads, or mapped sections as public access or current road conditions.
Update the pinned atlas only after checking its provenance and format. No automatic unsigned pack installation.

Based on LIVI by Lasse Heitgres (https://github.com/f-io/LIVI)

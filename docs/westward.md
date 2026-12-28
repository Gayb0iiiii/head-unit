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
OpenStreetMap receives tile requests and Nominatim receives online searches. Endpoints are routed locally.
Offline caches can be evicted. In a browser, open Offline and check readiness before losing connectivity.
To reproduce the routing data, install Python osmium and run
`python scripts/wa-roads.py western-australia-261227.osm.pbf maps/roads.bin` using the WA Geofabrik extract.
Run `node scripts/maps-cache.mjs --write` after editing Maps assets. The build checks the hashes.
The gzip payload contains little-endian counts, a JSON name and turn table, then varint-coded ways.
The worker uses A* with directed edges, conservative car access filtering and via-node turn rules.
Mapped sections are a snapshot. Via-way and conditional restrictions, live closures, traffic, private gates
and off-road trail navigation are outside this model. Nearest road node gaps are reported on each route.
Run `python tests/maps-ui.py http://127.0.0.1:8095/maps/` against npm start with Playwright and Chromium.
The isolated maps-smoke.mjs Electron fixture expects the built dist directory and no live core.

The unchanged starter atlas comes from Gayb0iiiii/wa-maps-data at b231c10923c82dae328ee17a2c2cb7b05abbbec5,
validation-starter/starter-atlas.zip. See maps/credits.txt for attribution and licences.
Do not interpret names, overview roads, or mapped sections as public access or current road conditions.
The shared browser client checks the public validation/starter-atlas-20261213 branch daily when open
and online. It reads only validation-starter/starter-atlas.zip at the resolved Git commit. Blob hash, size
and data checks precede replacement of the cached archive. This trusts the repository owner and GitHub
over HTTPS. It is separate from signed production map packs and never installs host code.
An unchanged validation archive yields no new tracks even if main receives data pipeline commits.

Based on LIVI by Lasse Heitgres (https://github.com/f-io/LIVI)

## Recreational 4WD guides

The website, Mac build and kiosk bundle maps/tracks.json and retrieve the separate reference
directory from [westward/wa-tracks](https://github.com/Gayb0iiiii/wa-maps-data/tree/westward/wa-tracks).
See DIRECTORY.md there for schema, licensing and checks. The client checks GitHub on startup,
focus and reconnect when due, and hourly while open to detect when a day has passed.
Offline → Check updates forces an immediate check. A newer valid revision is stored only after
validation. A rollback, same-revision conflict, excessive removal or failed download keeps the previous
copy. A valid update appears when 4WD tracks is reopened. Data is trusted to the repository owner over
HTTPS. This directory never replaces signed production navigation data.

Discover lists guide-backed entries. Nearby uses straight-line distance to the guide start or reference
point from the map centre. Mapped shows individual named 4WD sections. Historical evidence does not
establish a right of way. Restricted records require explicit search and are excluded from Nearby.

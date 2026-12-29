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

### Signed 4WD atlas

The bundled `maps/atlas.zip` is an offline build of the WA collection using the 28 December 2026 OSM extract. See `maps/credits.txt` for attribution. The old validation archive cache cannot shadow this bundle. The [regional pipeline](https://github.com/Gayb0iiiii/wa-maps-data) builds a fresh flat atlas ZIP from the exact same regional objects as each new map release.

Startup, focus, reconnect and an hourly timer check for a due daily refresh while online. Offline → Check updates forces a check. The separate Check signed feed button reads status only. The updater verifies the immutable GitHub channel release and the pinned Ed25519 signature, persists a monotonic sequence and envelope digest, then checks the matching immutable database prerelease for `atlas.zip`. Only a changed SHA-256 triggers a download. A worker unpacks the data and validates the index, tiles, WA coordinates and linked ways before a single cache replacement. The caps are 48 MB compressed and 112 MB expanded. A missing channel, older OSM date, rollback, failed check or full cache leaves the current atlas in use. Reopen 4WD tracks after the update. The car router and guide update channel are separate.

To replace the offline baseline in a future app build, copy a verified atlas ZIP into `maps/atlas.zip`, update the bundled hash, group count and OSM day in `maps/updates.js`, refresh credits and regenerate the offline manifest. No app rebuild is needed for routine signed updates.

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

Discover lists guide-backed entries and includes atlas matches in explicit searches. Nearby uses straight-line distance to a guide start or reference point. Mapped combines reviewed OSM sections with named track and 4WD groups. Use All WA regions for the statewide atlas and type a town or alias to narrow the search. Region labels only exist on reviewed entries. Possible names and flagged records require explicit search. Unnamed area buckets, historical data and ordinary unsealed roads remain available through the raw atlas. A name, location or 4WD indication does not prove legal access or current road conditions.

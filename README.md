# Location Widget

A lightweight, dependency-free browser widget for entering geographic coordinates in multiple formats and viewing the equivalent representations side by side. It runs entirely in the browser with no build step.

## What It Does

The widget lets a user pick a coordinate format, type in a location, and see it validated and (where applicable) converted on the fly:

- **Latitude / Longitude** in three sub-formats:
  - **DD** – Decimal Degrees (e.g. `39.7392`)
  - **DMM** – Degrees Decimal Minutes (e.g. `39° 44.352'`)
  - **DMS** – Degrees Minutes Seconds (e.g. `39° 44' 21.12"`)
- **UTM** – Universal Transverse Mercator (e.g. `13S 501736 4393126`)
- **MGRS** – Military Grid Reference System (e.g. `13STD 01736 93126`)

For latitude/longitude input it supports two coordinate styles:

- **Absolute (±)** – signed values, where negative means South or West.
- **Cardinal (N/S, E/W)** – unsigned values with a direction toggle button.

As the user types, input is validated (range and numeric checks per field), invalid fields are highlighted, and a summary panel shows the coordinate rendered in **all five formats at once** — DD, DMS, DDM, UTM, and MGRS — regardless of which format was used for input.

## Features

- Live, debounced input validation with inline error messages.
- Two-way conversion between every format (DD, DMM, DMS, UTM, MGRS) through a single decimal-degrees hub, so the display panel always stays in sync.
- Toggle between absolute (signed) and cardinal (N/S, E/W) styles, with automatic value/direction conversion.
- Range checks per format (latitude −90…90, longitude −180…180, minutes/seconds 0…60).
- Real UTM and MGRS conversion (WGS84) with format validation on input.
- No build tooling, no module bundler, no dependencies — `js/location-utils.js` is a single self-contained classic script that drops into a plain `<script>` tag (or a JSP page).

## Tech Stack

- **[petite-vue](https://github.com/vuejs/petite-vue)** – a ~6KB subset of Vue used for the reactive UI, bundled locally at `js/petite-vue.min.js`.
- **[Bulma](https://bulma.io/)** – CSS framework for layout and styling, bundled locally under `css/`.
- **Vanilla JavaScript** – all coordinate logic lives in `js/location-utils.js`, a plain (non-module) script. The UTM/MGRS math is inlined from the open-source [`mgrs`](https://github.com/proj4js/mgrs) library (BSD-2-Clause) so there are no runtime dependencies or imports.

## Architecture

The application follows a simple two-layer split: a reactive view defined in `index.html` and a self-contained library of helper functions in `js/location-utils.js`.

```
location-widget/
├── index.html              # Markup + petite-vue app instance (UI state & computed displays)
├── package.json            # Test script (node --test); no runtime dependencies
├── js/
│   ├── petite-vue.min.js   # Reactivity / templating runtime
│   └── location-utils.js   # Conversion, validation, formatting + inlined UTM/MGRS math
├── css/
│   └── bulma.min.css       # Styling
└── test/
    └── conversions.test.js # Node test-runner unit tests
```

`location-utils.js` is wrapped in an IIFE: the inlined UTM/MGRS internals stay private, while the public helpers are attached to the global object for the browser and also exposed via `module.exports` so they can be unit tested under Node. No `import`/`export` is used, so the file works as a classic `<script>` in any page including a JSP.

### View layer (`index.html`)

The `PetiteVue.createApp({...})` call defines the component's reactive state and behavior:

- **State** – the selected `format` (`deg` / `utm` / `mgrs`), `degFormat` (`DD` / `DMM` / `DMS`), `coordStyle` (`absolute` / `cardinal`), the per-field input values (`latValue`, `lonValue`, `latDeg`, `latMin`, `latSec`, etc.), direction toggles (`latDirection`, `lonDirection`), an `errors` object, and example `placeholders`.
- **Computed getters** – a single `display` getter resolves the coordinate once and returns the read-only `{ dd, dms, dmm, utm, mgrs }` strings shown in the display box; `latExample` / `lonExample` produce the per-field hint text.
- **Event handlers** – thin wrappers (`validateInputLazy`, `validateCoordinatesUI`, `handleCoordStyleChange`, `handleFormatChange`, `handleDegFormatChange`, `toggleLatDirection`, `toggleLonDirection`, `getPlaceholder`) that delegate to the utility functions and update state.

The template uses `v-model`, `v-if`/`v-else-if`, and `@input`/`@blur`/`@change` bindings to render the correct input fields for the chosen format and to wire user actions back to the handlers.

### Logic layer (`js/location-utils.js`)

A collection of standalone functions, most taking the app context (`ctx`) so they can read and mutate reactive state:

- **Debounce** – `debounce(ctx, fn, key, delay)` coalesces rapid input events using per-field timers stored on `ctx.debounceTimers`.
- **Conversion math** – `ddToDms`, `ddToDmm`, `dmsToDd`, `dmmToDd` convert between decimal degrees and the minute/second representations.
- **Style conversion** – `setDirAndAbs`, `setSigned`, and `handleCoordStyleChange` switch values between signed (absolute) and unsigned + cardinal direction.
- **Validation** – `validateNumber` and `validateCoordinates` enforce numeric/range rules for lat-lon fields and validate UTM/MGRS by attempting a parse, populating `ctx.errors`. Helpers `dmsValid`, `dmmValid`, and `ddValid` guard against incomplete input.
- **Canonical resolution** – `getDecimalDegrees(ctx)` resolves whatever the user has entered (any sub-format, either style, or a UTM/MGRS string) into a single signed `{ lat, lon }` in decimal degrees. `axisSign` derives the sign from the cardinal direction or the value's own sign; `parseUtm` and `mgrsToLatLon` handle the grid formats.
- **UTM/MGRS core (inlined)** – `LLtoUTM`, `UTMtoLL`, `mgrsForward`, and `mgrsToPoint` are the trimmed WGS84 routines lifted from the `mgrs` library, kept private inside the IIFE.
- **Prefill on switch** – `populateInputs(ctx, coords)` writes a canonical `{ lat, lon }` back into the input fields of the currently selected format, converting as needed. This is what carries a value over (and converts it) when the user changes format or sub-format.
- **Display formatters** – `formatDD`, `formatDMS`, `formatDMM`, `formatUTM`, and `formatMGRS` render the canonical `{ lat, lon }` into each display string, deriving the N/S and E/W labels from the sign.

### Data flow

1. The user types into an input, firing `@input` → `validateInputLazy`, which debounces a call to `validateCoordinatesUI`.
2. `validateCoordinatesUI` runs `validateCoordinates(ctx)` to refresh `errors`, then stores the latest valid `{ lat, lon }` on `ctx.coords`.
3. The single `display` getter reactively calls `getDecimalDegrees(ctx)` once and runs the formatters, so the summary panel always reflects the current input converted into every format.
4. When the user changes the top-level format or the deg sub-format, `handleFormatChange` / `handleDegFormatChange` call `populateInputs(ctx, ctx.coords)` to prefill the newly shown fields with the converted value — so switching lat/lon → UTM/MGRS (or DMS → DD, etc.) keeps the location instead of clearing it.

Routing everything through one canonical decimal-degrees value avoids the sub-formats fighting over shared fields and keeps signs consistent across formats.

## Testing

Unit tests for the conversion and validation logic live in `test/` and run with the built-in Node test runner (no dependencies to install):

```bash
npm test          # or: node --test
```

The tests cover the primitive degree conversions, `getDecimalDegrees` across every sub-format and style, the display formatters against the Denver reference point, UTM/MGRS round-trips (DD → grid string → back), and the validation rules.

## Getting Started

No installation or build is required.

1. Clone or download the repository.
2. Open `index.html` directly in a browser, or serve the folder with any static file server, for example:

   ```bash
   python3 -m http.server 8000
   ```

   then visit `http://localhost:8000`.

## Notes

- All assets (petite-vue and Bulma) are vendored locally, so the widget works offline.
- UTM and MGRS are now fully converted to and from latitude/longitude (WGS84), not just validated.
- The UTM/MGRS math is inlined into `location-utils.js`, attributed to the open-source [`mgrs`](https://github.com/proj4js/mgrs) library (BSD-2-Clause).
- MGRS conversion is limited to the latitude band the underlying library supports (80°S–84°N); polar regions are not handled.

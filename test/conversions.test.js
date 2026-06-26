'use strict';

const test = require('node:test');
const assert = require('node:assert');
const u = require('../js/location-utils.js');

// Denver, CO reference point used throughout the widget's help text.
const DENVER = { lat: 39.7392, lon: -104.9903 };

function approx(actual, expected, tol, msg) {
    assert.ok(Math.abs(actual - expected) <= tol,
        (msg || '') + ` expected ~${expected}, got ${actual} (tol ${tol})`);
}

// ---------------------------------------------------------------------------
test('primitive degree conversions', async (t) => {
    await t.test('ddToDms splits decimal degrees', () => {
        const r = u.ddToDms(39.7392);
        assert.strictEqual(r.deg, 39);
        assert.strictEqual(r.min, 44);
        approx(r.sec, 21.12, 1e-2);
    });

    await t.test('ddToDmm splits decimal degrees', () => {
        const r = u.ddToDmm(39.7392);
        assert.strictEqual(r.deg, 39);
        approx(r.min, 44.352, 1e-3);
    });

    await t.test('dmsToDd recombines with sign', () => {
        approx(u.dmsToDd(104, 59, 25.08, -1), -104.9903, 1e-4);
    });

    await t.test('dmmToDd recombines with sign', () => {
        approx(u.dmmToDd(39, 44.352, 1), 39.7392, 1e-4);
    });

    await t.test('DD -> DMS -> DD round trips', () => {
        const dms = u.ddToDms(-77.0365);
        approx(u.dmsToDd(dms.deg, dms.min, dms.sec, -1), -77.0365, 1e-9);
    });
});

// ---------------------------------------------------------------------------
test('getDecimalDegrees resolves every deg sub-format', async (t) => {
    await t.test('DD absolute keeps the sign of the value', () => {
        const c = u.getDecimalDegrees({
            format: 'deg', degFormat: 'DD', coordStyle: 'absolute',
            latValue: '39.7392', lonValue: '-104.9903'
        });
        approx(c.lat, 39.7392, 1e-9);
        approx(c.lon, -104.9903, 1e-9);
    });

    await t.test('DD cardinal derives the sign from direction', () => {
        const c = u.getDecimalDegrees({
            format: 'deg', degFormat: 'DD', coordStyle: 'cardinal',
            latValue: '39.7392', lonValue: '104.9903',
            latDirection: 'N', lonDirection: 'W'
        });
        approx(c.lat, 39.7392, 1e-9);
        approx(c.lon, -104.9903, 1e-9);
    });

    await t.test('DMS absolute reads the sign from the degrees field', () => {
        const c = u.getDecimalDegrees({
            format: 'deg', degFormat: 'DMS', coordStyle: 'absolute',
            latDeg: '39', latMin: '44', latSec: '21.12',
            lonDeg: '-104', lonMin: '59', lonSec: '25.08'
        });
        approx(c.lat, 39.7392, 1e-4);
        approx(c.lon, -104.9903, 1e-4);
    });

    await t.test('DMM cardinal', () => {
        const c = u.getDecimalDegrees({
            format: 'deg', degFormat: 'DMM', coordStyle: 'cardinal',
            latDeg: '39', latMin: '44.352',
            lonDeg: '104', lonMin: '59.418',
            latDirection: 'N', lonDirection: 'W'
        });
        approx(c.lat, 39.7392, 1e-4);
        approx(c.lon, -104.9903, 1e-4);
    });

    await t.test('returns null for incomplete input', () => {
        assert.strictEqual(u.getDecimalDegrees({
            format: 'deg', degFormat: 'DD', coordStyle: 'absolute',
            latValue: '39.7392', lonValue: ''
        }), null);
    });
});

// ---------------------------------------------------------------------------
test('display formatters', async (t) => {
    await t.test('format the Denver reference point', () => {
        assert.strictEqual(u.formatDD(DENVER), '39.739200°, -104.990300°');
        assert.strictEqual(u.formatDMS(DENVER), '39° 44\' 21.12" N, 104° 59\' 25.08" W');
        assert.strictEqual(u.formatDMM(DENVER), '39° 44.352\' N, 104° 59.418\' W');
    });

    await t.test('null coords render as a dash', () => {
        assert.strictEqual(u.formatDD(null), '—');
        assert.strictEqual(u.formatUTM(null), '—');
        assert.strictEqual(u.formatMGRS(null), '—');
    });

    await t.test('southern/eastern hemisphere directions', () => {
        const sydney = { lat: -33.8688, lon: 151.2093 };
        assert.match(u.formatDMS(sydney), /S, .* E$/);
    });
});

// ---------------------------------------------------------------------------
test('UTM conversion', async (t) => {
    await t.test('formatUTM produces a zone 13 northern grid for Denver', () => {
        const s = u.formatUTM(DENVER);
        assert.match(s, /^13S \d+ \d+$/);
    });

    await t.test('DD -> UTM string -> parseUtm round trips', () => {
        const c = u.parseUtm(u.formatUTM(DENVER));
        assert.ok(c, 'parseUtm should accept formatUTM output');
        approx(c.lat, DENVER.lat, 1e-3, 'lat');
        approx(c.lon, DENVER.lon, 1e-3, 'lon');
    });

    await t.test('parseUtm rejects malformed input', () => {
        assert.strictEqual(u.parseUtm('not utm'), null);
        assert.strictEqual(u.parseUtm('13S 501736'), null);
        assert.strictEqual(u.parseUtm(''), null);
    });
});

// ---------------------------------------------------------------------------
test('MGRS conversion', async (t) => {
    await t.test('formatMGRS produces a spaced 1 m grid reference', () => {
        const s = u.formatMGRS(DENVER);
        assert.match(s, /^13S[A-Z]{2} \d{5} \d{5}$/);
    });

    await t.test('DD -> MGRS string -> mgrsToLatLon round trips', () => {
        const c = u.mgrsToLatLon(u.formatMGRS(DENVER));
        assert.ok(c, 'mgrsToLatLon should accept formatMGRS output');
        approx(c.lat, DENVER.lat, 1e-3, 'lat');
        approx(c.lon, DENVER.lon, 1e-3, 'lon');
    });

    await t.test('mgrsToLatLon accepts input with or without spaces', () => {
        const a = u.mgrsToLatLon('13S ED 00831 98811');
        const b = u.mgrsToLatLon('13SED0083198811');
        assert.ok(a && b);
        approx(a.lat, b.lat, 1e-9);
        approx(a.lon, b.lon, 1e-9);
    });

    await t.test('mgrsToLatLon rejects malformed input', () => {
        assert.strictEqual(u.mgrsToLatLon('garbage'), null);
        assert.strictEqual(u.mgrsToLatLon(''), null);
        assert.strictEqual(u.mgrsToLatLon('13S'), null);
    });
});

// ---------------------------------------------------------------------------
test('cross-format consistency', async (t) => {
    await t.test('a UTM input renders back to the same UTM string', () => {
        const ctx = { format: 'utm', coordinateValue: '13S 500831 4398811' };
        const coords = u.getDecimalDegrees(ctx);
        assert.ok(coords);
        // Re-deriving UTM from the parsed lat/lon should be stable to the metre.
        const round = u.parseUtm(u.formatUTM(coords));
        approx(round.lat, coords.lat, 1e-4);
        approx(round.lon, coords.lon, 1e-4);
    });
});

// ---------------------------------------------------------------------------
test('populateInputs prefills fields on format switch', async (t) => {
    await t.test('deg DD absolute carries the sign on the value', () => {
        const ctx = { format: 'deg', degFormat: 'DD', coordStyle: 'absolute' };
        u.populateInputs(ctx, DENVER);
        assert.strictEqual(ctx.latValue, '39.739200');
        assert.strictEqual(ctx.lonValue, '-104.990300');
    });

    await t.test('deg DD cardinal uses magnitude + direction', () => {
        const ctx = { format: 'deg', degFormat: 'DD', coordStyle: 'cardinal' };
        u.populateInputs(ctx, DENVER);
        assert.strictEqual(ctx.latValue, '39.739200');
        assert.strictEqual(ctx.lonValue, '104.990300');
        assert.strictEqual(ctx.latDirection, 'N');
        assert.strictEqual(ctx.lonDirection, 'W');
    });

    await t.test('deg DMS absolute keeps the sign on the degrees field', () => {
        const ctx = { format: 'deg', degFormat: 'DMS', coordStyle: 'absolute' };
        u.populateInputs(ctx, DENVER);
        assert.strictEqual(ctx.latDeg, '39');
        assert.strictEqual(ctx.latMin, '44');
        approx(parseFloat(ctx.latSec), 21.12, 1e-2);
        assert.strictEqual(ctx.lonDeg, '-104');
        assert.strictEqual(ctx.lonMin, '59');
        approx(parseFloat(ctx.lonSec), 25.08, 1e-2);
    });

    await t.test('lat/lon -> DMS -> back to decimal degrees round trips', () => {
        const ctx = { format: 'deg', degFormat: 'DMS', coordStyle: 'absolute' };
        u.populateInputs(ctx, DENVER);
        const back = u.getDecimalDegrees(ctx);
        approx(back.lat, DENVER.lat, 1e-4);
        approx(back.lon, DENVER.lon, 1e-4);
    });

    await t.test('lat/lon -> UTM field -> back round trips', () => {
        const ctx = { format: 'utm' };
        u.populateInputs(ctx, DENVER);
        assert.match(ctx.coordinateValue, /^13S \d+ \d+$/);
        const back = u.getDecimalDegrees(ctx);
        approx(back.lat, DENVER.lat, 1e-3);
        approx(back.lon, DENVER.lon, 1e-3);
    });

    await t.test('lat/lon -> MGRS field -> back round trips', () => {
        const ctx = { format: 'mgrs' };
        u.populateInputs(ctx, DENVER);
        assert.match(ctx.coordinateValue, /^13S[A-Z]{2} \d{5} \d{5}$/);
        const back = u.getDecimalDegrees(ctx);
        approx(back.lat, DENVER.lat, 1e-3);
        approx(back.lon, DENVER.lon, 1e-3);
    });

    await t.test('does nothing without coords', () => {
        const ctx = { format: 'deg', degFormat: 'DD', coordStyle: 'absolute' };
        u.populateInputs(ctx, null);
        assert.strictEqual(ctx.latValue, undefined);
    });
});

// ---------------------------------------------------------------------------
test('validateNumber', async (t) => {
    await t.test('accepts blank and partial entries', () => {
        assert.strictEqual(u.validateNumber('', 'Latitude', -90, 90, true), '');
        assert.strictEqual(u.validateNumber('-', 'Latitude', -90, 90, true), '');
    });

    await t.test('enforces range', () => {
        assert.match(u.validateNumber('91', 'Latitude', -90, 90, true), /between -90 and 90/);
        assert.strictEqual(u.validateNumber('45', 'Latitude', -90, 90, true), '');
    });

    await t.test('rejects negatives when not allowed', () => {
        assert.match(u.validateNumber('-5', 'Latitude', 0, 90, false), /positive number/);
    });
});

// ---------------------------------------------------------------------------
test('validateCoordinates', async (t) => {
    await t.test('flags out-of-range DD latitude', () => {
        const ctx = { format: 'deg', degFormat: 'DD', coordStyle: 'absolute', latValue: '120', lonValue: '0' };
        u.validateCoordinates(ctx);
        assert.match(ctx.errors.lat, /between -90 and 90/);
        assert.strictEqual(ctx.errors.lon, '');
    });

    await t.test('cardinal style forbids signed values', () => {
        const ctx = { format: 'deg', degFormat: 'DD', coordStyle: 'cardinal', latValue: '-39', lonValue: '100' };
        u.validateCoordinates(ctx);
        assert.match(ctx.errors.lat, /positive number/);
    });

    await t.test('accepts a valid UTM string and rejects a bad one', () => {
        const good = { format: 'utm', coordinateValue: '13S 500831 4398811' };
        u.validateCoordinates(good);
        assert.strictEqual(good.errors.utm, '');

        const bad = { format: 'utm', coordinateValue: '13S abc def' };
        u.validateCoordinates(bad);
        assert.match(bad.errors.utm, /UTM format/);
    });
});

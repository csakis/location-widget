/**
 * location-utils.js
 *
 * Plain (non-module) script for coordinate validation and conversion between
 * Decimal Degrees (DD), Degrees Decimal Minutes (DMM), Degrees Minutes Seconds
 * (DMS), UTM and MGRS.
 *
 * The UTM/MGRS math is inlined (and trimmed to the parts we use) from the
 * open-source "mgrs" library (https://github.com/proj4js/mgrs, BSD-2-Clause)
 * so this file has no dependencies and can be dropped into a JSP page with a
 * single <script> tag.
 *
 * Public helpers are attached to the global object (window) for use from inline
 * markup, and also exported via module.exports so they can be unit tested.
 */
(function (root) {
    'use strict';

    // =======================================================================
    // UTM / MGRS core (inlined from the "mgrs" library, kept private here)
    // =======================================================================

    var NUM_100K_SETS = 6;
    var SET_ORIGIN_COLUMN_LETTERS = "AJSAJS";
    var SET_ORIGIN_ROW_LETTERS = "AFAFAF";
    var A = 65; // A
    var I = 73; // I
    var O = 79; // O
    var V = 86; // V
    var Z = 90; // Z
    var ECC_SQUARED = 0.00669438;
    var SCALE_FACTOR = 0.9996;
    var SEMI_MAJOR_AXIS = 6378137;
    var EASTING_OFFSET = 500000;
    var NORTHING_OFFFSET = 10000000;
    var UTM_ZONE_WIDTH = 6;
    var HALF_UTM_ZONE_WIDTH = UTM_ZONE_WIDTH / 2;

    function degToRad(deg) {
        return (deg * (Math.PI / 180));
    }

    function radToDeg(rad) {
        return (180 * (rad / Math.PI));
    }

    function encode(utm, accuracy) {
        var seasting = "00000" + utm.easting;
        var snorthing = "00000" + utm.northing;
        return utm.zoneNumber + utm.zoneLetter +
            get100kID(utm.easting, utm.northing, utm.zoneNumber) +
            seasting.substr(seasting.length - 5, accuracy) +
            snorthing.substr(snorthing.length - 5, accuracy);
    }

    function get100kID(easting, northing, zoneNumber) {
        var setParm = get100kSetForZone(zoneNumber);
        var setColumn = Math.floor(easting / 100000);
        var setRow = Math.floor(northing / 100000) % 20;
        return getLetter100kID(setColumn, setRow, setParm);
    }

    function get100kSetForZone(i) {
        var setParm = i % NUM_100K_SETS;
        if (setParm === 0) {
            setParm = NUM_100K_SETS;
        }
        return setParm;
    }

    function getLetter100kID(column, row, parm) {
        var index = parm - 1;
        var colOrigin = SET_ORIGIN_COLUMN_LETTERS.charCodeAt(index);
        var rowOrigin = SET_ORIGIN_ROW_LETTERS.charCodeAt(index);

        var colInt = colOrigin + column - 1;
        var rowInt = rowOrigin + row;
        var rollover = false;

        if (colInt > Z) {
            colInt = colInt - Z + A - 1;
            rollover = true;
        }

        if (colInt === I || (colOrigin < I && colInt > I) || ((colInt > I || colOrigin < I) && rollover)) {
            colInt++;
        }

        if (colInt === O || (colOrigin < O && colInt > O) || ((colInt > O || colOrigin < O) && rollover)) {
            colInt++;
            if (colInt === I) {
                colInt++;
            }
        }

        if (colInt > Z) {
            colInt = colInt - Z + A - 1;
        }

        if (rowInt > V) {
            rowInt = rowInt - V + A - 1;
            rollover = true;
        } else {
            rollover = false;
        }

        if (((rowInt === I) || ((rowOrigin < I) && (rowInt > I))) || (((rowInt > I) || (rowOrigin < I)) && rollover)) {
            rowInt++;
        }

        if (((rowInt === O) || ((rowOrigin < O) && (rowInt > O))) || (((rowInt > O) || (rowOrigin < O)) && rollover)) {
            rowInt++;
            if (rowInt === I) {
                rowInt++;
            }
        }

        if (rowInt > V) {
            rowInt = rowInt - V + A - 1;
        }

        return String.fromCharCode(colInt) + String.fromCharCode(rowInt);
    }

    function decode(mgrsString) {
        if (mgrsString && mgrsString.length === 0) {
            throw new TypeError("MGRSPoint coverting from nothing");
        }

        mgrsString = mgrsString.replace(/ /g, "");
        var length = mgrsString.length;

        var hunK = null;
        var sb = "";
        var testChar;
        var i = 0;

        while (!(/[A-Z]/).test(testChar = mgrsString.charAt(i))) {
            if (i >= 2) {
                throw new Error("MGRSPoint bad conversion from: " + mgrsString);
            }
            sb += testChar;
            i++;
        }

        var zoneNumber = Number.parseInt(sb, 10);

        if (i === 0 || i + 3 > length) {
            throw new Error("MGRSPoint bad conversion from " + mgrsString);
        }

        var zoneLetter = mgrsString.charAt(i++);

        if (zoneLetter <= "A" || zoneLetter === "B" || zoneLetter === "Y" || zoneLetter >= "Z" || zoneLetter === "I" || zoneLetter === "O") {
            throw new Error("MGRSPoint zone letter " + zoneLetter + " not handled: " + mgrsString);
        }

        hunK = mgrsString.substring(i, i += 2);

        var set = get100kSetForZone(zoneNumber);
        var east100k = getEastingFromChar(hunK.charAt(0), set);
        var north100k = getNorthingFromChar(hunK.charAt(1), set);

        while (north100k < getMinNorthing(zoneLetter)) {
            north100k += 2000000;
        }

        var remainder = length - i;
        if (remainder % 2 !== 0) {
            throw new Error("MGRSPoint must have an even number of digits after the zone letter and two 100km letters: " + mgrsString);
        }

        var sep = remainder / 2;
        var sepEasting = 0;
        var sepNorthing = 0;
        var accuracyBonus, sepEastingString, sepNorthingString;
        if (sep > 0) {
            accuracyBonus = 100000 / Math.pow(10, sep);
            sepEastingString = mgrsString.substring(i, i + sep);
            sepEasting = Number.parseFloat(sepEastingString) * accuracyBonus;
            sepNorthingString = mgrsString.substring(i + sep);
            sepNorthing = Number.parseFloat(sepNorthingString) * accuracyBonus;
        }

        return {
            easting: sepEasting + east100k,
            northing: sepNorthing + north100k,
            zoneLetter: zoneLetter,
            zoneNumber: zoneNumber,
            accuracy: accuracyBonus
        };
    }

    function getEastingFromChar(e, set) {
        var curCol = SET_ORIGIN_COLUMN_LETTERS.charCodeAt(set - 1);
        var eastingValue = 100000;
        var rewindMarker = false;

        while (curCol !== e.charCodeAt(0)) {
            curCol++;
            if (curCol === I) curCol++;
            if (curCol === O) curCol++;
            if (curCol > Z) {
                if (rewindMarker) {
                    throw new Error("Bad character: " + e);
                }
                curCol = A;
                rewindMarker = true;
            }
            eastingValue += 100000;
        }

        return eastingValue;
    }

    function getNorthingFromChar(n, set) {
        if (n > "V") {
            throw new TypeError("MGRSPoint given invalid Northing " + n);
        }

        var curRow = SET_ORIGIN_ROW_LETTERS.charCodeAt(set - 1);
        var northingValue = 0;
        var rewindMarker = false;

        while (curRow !== n.charCodeAt(0)) {
            curRow++;
            if (curRow === I) curRow++;
            if (curRow === O) curRow++;
            if (curRow > V) {
                if (rewindMarker) {
                    throw new Error("Bad character: " + n);
                }
                curRow = A;
                rewindMarker = true;
            }
            northingValue += 100000;
        }

        return northingValue;
    }

    function getMinNorthing(zoneLetter) {
        var northing;
        switch (zoneLetter) {
            case "C": northing = 1100000; break;
            case "D": northing = 2000000; break;
            case "E": northing = 2800000; break;
            case "F": northing = 3700000; break;
            case "G": northing = 4600000; break;
            case "H": northing = 5500000; break;
            case "J": northing = 6400000; break;
            case "K": northing = 7300000; break;
            case "L": northing = 8200000; break;
            case "M": northing = 9100000; break;
            case "N": northing = 0; break;
            case "P": northing = 800000; break;
            case "Q": northing = 1700000; break;
            case "R": northing = 2600000; break;
            case "S": northing = 3500000; break;
            case "T": northing = 4400000; break;
            case "U": northing = 5300000; break;
            case "V": northing = 6200000; break;
            case "W": northing = 7000000; break;
            case "X": northing = 7900000; break;
            default: northing = -1;
        }
        if (northing >= 0) {
            return northing;
        }
        throw new TypeError("Invalid zone letter: " + zoneLetter);
    }

    function getLetterDesignator(latitude) {
        if (latitude <= 84 && latitude >= 72) {
            return "X";
        } else if (latitude < 72 && latitude >= -80) {
            var bandLetters = "CDEFGHJKLMNPQRSTUVWX";
            var bandHeight = 8;
            var minLatitude = -80;
            var index = Math.floor((latitude - minLatitude) / bandHeight);
            return bandLetters[index];
        }
        return "Z"; // outside MGRS limits
    }

    // ll = { lat, lon } -> { northing, easting, zoneNumber, zoneLetter }
    function LLtoUTM(ll) {
        var Lat = ll.lat;
        var Long = ll.lon;
        var a = SEMI_MAJOR_AXIS;
        var LatRad = degToRad(Lat);
        var LongRad = degToRad(Long);
        var ZoneNumber = Math.floor((Long + 180) / 6) + 1;

        if (Long === 180) {
            ZoneNumber = 60;
        }
        if (Lat >= 56 && Lat < 64 && Long >= 3 && Long < 12) {
            ZoneNumber = 32;
        }
        if (Lat >= 72 && Lat < 84) {
            if (Long >= 0 && Long < 9) ZoneNumber = 31;
            else if (Long >= 9 && Long < 21) ZoneNumber = 33;
            else if (Long >= 21 && Long < 33) ZoneNumber = 35;
            else if (Long >= 33 && Long < 42) ZoneNumber = 37;
        }

        var LongOrigin = (ZoneNumber - 1) * UTM_ZONE_WIDTH - 180 + HALF_UTM_ZONE_WIDTH;
        var LongOriginRad = degToRad(LongOrigin);
        var eccPrimeSquared = (ECC_SQUARED) / (1 - ECC_SQUARED);

        var N = a / Math.sqrt(1 - ECC_SQUARED * Math.sin(LatRad) * Math.sin(LatRad));
        var T = Math.tan(LatRad) * Math.tan(LatRad);
        var C = eccPrimeSquared * Math.cos(LatRad) * Math.cos(LatRad);
        var A2 = Math.cos(LatRad) * (LongRad - LongOriginRad);

        var M = a * ((1 - ECC_SQUARED / 4 - 3 * ECC_SQUARED * ECC_SQUARED / 64 - 5 * ECC_SQUARED * ECC_SQUARED * ECC_SQUARED / 256) * LatRad - (3 * ECC_SQUARED / 8 + 3 * ECC_SQUARED * ECC_SQUARED / 32 + 45 * ECC_SQUARED * ECC_SQUARED * ECC_SQUARED / 1024) * Math.sin(2 * LatRad) + (15 * ECC_SQUARED * ECC_SQUARED / 256 + 45 * ECC_SQUARED * ECC_SQUARED * ECC_SQUARED / 1024) * Math.sin(4 * LatRad) - (35 * ECC_SQUARED * ECC_SQUARED * ECC_SQUARED / 3072) * Math.sin(6 * LatRad));

        var UTMEasting = (SCALE_FACTOR * N * (A2 + (1 - T + C) * A2 * A2 * A2 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * eccPrimeSquared) * A2 * A2 * A2 * A2 * A2 / 120) + EASTING_OFFSET);
        var UTMNorthing = (SCALE_FACTOR * (M + N * Math.tan(LatRad) * (A2 * A2 / 2 + (5 - T + 9 * C + 4 * C * C) * A2 * A2 * A2 * A2 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * eccPrimeSquared) * A2 * A2 * A2 * A2 * A2 * A2 / 720)));
        if (Lat < 0) {
            UTMNorthing += NORTHING_OFFFSET;
        }

        return {
            northing: Math.trunc(UTMNorthing),
            easting: Math.trunc(UTMEasting),
            zoneNumber: ZoneNumber,
            zoneLetter: getLetterDesignator(Lat)
        };
    }

    // utm = { northing, easting, zoneNumber, zoneLetter } -> { lat, lon }
    function UTMtoLL(utm) {
        var UTMNorthing = utm.northing;
        var UTMEasting = utm.easting;
        var zoneLetter = utm.zoneLetter;
        var zoneNumber = utm.zoneNumber;
        if (zoneNumber < 0 || zoneNumber > 60) {
            return null;
        }

        var a = SEMI_MAJOR_AXIS;
        var e1 = (1 - Math.sqrt(1 - ECC_SQUARED)) / (1 + Math.sqrt(1 - ECC_SQUARED));
        var x = UTMEasting - EASTING_OFFSET;
        var y = UTMNorthing;

        if (zoneLetter < "N") {
            y -= NORTHING_OFFFSET;
        }

        var LongOrigin = (zoneNumber - 1) * UTM_ZONE_WIDTH - 180 + HALF_UTM_ZONE_WIDTH;
        var eccPrimeSquared = (ECC_SQUARED) / (1 - ECC_SQUARED);

        var M = y / SCALE_FACTOR;
        var mu = M / (a * (1 - ECC_SQUARED / 4 - 3 * ECC_SQUARED * ECC_SQUARED / 64 - 5 * ECC_SQUARED * ECC_SQUARED * ECC_SQUARED / 256));

        var phi1Rad = mu + (3 * e1 / 2 - 27 * e1 * e1 * e1 / 32) * Math.sin(2 * mu) + (21 * e1 * e1 / 16 - 55 * e1 * e1 * e1 * e1 / 32) * Math.sin(4 * mu) + (151 * e1 * e1 * e1 / 96) * Math.sin(6 * mu);

        var N1 = a / Math.sqrt(1 - ECC_SQUARED * Math.sin(phi1Rad) * Math.sin(phi1Rad));
        var T1 = Math.tan(phi1Rad) * Math.tan(phi1Rad);
        var C1 = eccPrimeSquared * Math.cos(phi1Rad) * Math.cos(phi1Rad);
        var R1 = a * (1 - ECC_SQUARED) / Math.pow(1 - ECC_SQUARED * Math.sin(phi1Rad) * Math.sin(phi1Rad), 1.5);
        var D = x / (N1 * SCALE_FACTOR);

        var lat = phi1Rad - (N1 * Math.tan(phi1Rad) / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * eccPrimeSquared) * D * D * D * D / 24 + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * eccPrimeSquared - 3 * C1 * C1) * D * D * D * D * D * D / 720);
        lat = radToDeg(lat);

        var lon = (D - (1 + 2 * T1 + C1) * D * D * D / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * eccPrimeSquared + 24 * T1 * T1) * D * D * D * D * D / 120) / Math.cos(phi1Rad);
        lon = LongOrigin + radToDeg(lon);

        return { lat: lat, lon: lon };
    }

    // ll = [lon, lat] -> compact MGRS string
    function forward(ll, accuracy) {
        accuracy = typeof accuracy === "number" ? accuracy : 5;
        var lon = ll[0];
        var lat = ll[1];
        if (lon < -180 || lon > 180) throw new TypeError("invalid longitude " + lon);
        if (lat < -90 || lat > 90) throw new TypeError("invalid latitude " + lat);
        if (lat < -80 || lat > 84) throw new TypeError("latitude " + lat + " is outside MGRS polar limits");
        return encode(LLtoUTM({ lat: lat, lon: lon }), accuracy);
    }

    // mgrs string -> [lat, lon]
    function toPoint(mgrs) {
        if (mgrs === "") {
            throw new TypeError("toPoint received a blank string");
        }
        var decoded = decode(mgrs.toUpperCase());
        decoded.accuracy = false;
        var ll = UTMtoLL(decoded);
        if (ll && ll.lat != null && ll.lon != null) {
            return [ll.lat, ll.lon];
        }
        return null;
    }

    // =======================================================================
    // Small utilities
    // =======================================================================

    function debounce(ctx, fn, key, delay) {
        delay = delay || 500;
        if (ctx.debounceTimers[key]) {
            clearTimeout(ctx.debounceTimers[key]);
        }
        ctx.debounceTimers[key] = setTimeout(function () {
            fn.call(ctx);
            ctx.debounceTimers[key] = null;
        }, delay);
    }

    // =======================================================================
    // Absolute (signed) <-> cardinal (N/S, E/W) style helpers
    // =======================================================================

    function setDirAndAbs(deg, negDir, posDir) {
        var num = parseFloat(deg);
        return isNaN(num)
            ? { dir: posDir, val: deg }
            : { dir: num < 0 ? negDir : posDir, val: Math.abs(num).toString() };
    }

    function setSigned(deg, dir, negDir) {
        var num = Math.abs(parseFloat(deg) || 0);
        if (dir === negDir) num = -num;
        return num.toString();
    }

    function handleCoordStyleChange(ctx, newStyle) {
        if (ctx.format !== 'deg' || !ctx.degFormat) return;

        // The primary numeric field per sub-format: DD uses latValue/lonValue,
        // DMM/DMS carry the sign on the degrees field.
        var isDD = ctx.degFormat === 'DD';
        var latKey = isDD ? 'latValue' : 'latDeg';
        var lonKey = isDD ? 'lonValue' : 'lonDeg';

        if (newStyle === 'cardinal') {
            if (ctx[latKey] !== '') {
                var lat = setDirAndAbs(ctx[latKey], 'S', 'N');
                ctx.latDirection = lat.dir;
                ctx[latKey] = lat.val;
            }
            if (ctx[lonKey] !== '') {
                var lon = setDirAndAbs(ctx[lonKey], 'W', 'E');
                ctx.lonDirection = lon.dir;
                ctx[lonKey] = lon.val;
            }
        } else if (newStyle === 'absolute') {
            if (ctx[latKey] !== '') ctx[latKey] = setSigned(ctx[latKey], ctx.latDirection, 'S');
            if (ctx[lonKey] !== '') ctx[lonKey] = setSigned(ctx[lonKey], ctx.lonDirection, 'W');
        }

        if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(function () { ctx.validateCoordinatesUI(); });
        }
    }

    // =======================================================================
    // Primitive degree conversions (magnitudes only; sign handled separately)
    // =======================================================================

    function ddToDms(dd) {
        var abs = Math.abs(parseFloat(dd));
        var deg = Math.floor(abs);
        var minFloat = (abs - deg) * 60;
        var min = Math.floor(minFloat);
        var sec = (minFloat - min) * 60;
        return { deg: deg, min: min, sec: sec };
    }

    function ddToDmm(dd) {
        var abs = Math.abs(parseFloat(dd));
        var deg = Math.floor(abs);
        var min = (abs - deg) * 60;
        return { deg: deg, min: min };
    }

    function dmsToDd(deg, min, sec, sign) {
        sign = sign || 1;
        return sign * (Math.abs(parseFloat(deg)) + (parseFloat(min) || 0) / 60 + (parseFloat(sec) || 0) / 3600);
    }

    function dmmToDd(deg, min, sign) {
        sign = sign || 1;
        return sign * (Math.abs(parseFloat(deg)) + (parseFloat(min) || 0) / 60);
    }

    // =======================================================================
    // Validation
    // =======================================================================

    function validateNumber(val, type, min, max, allowNegative) {
        if (val === "" || val === "-" || val === "." || val === "-." || val === "+." || val === "+") return "";
        var pattern = allowNegative ? /^-?\d*\.?\d*$/ : /^\d*\.?\d*$/;
        if (!pattern.test(val) || (!allowNegative && val.indexOf('-') !== -1)) {
            return type + " must be a " + (allowNegative ? "number" : "positive number");
        }
        var num = parseFloat(val);
        if (isNaN(num)) return type + " must be a " + (allowNegative ? "number" : "positive number");
        if (num < min || num > max) return type + " must be between " + min + " and " + max;
        return "";
    }

    function validateCoordinates(ctx) {
        ctx.errors = { lat: "", lon: "", utm: "", mgrs: "" };
        if (!ctx.format) return;

        if (ctx.format === "deg") {
            if (!ctx.degFormat) return;
            var isCardinal = ctx.coordStyle === 'cardinal';
            var latMin = isCardinal ? 0 : -90;
            var lonMin = isCardinal ? 0 : -180;
            var allowNeg = !isCardinal;

            if (ctx.degFormat === "DD") {
                ctx.errors.lat = validateNumber(ctx.latValue, "Latitude", latMin, 90, allowNeg);
                ctx.errors.lon = validateNumber(ctx.lonValue, "Longitude", lonMin, 180, allowNeg);
                return;
            }

            // DMM / DMS share degrees + minutes; DMS adds seconds.
            ctx.errors.lat = validateNumber(ctx.latDeg, "Latitude degrees", latMin, 90, allowNeg);
            ctx.errors.lon = validateNumber(ctx.lonDeg, "Longitude degrees", lonMin, 180, allowNeg);
            if (!ctx.errors.lat) ctx.errors.lat = validateNumber(ctx.latMin, "Latitude minutes", 0, 60, false);
            if (!ctx.errors.lon) ctx.errors.lon = validateNumber(ctx.lonMin, "Longitude minutes", 0, 60, false);
            if (ctx.degFormat === "DMS") {
                if (!ctx.errors.lat) ctx.errors.lat = validateNumber(ctx.latSec, "Latitude seconds", 0, 60, false);
                if (!ctx.errors.lon) ctx.errors.lon = validateNumber(ctx.lonSec, "Longitude seconds", 0, 60, false);
            }
            return;
        }

        if (ctx.format === "utm" && ctx.coordinateValue !== "") {
            if (!parseUtm(ctx.coordinateValue)) {
                ctx.errors.utm = "UTM format must be ZoneNumber + ZoneLetter + Easting + Northing (e.g. 13S 501736 4393126)";
            }
        }

        if (ctx.format === "mgrs" && ctx.coordinateValue !== "") {
            if (!mgrsToLatLon(ctx.coordinateValue)) {
                ctx.errors.mgrs = "MGRS format must be Zone + Square + Easting + Northing (e.g. 13STD 01736 93126)";
            }
        }
    }

    function dmsValid(deg, min, sec) {
        return deg !== "" && min !== "" && sec !== "" &&
            !isNaN(parseFloat(deg)) && !isNaN(parseFloat(min)) && !isNaN(parseFloat(sec));
    }

    function dmmValid(deg, min) {
        return deg !== "" && min !== "" && !isNaN(parseFloat(deg)) && !isNaN(parseFloat(min));
    }

    function ddValid(val) {
        return val !== "" && !isNaN(parseFloat(val));
    }

    // =======================================================================
    // Canonical resolution: any input format -> signed decimal degrees.
    // This single hub feeds every display formatter, so all formats stay in
    // sync. Returns null when the current input is incomplete or invalid.
    // =======================================================================

    function axisSign(ctx, axis) {
        if (ctx.coordStyle === 'cardinal') {
            var dir = axis === 'lat' ? ctx.latDirection : ctx.lonDirection;
            return (dir === 'S' || dir === 'W') ? -1 : 1;
        }
        var raw = ctx.degFormat === 'DD'
            ? (axis === 'lat' ? ctx.latValue : ctx.lonValue)
            : (axis === 'lat' ? ctx.latDeg : ctx.lonDeg);
        return parseFloat(raw) < 0 ? -1 : 1;
    }

    function getDecimalDegrees(ctx) {
        if (ctx.format === 'utm') return parseUtm(ctx.coordinateValue);
        if (ctx.format === 'mgrs') return mgrsToLatLon(ctx.coordinateValue);
        if (ctx.format !== 'deg' || !ctx.degFormat) return null;

        var latMag, lonMag;
        if (ctx.degFormat === 'DD') {
            if (!ddValid(ctx.latValue) || !ddValid(ctx.lonValue)) return null;
            latMag = Math.abs(parseFloat(ctx.latValue));
            lonMag = Math.abs(parseFloat(ctx.lonValue));
        } else if (ctx.degFormat === 'DMS') {
            if (!dmsValid(ctx.latDeg, ctx.latMin, ctx.latSec) ||
                !dmsValid(ctx.lonDeg, ctx.lonMin, ctx.lonSec)) return null;
            latMag = Math.abs(dmsToDd(ctx.latDeg, ctx.latMin, ctx.latSec));
            lonMag = Math.abs(dmsToDd(ctx.lonDeg, ctx.lonMin, ctx.lonSec));
        } else if (ctx.degFormat === 'DMM') {
            if (!dmmValid(ctx.latDeg, ctx.latMin) ||
                !dmmValid(ctx.lonDeg, ctx.lonMin)) return null;
            latMag = Math.abs(dmmToDd(ctx.latDeg, ctx.latMin));
            lonMag = Math.abs(dmmToDd(ctx.lonDeg, ctx.lonMin));
        } else {
            return null;
        }

        return { lat: latMag * axisSign(ctx, 'lat'), lon: lonMag * axisSign(ctx, 'lon') };
    }

    // Parses "13S 501736 4393126" into { lat, lon }; null when malformed.
    function parseUtm(str) {
        var m = /^\s*(\d{1,2})\s*([C-X])\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s*$/i.exec(str || '');
        if (!m) return null;
        var zoneNumber = parseInt(m[1], 10);
        if (zoneNumber < 1 || zoneNumber > 60) return null;
        var ll = UTMtoLL({
            zoneNumber: zoneNumber,
            zoneLetter: m[2].toUpperCase(),
            easting: parseFloat(m[3]),
            northing: parseFloat(m[4])
        });
        if (!ll || isNaN(ll.lat) || isNaN(ll.lon)) return null;
        return { lat: ll.lat, lon: ll.lon };
    }

    // Parses an MGRS string (spaces optional) into { lat, lon }; null when malformed.
    function mgrsToLatLon(str) {
        if (!str) return null;
        try {
            var point = toPoint(String(str).replace(/\s+/g, '').toUpperCase());
            if (!point) return null;
            if (isNaN(point[0]) || isNaN(point[1])) return null;
            return { lat: point[0], lon: point[1] };
        } catch (e) {
            return null;
        }
    }

    // =======================================================================
    // Display formatters (every format derived from the canonical {lat, lon})
    // =======================================================================

    function formatDD(coords) {
        if (!coords) return '—';
        return coords.lat.toFixed(6) + "°, " + coords.lon.toFixed(6) + "°";
    }

    function formatDMS(coords) {
        if (!coords) return '—';
        var lat = ddToDms(coords.lat);
        var lon = ddToDms(coords.lon);
        return lat.deg + "° " + lat.min + "' " + lat.sec.toFixed(2) + '" ' + (coords.lat < 0 ? 'S' : 'N') + ", " +
            lon.deg + "° " + lon.min + "' " + lon.sec.toFixed(2) + '" ' + (coords.lon < 0 ? 'W' : 'E');
    }

    function formatDMM(coords) {
        if (!coords) return '—';
        var lat = ddToDmm(coords.lat);
        var lon = ddToDmm(coords.lon);
        return lat.deg + "° " + lat.min.toFixed(3) + "' " + (coords.lat < 0 ? 'S' : 'N') + ", " +
            lon.deg + "° " + lon.min.toFixed(3) + "' " + (coords.lon < 0 ? 'W' : 'E');
    }

    function formatUTM(coords) {
        if (!coords) return '—';
        var u = LLtoUTM({ lat: coords.lat, lon: coords.lon });
        return u.zoneNumber + u.zoneLetter + " " + u.easting + " " + u.northing;
    }

    function formatMGRS(coords) {
        if (!coords) return '—';
        var str;
        try {
            str = forward([coords.lon, coords.lat], 5);
        } catch (e) {
            return '—';
        }
        // forward() returns a compact string: zone + band + 2-letter square + 10 digits.
        var m = /^(\d{1,2}[C-X][A-Z]{2})(\d+)$/.exec(str);
        if (!m) return str;
        var digits = m[2];
        var half = digits.length / 2;
        return m[1] + " " + digits.slice(0, half) + " " + digits.slice(half);
    }

    // =======================================================================
    // Prefill: write a canonical {lat, lon} into the input fields of whatever
    // format/sub-format is currently selected. Used when the user switches
    // format so the new fields are pre-populated with the converted value.
    // =======================================================================

    // In absolute style the degrees field carries the sign; in cardinal style
    // it stays positive and the direction (N/S, E/W) carries the sign.
    function applyDegSign(degMagnitude, isNegative, isCardinal) {
        if (isCardinal) return String(degMagnitude);
        return (isNegative ? '-' : '') + degMagnitude;
    }

    function populateInputs(ctx, coords) {
        if (!coords) return;

        if (ctx.format === 'utm') {
            var utm = formatUTM(coords);
            if (utm !== '—') ctx.coordinateValue = utm;
            return;
        }
        if (ctx.format === 'mgrs') {
            var mgrs = formatMGRS(coords);
            if (mgrs !== '—') ctx.coordinateValue = mgrs;
            return;
        }
        if (ctx.format !== 'deg' || !ctx.degFormat) return;

        var cardinal = ctx.coordStyle === 'cardinal';
        var latNeg = coords.lat < 0;
        var lonNeg = coords.lon < 0;
        if (cardinal) {
            ctx.latDirection = latNeg ? 'S' : 'N';
            ctx.lonDirection = lonNeg ? 'W' : 'E';
        }

        if (ctx.degFormat === 'DD') {
            ctx.latValue = (cardinal ? Math.abs(coords.lat) : coords.lat).toFixed(6);
            ctx.lonValue = (cardinal ? Math.abs(coords.lon) : coords.lon).toFixed(6);
        } else if (ctx.degFormat === 'DMM') {
            var latDmm = ddToDmm(coords.lat);
            var lonDmm = ddToDmm(coords.lon);
            ctx.latDeg = applyDegSign(latDmm.deg, latNeg, cardinal);
            ctx.latMin = latDmm.min.toFixed(3);
            ctx.lonDeg = applyDegSign(lonDmm.deg, lonNeg, cardinal);
            ctx.lonMin = lonDmm.min.toFixed(3);
        } else if (ctx.degFormat === 'DMS') {
            var latDms = ddToDms(coords.lat);
            var lonDms = ddToDms(coords.lon);
            ctx.latDeg = applyDegSign(latDms.deg, latNeg, cardinal);
            ctx.latMin = String(latDms.min);
            ctx.latSec = latDms.sec.toFixed(2);
            ctx.lonDeg = applyDegSign(lonDms.deg, lonNeg, cardinal);
            ctx.lonMin = String(lonDms.min);
            ctx.lonSec = lonDms.sec.toFixed(2);
        }
    }

    // =======================================================================
    // Public API
    // =======================================================================

    var api = {
        debounce: debounce,
        handleCoordStyleChange: handleCoordStyleChange,
        validateNumber: validateNumber,
        validateCoordinates: validateCoordinates,
        getDecimalDegrees: getDecimalDegrees,
        populateInputs: populateInputs,
        parseUtm: parseUtm,
        mgrsToLatLon: mgrsToLatLon,
        ddToDms: ddToDms,
        ddToDmm: ddToDmm,
        dmsToDd: dmsToDd,
        dmmToDd: dmmToDd,
        formatDD: formatDD,
        formatDMS: formatDMS,
        formatDMM: formatDMM,
        formatUTM: formatUTM,
        formatMGRS: formatMGRS,
        // low-level UTM/MGRS helpers (handy for tests / advanced use)
        LLtoUTM: LLtoUTM,
        UTMtoLL: UTMtoLL,
        mgrsForward: forward,
        mgrsToPoint: toPoint
    };

    // Expose individual functions as globals for inline markup handlers...
    for (var key in api) {
        if (api.hasOwnProperty(key)) {
            root[key] = api[key];
        }
    }
    // ...and as a CommonJS module for unit testing under Node.
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }

})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));

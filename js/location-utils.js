function debounce(ctx, fn, key, delay = 500) {
    if (ctx.debounceTimers[key]) {
        clearTimeout(ctx.debounceTimers[key]);
    }
    ctx.debounceTimers[key] = setTimeout(() => {
        fn.call(ctx);
        ctx.debounceTimers[key] = null;
    }, delay);
}

function setDirAndAbs(deg, negDir, posDir) {
    const num = parseFloat(deg);
    return isNaN(num)
        ? { dir: posDir, val: deg }
        : { dir: num < 0 ? negDir : posDir, val: Math.abs(num).toString() };
}

function setSigned(deg, dir, negDir) {
    let num = Math.abs(parseFloat(deg) || 0);
    if (dir === negDir) num = -num;
    return num.toString();
}

// Converts decimal degrees to degrees, minutes, seconds
function ddToDms(dd) {
    const abs = Math.abs(parseFloat(dd));
    const deg = Math.floor(abs);
    const minFloat = (abs - deg) * 60;
    const min = Math.floor(minFloat);
    const sec = (minFloat - min) * 60;
    return { deg, min, sec };
}

// Converts decimal degrees to degrees and decimal minutes
function ddToDmm(dd) {
    const abs = Math.abs(parseFloat(dd));
    const deg = Math.floor(abs);
    const min = (abs - deg) * 60;
    return { deg, min };
}

// Converts DMS (deg, min, sec) to decimal degrees
function dmsToDd(deg, min, sec, sign = 1) {
    return sign * (Math.abs(parseFloat(deg)) + (parseFloat(min) || 0) / 60 + (parseFloat(sec) || 0) / 3600);
}

// Converts DMM (deg, min) to decimal degrees
function dmmToDd(deg, min, sign = 1) {
    return sign * (Math.abs(parseFloat(deg)) + (parseFloat(min) || 0) / 60);
}

// Converts DMS to DMM
function dmsToDmm(deg, min, sec, sign = 1) {
    const dd = dmsToDd(deg, min, sec, sign);
    return ddToDmm(dd);
}

// Converts DMM to DMS
function dmmToDms(deg, min, sign = 1) {
    const dd = dmmToDd(deg, min, sign);
    return ddToDms(dd);
}

function handleCoordStyleChange(ctx, newStyle) {
    // Only convert if switching between absolute/cardinal in deg format
    if (ctx.format !== 'deg' || !ctx.degFormat) return;

    if (newStyle === 'cardinal') {
        if (ctx.degFormat === 'DD') {
            if (ctx.latValue !== "") {
                const { dir, val } = setDirAndAbs(ctx.latValue, 'S', 'N');
                ctx.latDirection = dir;
                ctx.latValue = val;
            }
            if (ctx.lonValue !== "") {
                const { dir, val } = setDirAndAbs(ctx.lonValue, 'W', 'E');
                ctx.lonDirection = dir;
                ctx.lonValue = val;
            }
        } else { // DMM or DMS
            if (ctx.latDeg !== "") {
                const { dir, val } = setDirAndAbs(ctx.latDeg, 'S', 'N');
                ctx.latDirection = dir;
                ctx.latDeg = val;
            }
            if (ctx.lonDeg !== "") {
                const { dir, val } = setDirAndAbs(ctx.lonDeg, 'W', 'E');
                ctx.lonDirection = dir;
                ctx.lonDeg = val;
            }
        }
    } else if (newStyle === 'absolute') {
        if (ctx.degFormat === 'DD') {
            if (ctx.latValue !== "") ctx.latValue = setSigned(ctx.latValue, ctx.latDirection, 'S');
            if (ctx.lonValue !== "") ctx.lonValue = setSigned(ctx.lonValue, ctx.lonDirection, 'W');
        } else { // DMM or DMS
            if (ctx.latDeg !== "") ctx.latDeg = setSigned(ctx.latDeg, ctx.latDirection, 'S');
            if (ctx.lonDeg !== "") ctx.lonDeg = setSigned(ctx.lonDeg, ctx.lonDirection, 'W');
        }
    }
    requestAnimationFrame(() => ctx.validateCoordinatesUI());
}

function validateNumber(val, type, min, max, allowNegative) {
    if (val === "" || val === "-" || val === "." || val === "-." || val === "+." || val === "+") return "";
    const pattern = allowNegative ? /^-?\d*\.?\d*$/ : /^\d*\.?\d*$/;
    if (!pattern.test(val) || (!allowNegative && val.includes('-'))) {
        return `${type} must be a ${allowNegative ? "number" : "positive number"}`;
    }
    const num = parseFloat(val);
    if (isNaN(num)) return `${type} must be a ${allowNegative ? "number" : "positive number"}`;
    if (num < min || num > max) return `${type} must be between ${min} and ${max}`;
    return "";
}

function validateCoordinates(ctx) {
    ctx.errors = { lat: "", lon: "", utm: "", mgrs: "" };
    const isCardinal = ctx.coordStyle === 'cardinal';
    if (!ctx.format) return;
    if (ctx.format === "deg") {
        if (!ctx.degFormat) return;

        if (ctx.degFormat === "DD") {
            ctx.errors.lat = validateNumber(
                ctx.latValue,
                "Latitude",
                isCardinal ? 0 : -90,
                90,
                !isCardinal
            );
            ctx.errors.lon = validateNumber(
                ctx.lonValue,
                "Longitude",
                isCardinal ? 0 : -180,
                180,
                !isCardinal
            );
        } else if (ctx.degFormat === "DMM" || ctx.degFormat === "DMS") {
            // Degrees
            ctx.errors.lat = validateNumber(
                ctx.latDeg,
                "Latitude degrees",
                isCardinal ? 0 : -90,
                90,
                !isCardinal
            );
            ctx.errors.lon = validateNumber(
                ctx.lonDeg,
                "Longitude degrees",
                isCardinal ? 0 : -180,
                180,
                !isCardinal
            );
            // Minutes
            if (!ctx.errors.lat)
                ctx.errors.lat = validateNumber(ctx.latMin, "Latitude minutes", 0, 60, false);
            if (!ctx.errors.lon)
                ctx.errors.lon = validateNumber(ctx.lonMin, "Longitude minutes", 0, 60, false);
            // Seconds (DMS only)
            if (ctx.degFormat === "DMS") {
                if (!ctx.errors.lat)
                    ctx.errors.lat = validateNumber(ctx.latSec, "Latitude seconds", 0, 60, false);
                if (!ctx.errors.lon)
                    ctx.errors.lon = validateNumber(ctx.lonSec, "Longitude seconds", 0, 60, false);
            }
        }
    }

    // Validate UTM format
    if (ctx.format === "utm" && ctx.coordinateValue !== "") {
        if (!/^\d{1,2}[C-X]\s\d+\s\d+$/.test(ctx.coordinateValue)) {
            ctx.errors.utm = "UTM format must be ZoneNumber + ZoneLetter + Easting + Northing";
        }
    }

    // Validate MGRS format
    if (ctx.format === "mgrs" && ctx.coordinateValue !== "") {
        if (!/^\d{1,2}[C-X]\s[A-Z]{2}\s\d+\s\d+$/.test(ctx.coordinateValue)) {
            ctx.errors.mgrs = "MGRS format must be Zone + Square + Easting + Northing";
        }
    }
}

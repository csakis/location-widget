function debounce(ctx, fn, key, delay = 500) {
    if (ctx.debounceTimers[key]) {
        clearTimeout(ctx.debounceTimers[key]);
    }
    ctx.debounceTimers[key] = setTimeout(() => {
        fn.call(ctx);
        ctx.debounceTimers[key] = null;
    }, delay);
}

function handleCoordStyleChange(ctx, newStyle) {
    // Only convert if switching between absolute/cardinal in deg format
    if (ctx.format === 'deg' && ctx.degFormat) {
        if (newStyle === 'cardinal') {
            // Convert from absolute to cardinal direction
            if (ctx.degFormat === 'DD') {
                if (ctx.latValue !== "") {
                    const latNum = parseFloat(ctx.latValue);
                    if (!isNaN(latNum)) {
                        ctx.latDirection = latNum < 0 ? 'S' : 'N';
                        ctx.latValue = Math.abs(latNum).toString();
                    }
                }
                if (ctx.lonValue !== "") {
                    const lonNum = parseFloat(ctx.lonValue);
                    if (!isNaN(lonNum)) {
                        ctx.lonDirection = lonNum < 0 ? 'W' : 'E';
                        ctx.lonValue = Math.abs(lonNum).toString();
                    }
                }
            } else { // DMM or DMS
                // Latitude
                if (ctx.latDeg !== "") {
                    const latNum = parseFloat(ctx.latDeg);
                    if (!isNaN(latNum)) {
                        ctx.latDirection = latNum < 0 ? 'S' : 'N';
                        ctx.latDeg = Math.abs(latNum).toString();
                    }
                }
                // Longitude
                if (ctx.lonDeg !== "") {
                    const lonNum = parseFloat(ctx.lonDeg);
                    if (!isNaN(lonNum)) {
                        ctx.lonDirection = lonNum < 0 ? 'W' : 'E';
                        ctx.lonDeg = Math.abs(lonNum).toString();
                    }
                }
            }
            requestAnimationFrame(() => ctx.validateCoordinates());
        } else if (newStyle === 'absolute') {
            // Convert from cardinal to absolute values
            if (ctx.degFormat === 'DD') {
                if (ctx.latValue !== "") {
                    let latNum = parseFloat(ctx.latValue);
                    if (!isNaN(latNum)) {
                        latNum = Math.abs(latNum);
                        if (ctx.latDirection === 'S') latNum = -latNum;
                        ctx.latValue = latNum.toString();
                    }
                }
                if (ctx.lonValue !== "") {
                    let lonNum = parseFloat(ctx.lonValue);
                    if (!isNaN(lonNum)) {
                        lonNum = Math.abs(lonNum);
                        if (ctx.lonDirection === 'W') lonNum = -lonNum;
                        ctx.lonValue = lonNum.toString();
                    }
                }
            } else { // DMM or DMS
                // Latitude
                if (ctx.latDeg !== "") {
                    let latNum = Math.abs(parseFloat(ctx.latDeg) || 0);
                    if (ctx.latDirection === 'S') latNum = -latNum;
                    ctx.latDeg = latNum.toString();
                }
                // Longitude
                if (ctx.lonDeg !== "") {
                    let lonNum = Math.abs(parseFloat(ctx.lonDeg) || 0);
                    if (ctx.lonDirection === 'W') lonNum = -lonNum;
                    ctx.lonDeg = lonNum.toString();
                }
            }
            requestAnimationFrame(() => ctx.validateCoordinates());
        }
    }
}

function validateCoordinates(ctx) {
    ctx.errors = { lat: "", lon: "", utm: "", mgrs: "" };
    const isCardinal = ctx.coordStyle === 'cardinal';
    if (!ctx.format) return;
    if (ctx.format === "deg") {
        if (!ctx.degFormat) return;

        // Helper for DD, DMM, DMS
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

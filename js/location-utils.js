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
        if (ctx.degFormat === "DD") {
            if (ctx.latValue !== "") {
                if (!/^-?\d*\.?\d*$/.test(ctx.latValue) || (isCardinal && ctx.latValue.includes('-'))) {
                    ctx.errors.lat = "Latitude must be a " + (isCardinal ? "positive number" : "number");
                } else if (ctx.latValue !== "-" && ctx.latValue !== "." && ctx.latValue !== "-." && ctx.latValue !== "+." && ctx.latValue !== "+") {
                    const latNum = parseFloat(ctx.latValue);
                    if (isNaN(latNum)) {
                        ctx.errors.lat = "Latitude must be a " + (isCardinal ? "positive number" : "number");
                    } else if (isCardinal && (latNum < 0 || latNum > 90)) {
                        ctx.errors.lat = "Latitude must be between 0° and 90°";
                    } else if (!isCardinal && (latNum < -90 || latNum > 90)) {
                        ctx.errors.lat = "Latitude must be between -90° and 90°";
                    }
                }
            }
            if (ctx.lonValue !== "") {
                if (!/^-?\d*\.?\d*$/.test(ctx.lonValue) || (isCardinal && ctx.lonValue.includes('-'))) {
                    ctx.errors.lon = "Longitude must be a " + (isCardinal ? "positive number" : "number");
                } else if (ctx.lonValue !== "-" && ctx.lonValue !== "." && ctx.lonValue !== "-." && ctx.lonValue !== "+." && ctx.lonValue !== "+") {
                    const lonNum = parseFloat(ctx.lonValue);
                    if (isNaN(lonNum)) {
                        ctx.errors.lon = "Longitude must be a " + (isCardinal ? "positive number" : "number");
                    } else if (isCardinal && (lonNum < 0 || lonNum > 180)) {
                        ctx.errors.lon = "Longitude must be between 0° and 180°";
                    } else if (!isCardinal && (lonNum < -180 || lonNum > 180)) {
                        ctx.errors.lon = "Longitude must be between -180° and 180°";
                    }
                }
            }
        } else if (ctx.degFormat === "DMM" || ctx.degFormat === "DMS") {
            const validatePart = (value, type, unit, max) => {
                let errorMsg = "";
                if (value !== "") {
                    // Accept negative numbers for absolute, only positive for cardinal
                    const pattern = isCardinal ? /^\d*\.?\d*$/ : /^-?\d*\.?\d*$/;
                    if (!pattern.test(value) || (isCardinal && value.includes('-'))) {
                        errorMsg = `${type} ${unit} must be a ${isCardinal ? "positive number" : "number"}`;
                    } else if (value !== ".") {
                        const num = parseFloat(value);
                        if (isNaN(num)) {
                            errorMsg = `${type} ${unit} must be a ${isCardinal ? "positive number" : "number"}`;
                        } else if (
                            (isCardinal && (num < 0 || num > max || (unit !== 'degrees' && num >= 60))) ||
                            (!isCardinal && ((unit === 'degrees' && (num < -max || num > max)) || (unit !== 'degrees' && (num < 0 || num >= 60))))
                        ) {
                            let range;
                            if (unit === 'degrees') {
                                range = isCardinal ? `0° and ${max}°` : `-${max}° and ${max}°`;
                            } else {
                                range = `0${unit === 'minutes' ? "'" : '"'} and 60${unit === 'minutes' ? "'" : '"'}`;
                            }
                            errorMsg = `${type} ${unit} must be between ${range}`;
                        }
                    }
                }
                return errorMsg;
            };
            let latErr = validatePart(ctx.latDeg, 'Latitude', 'degrees', 90);
            if (!latErr) latErr = validatePart(ctx.latMin, 'Latitude', 'minutes', 60);
            if (!latErr && ctx.degFormat === "DMS") latErr = validatePart(ctx.latSec, 'Latitude', 'seconds', 60);
            if (latErr) ctx.errors.lat = latErr;
            let lonErr = validatePart(ctx.lonDeg, 'Longitude', 'degrees', 180);
            if (!lonErr) lonErr = validatePart(ctx.lonMin, 'Longitude', 'minutes', 60);
            if (!lonErr && ctx.degFormat === "DMS") lonErr = validatePart(ctx.lonSec, 'Longitude', 'seconds', 60);
            if (lonErr) ctx.errors.lon = lonErr;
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

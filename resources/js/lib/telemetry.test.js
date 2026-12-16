import { strict as assert } from "node:assert";
import { parseAmount, parseReading } from "./telemetry.js";
assert.equal(parseAmount("1,31 GiB"), 1.31 * 1024 ** 3);
assert.equal(parseAmount("1.234,56 MiB"), 1234.56 * 1024 ** 2);
assert.equal(parseAmount("1,234.56 MiB"), 1234.56 * 1024 ** 2);
assert.equal(parseReading("1,31 GiB / 6,00 GiB").fraction, 1.31 / 6);
console.log("localized telemetry parsing: ok");

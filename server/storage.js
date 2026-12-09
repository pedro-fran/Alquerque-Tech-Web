const fs = require("fs");

// Read a JSON file. If it doesn't exist yet, return `fallback`.
function load(file, fallback) {
    try {
        const text = fs.readFileSync(file, "utf8");
        return JSON.parse(text);
    } catch (err) {
        return fallback;
    }
}

// Write data to a JSON file.
function save(file, data) {
    fs.writeFile(file, JSON.stringify(data, null, 2), function (err) { // print with 2 spaces
        if (err) console.error("Error saving " + file + ":", err);
    });
}

module.exports = { load, save };
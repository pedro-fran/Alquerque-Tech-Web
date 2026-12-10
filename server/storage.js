const fs = require("fs");

module.exports.load = function (file, fallback) {
    try {
        return JSON.parse(fs.readFileSync(file, "utf8"));
    } catch (err) {
        return fallback;
    }
}

module.exports.save = function (file, data) {
    fs.writeFile(file, JSON.stringify(data), function (err) {
        if (err) console.error("Error saving " + file + ":", err);
    });
}
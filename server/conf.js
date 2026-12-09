const path = require("path");

module.exports.documentRoot = path.join(__dirname, "..", "public");
module.exports.defaultIndex = "index.html";
module.exports.mediaTypes = {
    'html': 'text/html',
    'css':  'text/css',
    'js':   'application/javascript',
    'png':  'image/png',
    'jpeg': 'image/jpeg',
    'jpg':  'image/jpeg'
};
const http = require("http");
const url = require("url");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const conf = require("./conf");
const storage = require("./storage");
const ranking = require("./ranking");
const games = require("./games");
const updater = require("./updater");

const PORT = 8134;

const headers = {
    plain: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-cache',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
    },
    sse: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Access-Control-Allow-Origin': '*',
        'Connection': 'keep-alive'
    }
};

// dados de utilizadores e ranking
const users = storage.load("users.json", {});
const rankings = storage.load("rankings.json", {});

// http server
http.createServer(function (request, response) {      
    const pathname = url.parse(request.url).pathname; 
    // fica só /... e decide o request
        
    switch (request.method) {
        case 'GET':
            doGet(pathname, request, response);
            break;
        case 'POST':
            let body = '';
            request.on('data', chunk => body += chunk);
            request.on('end', () => {
                let data;
                try {
                    if (body) {
                        data = JSON.parse(body);
                    } else {
                        data = {};
                    }
                } catch (err) {
                    sendAnswer(response, { status: 400, body: { error: 'Invalid JSON' } });
                    return;
                }
                sendAnswer(response, doPost(pathname, data));
            });
            break;
        case 'OPTIONS':
            sendAnswer(response, { status: 204 });
            break;
        default:
            sendAnswer(response, { status: 404, body: { error: "Unknown request" } });
    }

}).listen(PORT, () => console.log("Listening on port " + PORT));

// JSON response
function sendAnswer(response, answer) {
    if (answer.status === undefined)
        answer.status = 200;
    response.writeHead(answer.status, headers.plain);
    response.end(JSON.stringify(answer.body || {}));
}

// POST request handler
function doPost(pathname, data) {
    let answer = {};

    switch (pathname) {
        case '/register':
            answer = register(data);
            break;
        case '/ranking':
            answer = ranking.ranking(data, rankings);
            break;
        case '/join':
            answer = join(data);
            break;
        case '/leave':
            answer = leave(data);
            break;
        default:
            answer.status = 404;
            answer.body = { error: "Unknown request" };
            break;
    }
    return answer;
}

function register(data) {
    if (!isValidString(data.nick))
        return { status: 400, body: { error: "nick is required" } };
    if (!isValidString(data.password)) {
        return { status: 400, body: { error: "password is required" } };
    }
    const hash = hashPassword(data.password);

    if (users[data.nick] === undefined) {
        users[data.nick] = hash;
        storage.save("users.json", users);
        return { body: {} };
    }
    if (users[data.nick] === hash)
        return { body: {} };

    return { status: 401, body: { error: "User registered with a different password" } };
}

function join(data) {
    if (!Number.isInteger(data.group) || data.group <= 0)
        return { status: 400, body: { error: "Invalid group" } };
    if (!isValidString(data.nick))
        return { status: 400, body: { error: "nick is required" } };
    if (!isValidString(data.password))
        return { status: 400, body: { error: "password is required" } };
    if (users[data.nick] !== hashPassword(data.password))
        return { status: 401, body: { error: "Invalid nick or password" } };

    const id = games.join(data.group, data.nick); // games.id
    return { body: { game: id } };
}

function leave(data) {
    if (!isValidString(data.nick))
        return { status: 400, body: { error: "nick is required" } };
    if (!isValidString(data.password))
        return { status: 400, body: { error: "password is required" } };
    if (!isValidString(data.game))
        return { status: 400, body: { error: "game is required" } };
    if (users[data.nick] !== hashPassword(data.password))
        return { status: 401, body: { error: "Invalid nick or password" } };

    const game = games.get(data.game);
    if (game === undefined || !game.players.includes(data.nick))
        return { status: 400, body: { error: "Invalid game reference" } };

    if (game.players.length === 2) {
        let winner;
        if (game.players[0] === data.nick)
            winner = game.players[1];
        else
            winner = game.players[0];

        ranking.aplicarResultado(rankings, game.group, winner, data.nick);
        storage.save("rankings.json", rankings);
        updater.update(data.game, { winner: winner });
    } else {
        updater.update(data.game, { winner: null });
    }

    games.leave(data.game, data.nick);
    return { body: {} };
}

function isValidString(value) {
    return typeof value === 'string' && value.length > 0;
}

function hashPassword(password) {
    return crypto.createHash('md5').update(password).digest('hex');
}

// GET request handler

function doGet(pathname, request, response) {
    switch (pathname) {
        case '/update':
            doUpdate(request, response);
            break;
        default:
            doGetRequest(request, response);
    }
}

function doUpdate(request, response) {
    const query = url.parse(request.url, true).query;
    // → { game: "abc", nick: "ana" }  (an object)

    const game = games.get(query.game); // games[id]

    if (game === undefined || !game.players.includes(query.nick)) {
        sendAnswer(response, { status: 400, body: { error: "Invalid game reference" } });
        return;
    }

    response.writeHead(200, headers.sse);
    updater.remember(query.game, response);
    request.on('close', () => updater.forget(query.game, response));

    if (game.players.length === 2)
        updater.update(query.game, {
            pieces: game.pieces,
            initial: game.initial,
            turn: game.turn,
            players: game.colors  
        // send a property called players, with the content of game.colors
        });
}

function doGetRequest(request, response) {
    let pathname = getPathname(request);

    if (pathname === null) {
        response.writeHead(403);
        response.end();
        return;
    }
    if (pathname.endsWith('/'))
        pathname += conf.defaultIndex; // index.html

    doGetPathname(pathname, response);
}

function getPathname(request) {
    const purl = url.parse(request.url); // path url
    
    // /home/up202408785/alquerque/ + style.css
    let pathname = path.normalize(conf.documentRoot + purl.pathname);

    if (!pathname.startsWith(conf.documentRoot))
        pathname = null;

    return pathname
}

// reads the file and sends it to the browser.
function doGetPathname(pathname, response) {
    const mediaType = getMediaType(pathname);

    if (mediaType === undefined) {
        response.writeHead(404);   // Not Found
        response.end();
        return;
    }
    const encoding = isText(mediaType) ? "utf8" : null;

    fs.readFile(pathname, encoding, (err, data) => {
        if (err) {
            response.writeHead(404);   // Not Found
            response.end();
        } else {
            response.writeHead(200, { 'Content-Type': mediaType });
            response.end(data);
        }
    });
}

function getMediaType(pathname) {
    const pos = pathname.lastIndexOf('.'); // '.'css
    let mediaType;

    if (pos !== -1)
        //          conf.mediaTypes["css"]
        mediaType = conf.mediaTypes[pathname.substring(pos + 1)]; 
    return mediaType;
}

function isText(mediaType) {
    if (mediaType.startsWith('image'))
        return false;
    else
        return true;
}
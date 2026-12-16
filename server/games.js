const crypto = require("crypto");

// games: { id: { group, players, initial, turn, colors, pieces } }
const games = {};
const waiting = {};

function initialBoard() {
    return [
        ["Red", "Red", "Red", "Red", "Red"],
        ["Red", "Red", "Red", "Red", "Red"],
        ["Red", "Red", null, "Blue", "Blue"],
        ["Blue", "Blue", "Blue", "Blue", "Blue"],
        ["Blue", "Blue", "Blue", "Blue", "Blue"]
    ];
}

module.exports.join = function (group, nick) {
    const id = waiting[group];

    // someone waiting and it's a different player - start game
    if (id !== undefined && games[id].players[0] !== nick) { 
        const game = games[id];
        game.players.push(nick);
        game.initial = game.players[0];
        game.turn = game.players[0];
        game.colors = { [game.players[0]]: "Blue", [game.players[1]]: "Red" };
        game.pieces = initialBoard();
        delete waiting[group];
        return id;
    }

    // player waiting is the same person
    if (id !== undefined) 
        return id;

    // nobody waiting - create new game
    const newId = crypto.createHash('md5').update(nick + group + Date.now()).digest('hex');
    games[newId] = { group: group, players: [nick] };
    waiting[group] = newId;
    return newId;
}

module.exports.get = function (id) {
    return games[id];
}

module.exports.leave = function (id, nick) {
    const game = games[id];
    if (waiting[game.group] === id)
        delete waiting[game.group];
    delete games[id];
        return true;
}
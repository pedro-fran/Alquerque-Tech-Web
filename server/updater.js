// { gameID: [response, response] }
const responses = {};

module.exports.remember = function (game, response) {
    if (responses[game] === undefined)
        responses[game] = [];
    responses[game].push(response);
}

module.exports.forget = function (game, response) {
    if (responses[game] !== undefined) {
        const kept = [];
        for (const r of responses[game]) {
            if (r !== response)
                kept.push(r);
        }
        responses[game] = kept;
    }
}

module.exports.update = function (game, data) {
    const message = 'data: ' + JSON.stringify(data) + '\n\n';
    for (const response of responses[game] || [])
        response.write(message);
}
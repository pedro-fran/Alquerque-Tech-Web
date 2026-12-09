function ranking(data, rankings) {
    if (!Number.isInteger(data.group) || data.group <= 0) {
        return { status: 400, body: { error: "Invalid group" } };
    }

    const table = rankings[data.group] || {};

    const list = Object.entries(table)
        .map(([nick, p]) => ({ nick, victories: p.victories, games: p.games }))
        .sort((a, b) => b.victories - a.victories)
        .slice(0, 10);

    return { body: { ranking: list } };
}

function garantirJogador(rankings, group, nick) {
    rankings[group] ||= {};
    rankings[group][nick] ||= { games: 0, victories: 0 }; 
    return rankings[group][nick];
}

function aplicarResultado(rankings, group, winner, loser) {
    const w = garantirJogador(rankings, group, winner);
    const l = garantirJogador(rankings, group, loser); 

    w.games++;
    l.games++;
    w.victories++;
}

module.exports = { ranking, aplicarResultado };
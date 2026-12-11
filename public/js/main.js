/* Connects the page to the game. The human is player 1, the computer player 2. */

const HUMAN = 1;
const COMPUTER = 2;
const LEVEL_NAMES = { easy: "Easy", medium: "Medium", hard: "Hard" };
// const SERVER = "http://twserver.alunos.dcc.fc.up.pt"; //eduroam
//const SERVER = "http://twserver.alunos.dcc.fc.up.pt:8008";
const SERVER = "."
const GROUP = 34; //this is our group number

async function request(command, data) {
    const response = await fetch(SERVER + "/" + command, {
        method: "POST",
        body: JSON.stringify(data)
    });
    //read body as plain text
    const text = await response.text();

    let result = {};
    try {
        //turn test into object
        result = JSON.parse(text);
    } catch{
        //if not JSON then the object is kept empty
    }

    if (result.error) throw new Error(result.error);//server message
    if (!response.ok) throw new Error(response.status + " " + response.statusText);
    return result;
}

class App {
    constructor() {
        this.$ = id => document.getElementById(id);

        this.board = new BoardView(this.$("board"), (r, c) => this.onPointClick(r, c));
        this.game = null;
        this.ai = null;
        this.aiTimer = null;
        this.notice = "";
        this.selected = null;
        this.path = [];
        this.lastMove = null;
        this.rankings = {};

        this.nick = null;
        this.password = null;
        this.online = false;// tracks wether you are in an online game
        this.gameID = null; //holds the gameID that join returns
        this.events = null; //holds the eventsource for connection for update

        this.$("btn-start").addEventListener("click", () => this.startGame());
        this.$("btn-pass").addEventListener("click", () => this.pass());
        this.$("btn-resign").addEventListener("click", () => this.resign());
        this.$("btn-instructions").addEventListener("click", () => this.$("instructions").showModal());
        this.$("btn-rankings").addEventListener("click", async () => {
            this.renderRankings();
            await this.loadOnlineRanking();
            this.$("rankings").showModal();
        });
        this.$("login-form").addEventListener("submit", e => this.login(e));
        this.$("btn-logout").addEventListener("click", () => this.logout());
        this.$("cfg-size").addEventListener("change", () => {
            if (!this.isPlaying()) this.preview();
        });

        this.$("cfg-opponent").addEventListener("change", () => {
            if (this.$("cfg-opponent").value === "player"){
                this.$("cfg-size").value = "5";
            }
            this.updateCommands();
            if(!this.isPlaying()){
                this.preview();
            }
        });

        this.$("btn-draw").addEventListener("click", () => this.offerDraw()); //send draw request to server when but is clicked

        this.preview();
        this.updateCommands();
        this.message("Choose the settings and press “Start game”.");
    }

    // ---------- configuration ----------

    config() {
        return {
            size: Number(this.$("cfg-size").value),
            first: this.$("cfg-first").value === "computer" ? COMPUTER : HUMAN,
            level: this.$("cfg-level").value,
        };
    }

    preview() {
        const g = new Alquerque(this.config().size);
        this.board.build(g.size);
        this.board.render(g.board);
        this.updateCounts(g);
    }

    // ---------- game flow ----------

    isPlaying() {
        return this.game !== null && !this.game.isOver();
    }

    isHumanTurn() {
        return this.isPlaying() && this.game.currentPlayer === HUMAN;
    }

    
    startGame() {
        //first determine if game is against andother player
        if ( this.$("cfg-opponent").value === "player") {
            this.joinOnline();
            return;
        }
        this.$("opponent-name").textContent = "Computer";
        //if not then play against AI
        clearTimeout(this.aiTimer);
        const cfg = this.config();
        this.game = new Alquerque(cfg.size, cfg.first);
        this.ai = new SimpleAI(cfg.level);
        this.selected = null;
        this.path = [];
        this.lastMove = null;
        this.notice = "";

        this.board.build(cfg.size);
        this.nextTurn();
    }

    nextTurn() {
        this.refresh();
        if (this.game.isOver()) {
            this.endGame(this.game.getWinner());
        } else if (this.game.currentPlayer === COMPUTER) {
            this.aiTimer = setTimeout(() => this.computerPlays(), 600);
        }
    }

    computerPlays() {
        const move = this.ai.chooseMove(this.game);
        if (move) {
            this.game.play(move);
            this.lastMove = [move.from, move.to];
            this.notice = move.captures.length
                ? "The computer captured " + move.captures.length + (move.captures.length > 1 ? " pieces." : " piece.")
                : "";
        } else {
            this.game.pass();
            this.lastMove = null;
            this.notice = "The computer had no moves and passed its turn.";
        }
        this.nextTurn();
    }

    humanPlays(move) {
        this.selected = null;
        this.path = [];
        this.notice = "";
        this.game.play(move);
        this.lastMove = [move.from, move.to];
        this.nextTurn();
    }

    endGame(winner) {
        const cfg = this.config();
        const key = cfg.size + "x" + cfg.size + "|" + cfg.level;
        const entry = (this.rankings[key] ||= { wins: 0, losses: 0, draws: 0 });

        if (this.game.resigned === HUMAN) {
            entry.losses++;
            this.message("You resigned. The computer won.", "loss");
        } else if (winner === HUMAN) {
            entry.wins++;
            this.message("Game over: you won!", "win");
        } else if (winner === COMPUTER) {
            entry.losses++;
            this.message("Game over: the computer won.", "loss");
        } else {
            entry.draws++;
            this.message("Game over: draw (neither player can move).");
        }
    }

    pass() {
        if (!this.isHumanTurn() || !this.game.pass()) return;
        this.notice = "You passed your turn.";
        this.nextTurn();
    }

    resign() {
        //if online send to server leave
        if(this.online){
            this.leaveOnline();
            return;
        }

        if (!this.isPlaying()) return;
        clearTimeout(this.aiTimer);
        this.game.resign(HUMAN);
        this.nextTurn();
    }

    // ---------- board interaction ----------

    // Moves of the selected piece that are still compatible with the clicked path.
    candidates() {
        if (!this.selected) return [];
        const same = (a, b) => a[0] === b[0] && a[1] === b[1];
        return this.game.getLegalMoves().filter(m =>
            same(m.from, this.selected) && this.path.every((p, i) => same(m.path[i], p)));
    }

    onPointClick(r, c) {

        //if game is online position needs to be sent to server
        if(this.online){
            this.sendPosition(r, c);
            return;
        }

        if (!this.game) {
            this.message("Press “Start game” to begin.");
            return;
        }
        if (!this.isPlaying()) return;
        if (!this.isHumanTurn()) {
            this.message("Please wait: it is the computer's turn.", "warn");
            return;
        }

        const moves = this.game.getLegalMoves();
        if (moves.length === 0) {
            this.message("You have no possible moves: press “Pass turn”.", "warn");
            return;
        }

        const ownMovable = moves.some(m => m.from[0] === r && m.from[1] === c);

        if (!this.selected) {
            if (ownMovable) {
                this.selected = [r, c];
                this.refresh();
            } else {
                this.message(this.game.board[r][c] === HUMAN ? "That piece has no possible moves." : "Choose one of your pieces (blue).", "warn");
            }
            return;
        }

        const step = this.path.length;
        const next = this.candidates().filter(m => m.path[step][0] === r && m.path[step][1] === c);

        if (next.length === 0) {
            if (step > 0 || !ownMovable) {
                this.message("Invalid destination. Choose one of the highlighted points.", "warn");
            } else {
                this.selected = r === this.selected[0] && c === this.selected[1] ? null : [r, c];
                this.refresh();
            }
            return;
        }

        this.path.push([r, c]);
        const done = next.find(m => m.path.length === this.path.length);
        if (done) {
            this.humanPlays(done);
        } else {
            this.refresh();
        }
    }

    // ---------- rendering ----------

    refresh() {
        const marks = { last: this.lastMove || [] };
        const pre = this.notice ? this.notice + " " : "";

        if (this.isHumanTurn()) {
            const moves = this.game.getLegalMoves();
            if (this.selected) {
                marks.selected = this.path.length ? this.path[this.path.length - 1] : this.selected;
                marks.path = this.path;
                marks.targets = this.candidates().map(m => m.path[this.path.length]);
            } else {
                marks.movable = moves.map(m => m.from);
            }

            if (moves.length === 0) this.message(pre + "You have no possible moves: press “Pass turn”.", "warn");
            else if (this.path.length) this.message("Multiple capture: choose the next jump.");
            else if (this.selected) this.message("Choose the destination (highlighted points) or another piece.");
            else this.message(pre + "It's your turn: choose a blue piece to move.");
        } else if (this.isPlaying()) {
            this.message(pre + "Computer's turn…");
        }

        this.board.render(this.game.board, marks);
        this.updateCounts(this.game);
        this.updateCommands();
    }

    updateCounts(game) {
        this.$("count-human").textContent = game.countPieces(HUMAN);
        this.$("count-computer").textContent = game.countPieces(COMPUTER);
    }

    updateCommands() {
        const playing = this.isPlaying();
        const humanTurn = this.isHumanTurn();
        const mustPass = humanTurn && this.game.getLegalMoves().length === 0;
        this.$("btn-pass").disabled = !mustPass;
        this.$("btn-resign").disabled = !playing && !this.online;
        this.$("btn-draw").disabled = !this.online;
        this.$("btn-start").textContent = playing ? "Restart" : "Start game";
        for (const id of ["cfg-opponent", "cfg-first", "cfg-level"]) this.$(id).disabled = playing || this.online;
        this.$("cfg-size").disabled = playing || this.online || this.$("cfg-opponent"). value === "player";
    }

    message(text, kind = "") {
        const m = this.$("message");
        m.textContent = text;
        m.className = kind;
    }

    renderRankings() {
        const body = this.$("rankings-body");
        body.replaceChildren();
        const addRow = cells => {
            const tr = body.insertRow();
            for (const v of cells) tr.insertCell().textContent = v;
            return tr;
        };

        const keys = Object.keys(this.rankings).sort();
        if (keys.length === 0) addRow(["No games recorded yet."]).cells[0].colSpan = 5;
        for (const key of keys) {
            const [size, level] = key.split("|");
            const e = this.rankings[key];
            addRow([size, LEVEL_NAMES[level], e.wins, e.losses, e.draws]);
        }
    }

    // ONLINE
    async joinOnline(){
        //check whos logged in
        if(!this.nick){
            this.message("Log in first to play against another player.", "required");
            return;
        }

        if(this.online){
            return;
        }

        try {
            const result = await request ( "join", { group: GROUP, nick: this.nick, password: this.password});
            this.gameID = result.game;
        } catch (err){
            this.message("Could not join a game: " + err.message, "warn");
            return;
        }

        this.$("opponent-name").textContent = "Waiting...";

        //connected to an online game
        //wait for an opponent
        this.online = true;
        this.turn = null;
        this.message("Waiting for an opponent.");
        this.updateCommands();
        
        //open event stream - update
        const url = SERVER + "/update?nick=" + encodeURIComponent(this.nick) + "&game=" + encodeURIComponent(this.gameID);
        this.events = new EventSource(url);

        this.events.onmessage = e => {
            let data;
            try {
                data = JSON.parse(e.data);
            } catch{
                return;
            }

            if(data.players) {
                const other = Object.keys(data.players).find(n => n !== this.nick);
                this.$("name-human").textContent = this.nick;
                if(other){
                    this.$("opponent-name").textContent = other;
                }
            }
            this.onUpdate(data);
        };

        this.events.onerror = () => {
            //retry
            if (!this.events || this.events.readyState !== EventSource.CLOSED) return;

            this.message("Connection to the server failed.", "warn");
            this.events.close();
            this.events = null;
            this.online = false;
            this.updateCommands();
        };
    }

    onUpdate(data) {
    console.log("update:", data);
    if (data.error) {
        this.message(data.error, "warn");
        return;
    }

    if (data.players){
        this.myColor = data.players[this.nick];
    }
    if(data.turn){
        this.turn = data.turn;
    }
    if(data.pieces){
        this.size = data.pieces.length;
        const board = data.pieces.map(row => row.map(p => p === this.myColor ? 1 : (p ? 2 : 0)));
        if(this.board.size !== this.size){
            this.board.build(this.size);
        }
        this.board.render(board);

        this.$("count-human").textContent = board.flat().filter(v => v ===1).length;
        this.$("count-computer").textContent = board.flat().filter(v => v === 2).length;
    }

    if (data.winner !== undefined) {
        
        if(data.winner){
            this.message("Game over: " + data.winner + " won.");
        } else if ( !this.turn) {
            this.message("No game was played.");
        } else {
            this.message("Draw, game over.");
        }

        if(this.events){
            this.events.close();
            this.events = null;
        }
        this.online = false;
        this.gameID = null;
        this.updateCommands();//start, dissable draw and resign
        return;
    }

    if (data.acceptedDraw && data.acceptedDraw.length > 0){ //list is not empty, no player that proposed in the list
        if(data.acceptedDraw.includes(this.nick)){
            this.message("You proposed a draw.");
        } else {
            this.message("Your opponent proposed a draw. To accept click draw.");
        }
        return;
    }

    if (data.turn) {
        this.message(data.turn === this.nick ? "Your turn." : "Opponent's turn.");
    }

}

    //notify funcion 
    async sendPosition(r, c){
        if (!this.gameID){
            return;
        }
        if (this.turn !== this.nick){
            this.message("Opponents turn.", "warn");
            return;
        }
        const position = {row: r, column: c};

        try{
            await request("notify", {nick: this.nick, password: this.password, game: this.gameID, position});
        } catch (err) {
            this.message(err.message, "warn");
        }
    }

    async leaveOnline(){
        try{
            await request("leave", {nick: this.nick, password: this.password, game: this.gameID});
        } catch (err){
            this.message("Could not leave the game: " + err.message, "warn");
            return;
        }

        if(!this.turn){
        if(this.events){
            this.events.close();
            this.events = null;
        }
        this.online = false;
        this.gameID = null;
        this.message("You left the game while waiting.");
        this.updateCommands();
        }

    }

    async offerDraw(){
        console.log("draw clicked", this.online, this.gameID);
        if(!this.online || !this.gameID){
            return;
        }
        try {
            await request("draw", {nick: this.nick, password: this.password, game: this.gameID});
            if (this.online) this.message("Draw was proposed.");
        } catch (err) {
            this.message("Draw was not possible: " + err.message, "warn");
        }
    }

    async loadOnlineRanking() {
        const body = this.$("online-rankings-body");
        body.replaceChildren();
        const addRow = cells => {
            const tr = body.insertRow();
            for(const v of cells){
                tr.insertCell().textContent = v;
            };
            return tr;
        }

        try{
            const result = await request("ranking", {group: GROUP});
            const list = result.ranking || [];
            if(list.length === 0){
                addRow(["No online games yet."]).cells[0].colSpan = 3;
            }
            for( const p of list){
                addRow([p.nick, p.games, p.victories]);
            }
        } catch(err) {
            addRow(["Could not load ranking: " + err.message]).cells[0].colSpan = 5;
        }
        
    }


    // ---------- identification ----------

    IncorrectLogin(text){
        this.message(text, "required");
    }

    async login(e) {
    e.preventDefault();
    const nick = this.$("login-user").value.trim();
    const password = this.$("login-pass").value;

    if (!nick) {
        this.IncorrectLogin("Username is required.");
        return;
    }
    if (!password) {
        this.IncorrectLogin("Password is required.");
        return;
    }

    try {
        await request("register", { nick: nick, password: password });
        this.message("Login successful.");
    } catch (err) {
        this.IncorrectLogin(err.message);
        return;
    }

    this.nick = nick;
    this.$("name-human").textContent = nick;
    this.password = password;
    this.$("login-form").hidden = true;
    this.$("user-info").hidden = false;
    this.$("user-name").textContent = nick;
    this.$("name-human").textContent = nick;
    }

    async logout() {

        if(this.online){
            await this.leaveOnline();

            if(this.events){
            this.events.close();
            this.events = null;
            }
            this.online = false;
            this.gameID = null;
            this.updateCommands();
        }

        this.nick = null;
        this.password = null;
        this.$("login-form").reset();
        this.$("login-form").hidden = false;
        this.$("user-info").hidden = true;
        this.$("name-human").textContent = "Player";
    }
}

window.addEventListener("DOMContentLoaded", () => new App());
const http = require("http");
const url = require("url");
const storage = require("./storage");

const PORT = 8134;

const headers = {
    plain: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-cache',
        'Access-Control-Allow-Origin': '*' ,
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
const users = storage.load("users.json", {});
console.log(users);

http.createServer(function (request, response) {
    const preq = url.parse(request.url,true);
    const pathname = preq.pathname;
    let answer = {};

    switch(request.method) {
    case 'GET':
        sendAnswer(response, doGet(pathname,request,response));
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
            sendAnswer(response, doPost(pathname,data));
        });
        break;
    case 'OPTIONS':
        sendAnswer(response, { status: 204 });
        break;
    default:
        sendAnswer(response, { status: 404, body: { error: "Unknown request" } });
    }
    
}).listen(PORT, () => console.log("Listening on port " + PORT));

function sendAnswer(response, answer) {
    if (answer.status === undefined) answer.status = 200;
    response.writeHead(answer.status || 200, headers.plain);
    response.end(JSON.stringify(answer.body || {}));
}

function isValidString(value) {
    return typeof value === 'string' && value.length > 0;
}

function doGet(pathname,request,response) {
 let answer = {};

 switch(pathname) {
   // case '/update':
   default:
     answer.status = 404;
     answer.body = { error: "Unknown request" };
   break;
 }
 return answer;
}

function doPost(pathname, data) {
 let answer = {};

 switch(pathname) {
  case '/register':
    if (!isValidString(data.nick)) {
        answer.status = 400;
        answer.body = { error: "nick is required" };
    } else if (!isValidString(data.password)) {
        answer.status = 400;
        answer.body = { error: "password is required" };
    } else {
        answer.body = {};
    }
   break;
  case '/ranking':
    answer.body = {};
    break;
  default:
    answer.status = 404;
    answer.body = { error: "Unknown request" };
    break;
  }

 return answer;
}


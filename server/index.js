const http = require("http");
const url = require("url");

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

http.createServer(function (request, response) {
    const preq = url.parse(request.url,true);
    const pathname = preq.pathname;
    let answer = {};

    switch(request.method) {
    case 'GET':
        answer = doGet(pathname,request,response);
        break;
    case 'POST':
        answer = doPost(pathname);
        break;
    case 'OPTIONS':
        answer.status = 204;
        break;
    default:
        answer.status = 404;
    }
    if(answer.status === undefined)
        answer.status = 200;
    response.writeHead(answer.status, headers.plain);
    response.end(JSON.stringify(answer.body || {}));
}).listen(PORT, () => console.log("Listening on port " + PORT));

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

function doPost(pathname) {
 let answer = {};

 switch(pathname) {
  case '/register':
    answer.body = {};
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


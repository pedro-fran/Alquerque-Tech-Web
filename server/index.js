const http = require("http");
const url = require("url");

const PORT = 8134;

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
    default:
        answer.status = 404;
    }
    if(answer.status === undefined)
        answer.status = 200;
    response.writeHead(answer.status, {'Content-Type': 'application/json'});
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
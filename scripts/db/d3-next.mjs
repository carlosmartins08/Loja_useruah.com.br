import next from 'next';
import { createServer } from 'node:http';
import { writeFileSync, readFileSync, existsSync, unlinkSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

if(process.env.USERUAH_D3!=='1'||process.env.USERUAH_D3_UUID!==readFileSync('.d3/uuid','utf8'))throw Error('Use npm run d3:app');
const hostname='127.0.0.1',port=3310,id=randomUUID();
const application=next({dev:true,hostname,port});
await application.prepare();
const server=createServer(application.getRequestHandler());
server.listen(port,hostname,()=>{
  writeFileSync('.d3/server.json',JSON.stringify({pid:process.pid,port,id}));
  console.log('Next D3 ready',process.pid);
});
const poll=setInterval(async()=>{
  if(!existsSync('.d3/stop')||readFileSync('.d3/stop','utf8')!==id)return;
  clearInterval(poll);
  server.close();
  await application.close();
  unlinkSync('.d3/server.json');
  process.exit(0);
},400);

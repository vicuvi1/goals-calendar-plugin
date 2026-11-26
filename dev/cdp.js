// usage: node cdp.js eval "<expr>" | node cdp.js setfile "<css selector>" "<path>"
(async()=>{
const list=await (await fetch('http://127.0.0.1:9333/json')).json();
const pg=list.find(t=>t.type==='page');
const ws=new WebSocket(pg.webSocketDebuggerUrl);let id=0;const pend={};
ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id&&pend[d.id]){pend[d.id](d);delete pend[d.id]}};
await new Promise(r=>ws.onopen=r);
const send=(method,params={})=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method,params}))});
const [cmd,a,b]=process.argv.slice(2);
if(cmd==='eval'){const r=await send('Runtime.evaluate',{expression:a,awaitPromise:true,returnByValue:true});console.log(JSON.stringify(r.result.result?.value ?? r.result,null,1))}
if(cmd==='setfile'){const doc=await send('DOM.getDocument');const n=await send('DOM.querySelector',{nodeId:doc.result.root.nodeId,selector:a});console.log(JSON.stringify(n.result));const r=await send('DOM.setFileInputFiles',{nodeId:n.result.nodeId,files:[b]});console.log(JSON.stringify(r))}
ws.close();
})();

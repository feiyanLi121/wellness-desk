/**
 * 双人自律养生学习工作台 —— 轻量同步服务器（零依赖，纯 Node 内置模块）
 * 功能：
 *   1) GET  /            托管同目录下的 index.html（这样部署后双方直接用网址打开即可）
 *   2) GET  /api/state   返回 {state, rev}
 *   3) POST /api/state   接收客户端全量 state，按"记录级最后写入生效(updatedAt)"深度合并后保存
 * 运行： node server.js   （可用环境变量 PORT 指定端口，默认 3000）
 * 部署： 放到 Render / Railway / Fly.io 等任意支持 Node 的平台，启动命令 node server.js 即可。
 */
const http=require('http');
const fs=require('fs');
const path=require('path');

const FILE=process.env.DATA_FILE?path.resolve(process.env.DATA_FILE):path.join(__dirname,'sync-data.json');
let store={version:1};
let rev=0;

function load(){try{const d=JSON.parse(fs.readFileSync(FILE,'utf8'));store=d.state||{version:1};rev=d.rev||0;}catch(e){/* 无文件则用空 store */}}
function persist(){try{fs.writeFileSync(FILE,JSON.stringify({state:store,rev}));}catch(e){console.error('保存失败',e);}}
load();

function isPlain(o){return o&&typeof o==='object'&&!Array.isArray(o);}
// 深度合并：对象按 key 递归；数组按 id 合并；带 updatedAt 的对象按"较新者胜"整体替换（记录级 LWW）
function deepMerge(base,inc){
  if(Array.isArray(base)&&Array.isArray(inc)){
    const map=new Map();
    base.forEach(x=>{if(x&&x.id!=null)map.set(x.id,x);else map.set('_'+map.size,x);});
    inc.forEach(x=>{
      if(x&&x.id!=null){const ex=map.get(x.id);map.set(x.id,ex?deepMerge(ex,x):x);}
      else if(!base.some(y=>JSON.stringify(y)===JSON.stringify(x))){map.set('_'+map.size,x);}
    });
    return [...map.values()];
  }
  if(isPlain(base)&&isPlain(inc)){
    if('updatedAt'in base&&'updatedAt'in inc)return base.updatedAt>=inc.updatedAt?base:inc;
    const out=Object.assign({},base);
    for(const k in inc){if(!(k in out))out[k]=inc[k];else out[k]=deepMerge(out[k],inc[k]);}
    return out;
  }
  return inc; // 标量 / 无 id 的数组：以后写入者为准
}

const server=http.createServer((req,res)=>{
  res.setHeader('Access-Control-Allow-Origin','*');
  res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers','Content-Type');
  if(req.method==='OPTIONS'){res.writeHead(204);return res.end();}
  const u=req.url.split('?')[0];

  if(u==='/api/state'){
    if(req.method==='GET'){
      res.writeHead(200,{'Content-Type':'application/json'});
      return res.end(JSON.stringify({state:store,rev}));
    }
    if(req.method==='POST'){
      let body='';req.on('data',c=>body+=c);
      req.on('end',()=>{
        try{
          const d=JSON.parse(body);
          if(d&&d.state){store=deepMerge(store,d.state);rev++;persist();
            res.writeHead(200,{'Content-Type':'application/json'});
            res.end(JSON.stringify({state:store,rev}));
          }else{res.writeHead(400);res.end('invalid body');}
        }catch(e){res.writeHead(400);res.end('parse error');}
      });
      return;
    }
    res.writeHead(405);return res.end('method not allowed');
  }

  // 托管网页
  if(u==='/'||u==='/index.html'){
    fs.readFile(path.join(__dirname,'index.html'),(e,data)=>{
      if(e){res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});return res.end('未找到 index.html。请把 server.js 与 index.html 放在同一目录，或直接在浏览器打开本服务器的网址。');}
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(data);
    });
    return;
  }
  res.writeHead(404);res.end('not found');
});

const PORT=process.env.PORT||3000;
server.listen(PORT,()=>{
  console.log('同步服务器已启动： http://localhost:'+PORT);
  console.log('把此地址（或部署后的公网地址）填到网页「设置 → 云端同步」中，双方即可共享编辑。');
});

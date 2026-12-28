import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {filterLocationStatus} from '../src/location-status.mjs';

const port=8796, host='127.0.0.1', origin='http://'+host+':'+port;
const types={ttf:'font/ttf',json:'application/json',html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',bin:'application/octet-stream',zip:'application/zip',txt:'text/plain'};
// A stable secure-context loopback origin enables service workers and device storage.
// Only static files are served. Location never passes through HTTP.
export function mapsServer(){
  return createServer(async(req,res)=>{
    const name=req.url==='/'?'index.html':req.url.slice(1);
    const ext=/^[a-zA-Z0-9-]+\.(html|ttf|json|js|css|svg|zip|bin|txt)$/.exec(name)?.[1];
    if(req.method!=='GET'||req.headers.host!==host+':'+port||!ext){
      res.writeHead(404).end();return;
    }
    try{
      const data=await readFile(new URL('../dist/maps/'+name,import.meta.url));
      res.writeHead(200,{'Content-Type':types[ext],'X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff'}).end(data);
    }catch{res.writeHead(404).end();}
  });
}
export function attachMaps({window,WebContentsView,ipcMain,pageURL,runtime}){
  const server=mapsServer();
  let view,front,showing=false,ready=false;
  server.on('error',()=>{ready=false;});
  server.listen(port,host,()=>{ready=true;});
  function hide(){
    if(showing){window.contentView.removeChildView(view);if(!view.webContents.isDestroyed())view.webContents.send('westward:hide');}
    showing=false;
  }
  const unsubscribe=runtime.watchFront(value=>{front=value;if(front!=='livi')hide();});
  function resize(){
    const [width,height]=window.getContentSize();
    view?.setBounds({x:0,y:0,width,height});
  }
  function trusted(e,wc,url){
    return !!wc&&e.sender===wc&&e.senderFrame===wc.mainFrame&&e.senderFrame?.url===url;
  }
  function close(e){if(trusted(e,view?.webContents,origin+'/'))hide();}
  ipcMain.on('westward:close',close);
  ipcMain.handle('westward:location',e=>{
    if(!showing||front!=='livi'||!trusted(e,view?.webContents,origin+'/'))return null;
    const fix=filterLocationStatus(runtime.mapsLocation(),true);
    return fix.status==='current'?{latitude:fix.latitude,longitude:fix.longitude}:null;
  });
  ipcMain.handle('westward:open',async e=>{
    if(!ready||front!=='livi'||!trusted(e,window.webContents,pageURL))throw Error('Maps unavailable');
    if(!view){
      view=new WebContentsView({webPreferences:{preload:fileURLToPath(new URL('./maps-preload.cjs',import.meta.url)),
        partition:'persist:westward',sandbox:true,nodeIntegration:false,contextIsolation:true,webSecurity:true}});
      const wc=view.webContents;
      wc.setWindowOpenHandler(()=>({action:'deny'}));
      for(const event of ['will-navigate','will-frame-navigate','will-redirect'])wc.on(event,e=>e.preventDefault());
      wc.on('render-process-gone',()=>{hide();wc.close();view=null;});
      try{await wc.loadURL(origin+'/');}catch(error){wc.close();view=null;throw error;}
    }
    if(!showing&&front==='livi'&&view){
      resize();window.contentView.addChildView(view);showing=true;view.webContents.focus();
    }
  });
  window.on('resize',resize);
  window.once('closed',()=>{
    unsubscribe();server.close();view?.webContents.close();
    ipcMain.removeHandler('westward:open');ipcMain.removeHandler('westward:location');
    ipcMain.off('westward:close',close);
  });
}

import {app,BrowserWindow,WebContentsView,ipcMain} from 'electron'
import {attachMaps} from '../../electron/maps-host.mjs'
import {headunitWindowOptions} from '../../electron/host.mjs'
import {setTimeout as wait} from 'node:timers/promises'
import assert from 'node:assert/strict'
app.whenReady().then(async()=>{
try {
const window=new BrowserWindow({...headunitWindowOptions(),show:false})
const pageURL=new URL('../../dist/production.html',import.meta.url).href
let front,fix={status:'current',sampledAt:Date.now(),latitude:-31.95,longitude:115.86,freshForMs:9500,fixQuality:'gps',fixMode:'3d'}
attachMaps({window,WebContentsView,ipcMain,pageURL,runtime:{watchFront:cb=>{front=cb;cb('livi');return ()=>{}},mapsLocation:()=>fix}})
await window.loadURL(pageURL)
await wait(300)
await window.webContents.executeJavaScript('window.headunit.openMaps()')
const [view]=window.contentView.children
const js=code=>view.webContents.executeJavaScript(code)
assert.equal(await js('document.title'),'Westward Maps')
assert.equal(await js('typeof window.headunit'),'undefined')
assert.equal(await js('(async()=> (await getFix())[0])()'),-31.95)
fix.status='stale'
assert.equal(await js('getFix().then(()=>false,()=>true)'),true)
assert.ok(await js(`atlas().then(({index})=>
 index.groups.some(g=>g.n==='Holland Track'&&g.files.length)&&
 index.collectionVersion===1&&index.groups.some(g=>g.mapped?.source==='NR'))`))
assert.ok(await js("runRoads({from:[-31.9523,115.8613],dest:[-35.025,117.884]}).then(r=>r.distance>380000&&r.distance<460000)"))
assert.equal(await js('directoryReady'),true)
assert.ok(await js('catalogue.tracks.length>=100'))
assert.ok(await js('tracks().then(()=>document.querySelectorAll(".discover strong").length>0)'))
front('camera');assert.equal(window.contentView.children.length,0)
front('livi');await window.webContents.executeJavaScript('window.headunit.openMaps()')
await js('window.westwardHost.close()');await wait(100);assert.equal(window.contentView.children.length,0)
console.log('PASS Westward Electron integration')
window.close();app.exit(0)
}catch(e){console.error(e);app.exit(1)}
})

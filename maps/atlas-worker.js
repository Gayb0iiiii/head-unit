// Keep inflation and geometry checks off the map's UI thread.
importScripts('./fflate.js','./atlas-format.js')
onmessage=({data:{bytes,verify}})=>{
 try{
  if(verify){
   const groups=validatePack(bytes)
   postMessage({groups,bytes},[bytes.buffer])
  }else{
   const files=fflate.unzipSync(bytes)
   postMessage({files},[...new Set(Object.values(files).map(file=>file.buffer))])
  }
 }catch{
  postMessage({error:'Invalid WA atlas'})
 }
}

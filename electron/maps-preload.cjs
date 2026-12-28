'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('westwardHost',Object.freeze({
  onHide:callback=>{ipcRenderer.on('westward:hide',()=>callback());},
  close:()=>ipcRenderer.send('westward:close'),
  location:()=>ipcRenderer.invoke('westward:location')
}));

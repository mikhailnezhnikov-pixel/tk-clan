'use strict';
importScripts('tesseract-core-lstm.js');
self.onmessage=async({data})=>{
 try{
  const [mod,model]=await Promise.all([
    TesseractCore({print:()=>{},printErr:()=>{}}),
    fetch('rus.traineddata',{credentials:'omit'}).then(r=>{if(!r.ok)throw Error();return r.arrayBuffer()})
  ]);
  mod.FS.writeFile('rus.traineddata',new Uint8Array(model));
  const api=new mod.TessBaseAPI();
  if(api.Init(null,'rus',1) !== 0)throw Error();
  mod.FS.writeFile('/input',new Uint8Array(data));
  if(api.SetImageFile(1,0)===1)throw Error();
  api.SetSourceResolution(260);
  api.SetVariable('tessedit_pageseg_mode','6');
  self.postMessage(api.GetUTF8Text());
 }catch{self.postMessage(null)}
 self.close();
};

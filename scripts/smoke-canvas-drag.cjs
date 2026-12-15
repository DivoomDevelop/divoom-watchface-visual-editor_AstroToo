const {app,BrowserWindow}=require("electron");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
app.setPath("userData",fs.mkdtempSync(path.join(os.tmpdir(),"astro-drag-")));
app.disableHardwareAcceleration();
app.on("window-all-closed",()=>{});
app.whenReady().then(async()=>{
  const {createServer}=await import("vite");
  const server=await createServer({server:{hmr:false,watch:{ignored:["**/out-desktop/**"]},host:"127.0.0.1",port:0,open:false}});
  await server.listen();
  const origin="http://127.0.0.1:"+server.httpServer.address().port;
  const win=new BrowserWindow({show:false,width:1600,height:1100,webPreferences:{backgroundThrottling:false}});
  const web=win.webContents;
  web.session.webRequest.onBeforeRequest({urls:["http://*/*","https://*/*"]},(d,cb)=>cb({cancel:!d.url.startsWith(origin+"/")||d.url.includes("/divoom-")}));
  const js=code=>web.executeJavaScript(code);
  const pause=n=>new Promise(r=>setTimeout(r,n));
  try{
    await win.loadURL(origin);
    await js(`(async()=>{
      const q=s=>document.querySelector(s);
      async function wait(fn){for(let i=0;i<200;i++){if(fn())return;await new Promise(r=>setTimeout(r,50))}throw Error("timeout")}
      await wait(()=>q("#local-watchface-list .local-watch-row-main"));
      q("#btn-new-watchface").click();
      await wait(()=>q("#local-save-named-dialog").open);
      q("#local-save-named-input").value="Drag QA";q("#local-save-named-submit").click();
      await wait(()=>q(".disp-picker-category")&&!q("#local-save-named-dialog").open);
      const categories=Array.from(q(".disp-picker-category").options,o=>o.value);
      if(categories.slice(-3).join(",")!=="disp.cat.text,disp.cat.album,tf.components")throw Error("category order");
      window.readBox=()=>["x","y","w","h"].map(k=>Number(q('input[data-key="'+k+'"]').value));
      window.setField=(s,v,evt="change")=>{const el=q(s);el.value=v;el.dispatchEvent(new Event(evt,{bubbles:true}))};
      setField("#input-zoom","50","input");
    })()`);
    async function drag(fx,fy,dx,dy,expected){
      await pause(120);
      const [x,y,w,h]=await js("readBox()");
      const [left,top,sx,sy]=await js(`(()=>{const c=document.querySelector("#watchface-canvas"),r=c.getBoundingClientRect();return [r.left+c.clientLeft,r.top+c.clientTop,c.clientWidth/480,c.clientHeight/480]})()`);
      const p={x:Math.round(left+(x+w*fx)*sx),y:Math.round(top+(y+h*fy)*sy)};
      const end={x:p.x+Math.round(dx*sx),y:p.y+Math.round(dy*sy)};
      web.sendInputEvent({type:"mouseMove",...p});
      web.sendInputEvent({type:"mouseDown",...p,button:"left",clickCount:1});
      await pause(60);
      web.sendInputEvent({type:"mouseMove",...end,modifiers:["leftButtonDown"]});
      web.sendInputEvent({type:"mouseUp",...end,button:"left",clickCount:1});
      await pause(120);
      const actual=await js("readBox()");
      console.log(actual);
      if(actual.some((n,i)=>Math.abs(n-expected[i])>1))throw Error("expected "+expected);
    }
    await drag(.5,.5,40,20,[100,200,360,120]);
    await drag(1,1,-100,60,[100,200,260,180]);
    await drag(0,.5,-40,40,[60,200,300,180]);
    await drag(.5,0,20,-20,[60,180,300,200]);
    await drag(1,.5,220,0,[60,180,420,200]);
    await pause(1200);
    const saved=await js(`import("/src/editor/localWatchfacesStore.js").then(m=>m.listWatchfaces().find(r=>r.name==="Drag QA").config.ItemList[0])`);
    const actual=await js("readBox()");
    if(["x","y","w","h"].some((key,i)=>saved[key]!==actual[i]))throw Error("save failed");
    await js('window.originalFetch=window.fetch; window.fetch=async (u,o)=>String(u).includes("/divoom-") ? Response.json({ReturnCode:0,GroupList:[{ID:1009,Name:"test"}],ClockList:[]}) : originalFetch(u,o);true');
    await js('setField(".disp-picker-category","disp.cat.text");setField(".disp-picker-item","49");setField(".tf-settings textarea","Hello AstroToo")');
    if(!await js('document.querySelector(".tf-settings textarea").value==="Hello AstroToo"')) throw Error("text");
    await js('setField(".disp-picker-category","disp.cat.album");setField(".disp-picker-item","234")');
    if(!await js('document.querySelector(".tf-settings select")!==null')) throw Error("album");
    await js('setField(".disp-picker-category","tf.components")');
    await drag(.5,.5,-60,20,[0,200,420,200]);
    if(!await js('document.querySelector(".tf-component-category") && ["w","h"].every(k=>document.querySelector("input[data-key="+k+"]").disabled)')) throw Error("fixed size");
    // Prefer the smaller hit until a layer is explicitly selected in the list.
    await js(`document.querySelector("#btn-add-item").click();
      for(const [key,value] of Object.entries({x:0,y:0,w:460,h:460}))
        setField('input[data-key="'+key+'"]',value,"input");`);
    await drag(.5,.5,0,0,[0,200,420,200]);
    await js('document.querySelector("#item-list li:last-child").click()');
    await drag(.5,.5,0,0,[0,0,460,460]);
    await drag(.5,.5,20,20,[20,20,460,460]);
    await drag(.5,.5,-20,-20,[0,0,460,460]);
    await js('document.querySelector("#item-list li:first-child").click()');
    await drag(.5,.5,20,20,[20,220,420,200]);
    await drag(.5,.5,-20,-20,[0,200,420,200]);
    await drag(.5,-.5,0,0,[0,0,460,460]);
    await js('document.querySelector("#btn-del-item").click()');
    async function checkAppTransport(){
      const q = s=>document.querySelector(s);
      const messages=[], packets=[], requests=[];
      const wait=async (fn,what)=>{
        for(let i=0;i<240;i++){if(fn())return;await new Promise(r=>setTimeout(r,50));}
        throw Error(what+" "+JSON.stringify({messages,requests,status:q(".tf-settings")?.innerText,issues:q(".tf-errors")?.innerText}));
      };
      window.alert=m=>messages.push(m);
      const image=document.createElement("canvas");
      image.width=image.height=32;
      image.getContext("2d").fillRect(0,0,32,32);
      const png=await new Promise(resolve=>image.toBlob(resolve));
      const fetchLocal=window.originalFetch;
      window.fetch=async (url,init={})=>{
        if(!String(url).includes("/divoom-"))return fetchLocal(url,init);
        const respond=obj=>Response.json({ReturnCode:0,...obj});
        if(String(url).includes("/divoom-cdn-proxy/"))return new Response(png);
        if(String(url).includes("ReturnSameLANDevice"))return respond({DeviceList:[
          {DeviceId:123456,DeviceName:"QA",Hardware:530,DevicePrivateIP:"192.0.2.1"}]});
        if(init.body instanceof Uint8Array){
          const raw=new TextDecoder().decode(init.body);
          const json=JSON.parse(raw.split("\r\n\r\n")[1].split("\r\n--")[0]);
          packets.push(json);
          return respond({ClockId:61234});
        }
        const data=JSON.parse(init.body||"{}");
        const cmd=data.Command||String(url).split("/").pop();
        requests.push(cmd);
        if(cmd==="GetAppModuleListForDevice"){
          if(JSON.stringify(data)!=='{"DeviceId":123456}') throw Error("module envelope");
          return respond({GroupList:[{ID:1009,Name:"test"},{ID:1013,Name:"HUD"}]});
        }
        if(cmd==="Channel/GetSubClockList" && data.ClockType===1013)
          return respond({ClockList:[{ClockId:1832,ClockName:"A股",ImagePixelId:"icon.png",ClockType:0,Width:0,Height:0}]});
        if(cmd==="Device/GetClockInfoV3" && data.ClockId===1832)
          return respond({DeviceImageUrl:"",ItemList:[{disp:16,x:284,y:3,w:90,h:22},{disp:495,x:380,y:11,w:12,h:8}]});
        if(cmd==="Channel/GetSubClockList"||cmd==="Channel/StoreClockGetList")
          return respond({ClockList:[1,2].map(n=>({ClockId:n,ClockName:"Test "+n,ImagePixelId:"icon.png",ClockType:data.ClockType||1100,Width:370,Height:200}))});
        if(cmd==="Device/GetClockInfoV3")return respond({DeviceImageUrl:"",ItemList:[]});
        if(cmd==="Device/GetLanCapabilities")return respond({SupportsClockAppConfig:1,MaxClockComponents:20});
        if(cmd==="Device/GetLocalFontList")return respond({FontList:[{ID:126,Name:"Tahoma",Type:1}]});
        if(cmd==="Device/GetLocalClockInfo")return respond({...packets[0],ClockId:61234,AppList:[{...packets[0].AppList[0],AppID:71}]});
        return respond({ClockList:[]});
      };
      q("#btn-refresh-lan-devices").click();
      await wait(()=>q('#select-lan-device option[value="123456"]'),"device");
      setField("#select-lan-device","123456");
      const choose=async kind=>{
        setField(".disp-picker-category","disp.cat.text");
        setField(".disp-picker-item","49");
        if(kind==="text"){setField(".tf-settings textarea","Hello AstroToo");return;}
        setField(".disp-picker-category",kind==="component"?"tf.components":"disp.cat.album");
        if(kind==="album")setField(".disp-picker-item","234");
        await wait(()=>q(".tf-cards button:nth-child(2)"),kind);
        q(".tf-cards button:nth-child(2)").click();
      };
      await choose("component");
      if(readBox()[2]!==370 || readBox()[3]!==200)throw Error("wrong window");
      await wait(()=>q('.tf-component-category option[value="1013"]'),"HUD category");
      setField(".tf-component-category","1013");
      await wait(()=>q(".tf-cards b")?.textContent==="A股","transparent component");
      q(".tf-cards button").click();
      if(readBox()[2]!==392 || readBox()[3]!==25)throw Error("missing layer dimensions");
      await wait(()=>q('.tf-component-category option[value="1009"]'),"return to fixed category");
      setField(".tf-component-category","1009");
      await wait(()=>q(".tf-cards button:nth-child(2)"),"cached fixed components");
      q(".tf-cards button:nth-child(2)").click();
      q("#btn-add-item").click();
      await choose("album");
      q("#btn-add-item").click();
      await choose("text");
      const send=q("#btn-lan-create-on-device");
      await wait(()=>!send.disabled,"create enabled");
      send.click();
      await wait(()=>q("#lan-create-dialog").open,"dialog");
      q("#lan-create-submit").click();
      await wait(()=>packets.length && messages.length,"create");
      const first=packets[0],app=first.AppList[0];
      if(first.Command!=="Device/CreateLocalClock" || first.AppNum!==1 || app.AppID!==0 ||
        first.ItemList[0].item_id!=="SubClockId_1" || app.ItemList.length!==3 ||
        !["SubClockId_1","PhotoAlbumId","UserMessage"].every((key,i)=>app.ItemList.find(r=>r.ItemId===key)?.ItemValue===(i===2?"Hello AstroToo":"2")))
        throw Error("bad creation "+JSON.stringify(app));
      setField(".tf-settings textarea","Updated");
      await wait(()=>!send.disabled,"update enabled");
      send.click();
      await wait(()=>packets.length===2,"update");
      const update=packets[1];
      if(update.Command!=="Device/PatchLocalClockInfo" || update.AppList?.[0]?.AppID!==71 ||
        !update.AppList[0].Config.includes("UserMessage=Updated"))throw Error("bad update");
      return packets.map(p=>p.Command+" "+p.AppList[0].ItemList.length);
    }
    console.log(await js("("+checkAppTransport.toString()+")().catch(e=>{throw Error(String(e))})"));
    console.log("PASS");
  }finally{win.destroy();await server.close();}
}).then(()=>app.exit(0)).catch(e=>{console.error(e);app.exit(1)});

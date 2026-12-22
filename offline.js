// Saves the published game on the device, so it opens without a connection.
// The page fetches the files a few at a time and resumes on the next visit.
// sw.js holds the list for its own version and serves the saved copies.
(()=>{
  if(!('serviceWorker' in navigator)||!('caches' in self))return
  const pill=document.createElement('div')
  pill.setAttribute('role','status')
  pill.style.cssText='position:fixed;z-index:99;left:50%;top:max(env(safe-area-inset-top),6px);transform:translateX(-50%);padding:4px 11px;border-radius:20px;background:#0b1014c9;color:#eef4f5;font:500 11px/1.4 system-ui,sans-serif;pointer-events:none;white-space:nowrap'
  const say=(text,gone)=>{
    pill.textContent=text
    if(!pill.isConnected)document.body.append(pill)
    clearTimeout(say.timer)
    if(gone)say.timer=setTimeout(()=>pill.remove(),gone)
  }
  const ask=worker=>new Promise(done=>{
    const line=new MessageChannel()
    line.port1.onmessage=e=>done(e.data)
    worker.postMessage('files',[line.port2])
  })
  async function save(worker){
    const {name,files}=await ask(worker)
    const cache=await caches.open(name)
    const have=new Set((await cache.keys()).map(r=>r.url))
    const total=files.reduce((n,f)=>n+f[1],0)
    const todo=files.filter(([path,size,hash])=>!have.has(new URL(path+'?v='+hash,location.href.split(/[?#]/)[0]).href))
    if(!todo.length)return true
    navigator.storage?.persist?.().catch(()=>{})
    const base=location.href.split(/[?#]/)[0]
    let left=todo.reduce((n,f)=>n+f[1],0),failed=0
    const show=()=>say('Saving for offline '+Math.min(99,Math.floor(100*(1-left/total)))+'%')
    show()
    const next=async()=>{
      for(let f;(f=todo.shift());){
        const [path,size,hash]=f
        let ok=false
        for(let i=0;i<3&&!ok;i++)try{
          const r=await fetch(new URL(path,base),{cache:i?'reload':'default'})
          // Opaque, partial or shortened answers must never be kept.
          if(r.status!==200)throw Error(r.status)
          const body=await r.blob()
          if(body.size!==size)throw Error('size')
          await cache.put(new URL(path+'?v='+hash,base),new Response(body,{headers:{'Content-Type':r.headers.get('Content-Type')||'application/octet-stream','Content-Length':String(size)}}))
          ok=true
        }catch(e){
          if(e.name==='QuotaExceededError'){todo.length=0;break}
          await new Promise(r=>setTimeout(r,1500*(i+1)))
        }
        if(ok){left-=size;show()}else failed++
      }
    }
    await Promise.all([next(),next(),next()])
    if(failed){say('Offline copy not finished. Open the game online again.',6000);return false}
    say('Offline ready',5000)
    return true
  }
  addEventListener('load',async()=>{
    try{
      const reg=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>navigator.serviceWorker.getRegistration())
      if(!reg)return
      const worker=reg.installing||reg.waiting||reg.active
      if(worker.state==='installing')await new Promise(done=>worker.addEventListener('statechange',()=>worker.state!=='installing'&&done()))
      // A finished update takes over on the next visit, never during a drive.
      if(await save(worker)&&reg.waiting)reg.waiting.postMessage('ready')
    }catch(e){console.warn('Offline copy unavailable',e)}
  })
})()

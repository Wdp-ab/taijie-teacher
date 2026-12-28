const icons = __ICON_DATA__;
export function icon(name,size=18) {
  return `<svg class="ui-icon" width="${+size||18}" height="${+size||18}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" fill="none" aria-hidden="true">${icons[name]||icons['circle-help']||icons.info}</svg>`
}
export function esc(value){
  return String(value??'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
}
let timer
export function toast(msg){
  const el=document.getElementById('notice')
  clearTimeout(timer)
  el.textContent=String(msg)
  el.classList.add('visible')
  timer=setTimeout(()=>el.classList.remove('visible'),2800)
}
export async function copy(text,successMsg='已复制'){
  text=String(text)
  let ok=false
  try{await navigator.clipboard.writeText(text);ok=true}catch{}
  if(!ok){
    const el=document.createElement('textarea'), active=document.activeElement
    el.style.cssText='position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01'
    el.value=text
    ;(document.querySelector('dialog[open]')||document.body).append(el)
    el.select()
    try{ok=document.execCommand('copy')}catch{}
    el.remove()
    active?.focus({preventScroll:true})
  }
  if(ok){if(successMsg)toast(successMsg)}
  else {
    const d=document.createElement('dialog')
    d.className='basic-dialog'
    d.innerHTML='<form method="dialog" class="stack"><h2 class="section-title">请手动复制下方内容</h2><textarea rows="8" readonly></textarea><button class="btn">关闭</button></form>'
    d.querySelector('textarea').value=text
    document.body.append(d)
    d.addEventListener('close',()=>d.remove())
    d.showModal()
    d.querySelector('textarea').select()
  }
  return ok
}
export function download(blob,filename){
  const url=URL.createObjectURL(blob)
  const a=document.createElement('a')
  a.href=url;a.download=filename
  document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),60000)
}
export async function svgToPng(svgElement,scale=2,background='#fff'){
  const el=svgElement.cloneNode(true)
  el.setAttribute('xmlns','http://www.w3.org/2000/svg')
  const {width,height}=svgElement.viewBox?.baseVal||{}
  const w=width||svgElement.clientWidth||800,h=height||svgElement.clientHeight||500
  el.setAttribute('width',w);el.setAttribute('height',h)
  if(!el.getAttribute('viewBox'))el.setAttribute('viewBox',`0 0 ${w} ${h}`)
  if(svgElement.isConnected){
    const orig=[svgElement,...svgElement.querySelectorAll('*')]
    ;[el,...el.querySelectorAll('*')].forEach((node,i)=>{
      const cs=getComputedStyle(orig[i])
      for(const k of ['color','font-family','font-size','font-weight','text-anchor','fill','stroke','stroke-width','stroke-linecap','stroke-linejoin','stroke-dasharray','visibility','opacity','fill-opacity','stroke-opacity','dominant-baseline','display']){
        let val=cs.getPropertyValue(k)
        if(val && !val.includes('file://')) node.style?.setProperty(k,val)
      }
    })
  }
  const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(el)],{type:'image/svg+xml;charset=utf-8'}))
  try{
    const img=new Image()
    await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(new Error('图形未能加载'));img.src=url})
    const c=document.createElement('canvas')
    c.width=Math.round(w*scale);c.height=Math.round(h*scale)
    const ctx=c.getContext('2d')
    if(background){ctx.fillStyle=background;ctx.fillRect(0,0,c.width,c.height)}
    ctx.drawImage(img,0,0,c.width,c.height)
    return await new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(new Error('未能创建图片')),'image/png'))
  }finally{URL.revokeObjectURL(url)}
}

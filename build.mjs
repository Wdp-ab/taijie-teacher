import fs from 'node:fs'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const read=p=>fs.readFileSync(p,'utf8').replace(/^\uFEFF/,'')
const dir=fs.readdirSync('src')
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const src=dir.filter(x=>x.endsWith('.js')).map(x=>read('src/'+x)).join('\n')
const icons=createRequire(import.meta.url)('lucide')
const kebab=s=>s.replace(/([a-z0-9])([A-Z])/g,'$1-$2').replace(/([a-zA-Z])(\d)/g,'$1-$2').toLowerCase()
const index=Object.fromEntries(Object.entries(icons).filter(([,v])=>Array.isArray(v)).map(([k,v])=>[kebab(k),v]))
const iconData={}
const possibleNames=new Set([...src.matchAll(/['"`]([a-z0-9-]{1,40})['"`]/g)].map(m=>m[1]))
index['grid-3x3']=icons.Grid3x3
for(const k of possibleNames){
  let paths=index[k]
  if(!paths) continue
  iconData[k]=paths.map(([tag,attrs])=>'<'+tag+' '+Object.entries(attrs).map(([key,val])=>key+'="'+val+'"').join(' ')+'/>').join('')
}
for(const [,name] of src.matchAll(/\bicon\(['"]([^'"]+)['"]/g)) if(!iconData[name]) console.warn('Unknown icon',name)
const katexCss=read('node_modules/katex/dist/katex.min.css').replace(/src:url\(fonts\/([A-Za-z0-9_-]+\.woff2)\)[^}]+/g,(_,file)=>'src:url(data:font/woff2;base64,'+fs.readFileSync('node_modules/katex/dist/fonts/'+file).toString('base64')+') format("woff2")')
const js=await build({
 absWorkingDir:process.cwd(),
 entryPoints:['src/app.js'],bundle:true,platform:'browser',format:'iife',target:['chrome109','firefox115','safari16'],minify:true,legalComments:'inline',
 write:false,define:{__ICON_DATA__: JSON.stringify(iconData)},
})
const styles=['base.css',...dir.filter(x=>x.endsWith('.css')&&x!='base.css')].map(x=>read('src/'+x)).join('\n')
const licenses=['lucide','fflate','jspdf','katex','fast-png','iobuffer','jpeg-exif','@babel/runtime','text-segmentation','utrie','base64-arraybuffer','fflate'].filter((x,i,a)=>i===a.indexOf(x)).map(name=>{
 const folder='node_modules/'+name
 if(!fs.existsSync(folder))return ''
 const filename=fs.readdirSync(folder).find(x=>/^licen[sc]e(\.(md|txt))?$/i.test(x))
 return filename?name+'\n'+read(folder+'/'+filename):''
}).join('\n\n')
const out=`<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#087f76"><meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; worker-src blob:; frame-src blob: data:; connect-src 'none'; object-src 'none';base-uri 'none'">
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(read('src/logo.svg'))}">
<title>台阶教师 · 数理教学工具箱</title>
<style id="katex-css">${katexCss}</style>
<style>${styles}</style></head><body>
<div id="app"></div><div id="notice" role="status" aria-live="polite"></div>
<template id="logo">${read('src/logo.svg')}</template>
<template id="banner">${read('src/banner.svg')}</template>
<template id="licenses">${esc(licenses)}</template>
<script>${js.outputFiles[0].text.replace(/<\/script/ig,'<\\/script')}</script></body></html>`
fs.writeFileSync('台阶教师.html',out)
console.log('台阶教师.html • '+Math.round(Buffer.byteLength(out)/1024)+' KiB • '+Object.keys(iconData).length+' icons' )

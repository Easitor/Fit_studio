const vm=require('vm'),fs=require('fs'),assert=require('assert/strict')
const handlers={},cache=new Map(),deleted=[]
const abs=url=>new URL(url,process.env.TEST_ORIGIN).href
let skipped=0,claimed=0,online=false
const self={addEventListener:(name,fn)=>handlers[name]=fn,skipWaiting:async()=>{skipped++},
  clients:{claim:async()=>{claimed++}},registration:{scope:abs('/'),waiting:null,installing:null}}
const caches={
  open:async key=>{
    assert.equal(key,current)
    return {match:async r=>cache.get(abs(r.url||r)), addAll:async list=>Promise.all(list.map(async req=>{
      const res=await fetch(req)
      assert.equal(res.status,200)
      cache.set(req.url,await res.arrayBuffer())
    }))}
  },
  keys:async()=>[...older,current,'other'],
  delete:k=>deleted.push(k)
}
class LocalRequest extends Request{constructor(url,o){super(abs(url),o)}}
const current=vm.runInNewContext(fs.readFileSync('sw.js','utf8')+'\nCACHE',{
  self,caches,URL,Request:LocalRequest,location:{origin:abs('/').slice(0,-1)},
  fetch:async()=>{if(online)return 'network page';throw Error('offline')}
})
const version=Number(current.match(/^fitstudio-v(\d+)$/)[1])
const older=Array.from({length:4},(_,i)=>'fitstudio-v'+(version-4+i))
module.exports = (async()=>{
let x;const e={waitUntil:p=>x=p,respondWith:p=>x=p}
handlers.install(e);await x;assert.equal(skipped,0);assert.deepEqual(deleted,[])
handlers.message({...e,data:{type:'unknown'}});assert.equal(skipped,0)
handlers.message({...e,data:{type:'SKIP_WAITING'}});await x;assert.equal(skipped,1)
handlers.activate(e);await x;assert.deepEqual(deleted,older);assert.equal(claimed,1)
const nav={...e,request:{url:abs('/'),method:'GET',mode:'navigate'}}
online=true;self.registration.waiting={};handlers.fetch(nav);assert.equal(await x,cache.get(abs('/index.html')))
self.registration.waiting=null;handlers.fetch(nav);assert.equal(await x,'network page');online=false
for(const url of cache.keys()){handlers.fetch({...e,request:{url,method:'GET',mode:url===abs('/')?'navigate':'cors'}});assert((await x).byteLength>0)}
handlers.fetch({...e,request:{url:abs('/icons/plank.jpg?v='+ (version-1)),method:'GET'}})
assert.equal(await x,cache.get(abs('/icons/plank.jpg?v='+version)))
handlers.fetch({...e,request:{url:abs('/js/app.js?v='+ (version-1)),method:'GET'}});await assert.rejects(x,/offline/)
x=null;handlers.fetch({...e,request:{url:abs('/api/ping'),method:'GET'}});assert.equal(x,null)
console.log('PASS simulated SW offline cache, waiting activation, version isolation and API bypass:',cache.size)
})()

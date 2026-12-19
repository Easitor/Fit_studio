const vm=require('vm'),fs=require('fs'),assert=require('assert/strict')
const handlers={},cache=new Map(),deleted=[]
const abs=url=>new URL(url,process.env.TEST_ORIGIN).href
const self={addEventListener:(name,fn)=>handlers[name]=fn,skipWaiting(){},clients:{claim(){}}}
const caches={
  open:async key=>{
    assert.equal(key,current)
    return {addAll:async list=>Promise.all(list.map(async req=>{
      const res=await fetch(req)
      assert.equal(res.status,200)
      cache.set(req.url,await res.arrayBuffer())
    }))}
  },
  match:async r=>cache.get(abs(r.url||r)),
  keys:async()=>[...older,current,'other'],
  delete:k=>deleted.push(k)
}
class LocalRequest extends Request{constructor(url,o){super(abs(url),o)}}
const current=vm.runInNewContext(fs.readFileSync('sw.js','utf8')+'\nCACHE',{
  self,caches,URL,Request:LocalRequest,location:{origin:abs('/').slice(0,-1)},fetch:async()=>{throw Error('offline')}
})
const version=Number(current.match(/^fitstudio-v(\d+)$/)[1])
const older=Array.from({length:4},(_,i)=>'fitstudio-v'+(version-4+i))
module.exports = (async()=>{
let x;const e={waitUntil:p=>x=p,respondWith:p=>x=p}
handlers.install(e);await x;handlers.activate(e);await x;assert.deepEqual(deleted,older)
for(const url of cache.keys()){handlers.fetch({...e,request:{url,method:'GET',mode:url===abs('/')?'navigate':'cors'}});assert((await x).byteLength>0)}
x=null;handlers.fetch({...e,request:{url:abs('/api/ping'),method:'GET'}});assert.equal(x,null)
console.log('PASS simulated SW offline cache, activation and API bypass:',cache.size)
})()

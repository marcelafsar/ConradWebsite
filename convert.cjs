const fs=require("fs")
require("occt-import-js")().then(oc=>{
let r=oc.ReadStepFile(fs.readFileSync("source/corrosion-logger-lab-station.step"),{linearDeflectionType:"absolute_value",linearDeflection:0.09,angularDeflection:0.28})
console.log(r.meshes.length,JSON.stringify(r.root).slice(0,300))
let buf=[],meta=r.meshes.map((m,i)=>{
let a=m.attributes.position.array,b=[0,1,2].map(j=>a.filter((_,k)=>k%3==j)).map(x=>[Math.min(...x),Math.max(...x)].map(Math.round))
console.log(i,m.name,b.flat().join(','),m.color?.map(x=>x.toFixed(1)).join(''))
for(let v of [new Float32Array(a),new Float32Array(m.attributes.normal.array),new Uint32Array(m.index.array)])buf.push(Buffer.from(v.buffer))
return [a.length,m.index.array.length]})
fs.writeFileSync("public/station.dat",require("node:zlib").gzipSync(Buffer.concat(buf),{level:9}))
fs.writeFileSync("parts.json",JSON.stringify(meta))
})


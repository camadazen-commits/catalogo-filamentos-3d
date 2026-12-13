import {validateCustomization as v} from "./validate-customization.mjs";
import assert from "node:assert/strict";
const rev="12345678-1234-1234-1234-123456789abc";
const z={id:"a",label:"Base",fixed:false,group:null,originalId:1,allowedIds:[1,2],allowedMaterials:["PETG"]};
const p={print_id:1,active:true,mode:"custom",revision:rev,public_config:{zones:[z]}};
const f=[{id:1,material:"PETG",color_name:"Branco",brand:"B",available:true},{id:2,material:"PETG",color_name:"Preto",brand:"B",available:true}];
const input={revision:rev,choices:[{zoneId:"a",filamentId:2}]};
assert.equal(v(input,p,f,1)[0].color,"Preto");
assert.equal(v({...input,choices:[]},p,f,1)[0].filamentId,1);
for(const [i,pub,cat] of [[input,{...p,active:false},f],[input,{...p,mode:"view"},f],[input,{...p,public_config:{zones:[{...z,fixed:true}]}},f],[input,p,[f[0],{...f[1],available:false}]],[{...input,choices:[...input.choices,...input.choices]},p,f],[{...input,choices:[{zoneId:"x",filamentId:2}]},p,f],[input,{...p,public_config:{zones:[{...z,group:"g"},{...z,id:"b",group:"g"}]}},f]])assert.throws(()=>v(i,pub,cat,1));


assert.throws(()=>v(input,p,f,2));
assert.throws(()=>v({...input,revision:"22345678-1234-1234-1234-123456789abc"},p,f,1));
assert.throws(()=>v({...input,extra:true},p,f,1));
assert.throws(()=>v(input,p,[f[0],{...f[1],material:"PLA"}],1));
assert.throws(()=>v(input,{...p,public_config:{zones:[{...z,allowedIds:[1]}]}},f,1));
assert.throws(()=>v({...input,choices:[{zoneId:"a",filamentId:"2"}]},p,f,1));
assert.throws(()=>v(input,p,[f[0]],1));
assert.throws(()=>v(input,{...p,public_config:{zones:[z,z]}},f,1));
console.log("17 assertions passed");

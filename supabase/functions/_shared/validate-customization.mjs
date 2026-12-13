// Pure validation module. No database, logging or storage operations.
const id = v => typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v);
const fid = v => typeof v === "number" && Number.isSafeInteger(v) && v > 0;
const uuid = v => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const exact = (v, keys) => v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === keys.length && keys.every(k=>Object.hasOwn(v,k));
const fail = () => { throw new Error("Personalização inválida ou desatualizada."); };
// publication and catalog MUST be obtained from trusted server queries.
// zones: {id,label,fixed,group,originalId,allowedIds,allowedMaterials}
// catalog: {id,material,color_name,brand,available}
export function validateCustomization(input, publication, catalog, printId) {
 if (!exact(input,["revision","choices"]) || !uuid(input.revision) || !Array.isArray(input.choices) || input.choices.length>256) fail();
 if (!publication || publication.print_id!==printId || publication.active!==true || publication.mode!=="custom" || publication.revision!==input.revision) fail();
 const zones=publication.public_config?.zones;
 if (!Array.isArray(zones)||!zones.length||zones.length>256||!Array.isArray(catalog)) fail();
 const byZone=new Map(), byFilament=new Map(), choices=new Map(), groups=new Map();
 for(const f of catalog){if(!fid(f.id)||byFilament.has(f.id))fail();byFilament.set(f.id,f);}
 for(const z of zones){
  if(!id(z.id)||byZone.has(z.id)||typeof z.label!=="string"||!z.label.trim()||z.label.length>120||typeof z.fixed!=="boolean"||!(z.group===null||id(z.group))||!fid(z.originalId)||!Array.isArray(z.allowedIds)||!z.allowedIds.every(fid)||!Array.isArray(z.allowedMaterials)||!z.allowedMaterials.every(m=>typeof m==="string"))fail();
  byZone.set(z.id,z);
 }
 for(const c of input.choices){
  if(!exact(c,["zoneId","filamentId"])||!byZone.has(c.zoneId)||!fid(c.filamentId)||choices.has(c.zoneId))fail();
  choices.set(c.zoneId,c.filamentId);
 }
 const result=[];
 for(const z of zones){
  const selected=choices.get(z.id)??z.originalId;
  const f=byFilament.get(selected);
  if(!f||f.available!==true||typeof f.material!=="string"||typeof f.color_name!=="string"||typeof f.brand!=="string")fail();
  if(selected!==z.originalId&&(z.fixed||!z.allowedIds.includes(selected)||!z.allowedMaterials.includes(f.material)))fail();
  if(z.group!==null){if(groups.has(z.group)&&groups.get(z.group)!==selected)fail();groups.set(z.group,selected);}
  result.push({zoneId:z.id,label:z.label,filamentId:selected,material:f.material,color:f.color_name,brand:f.brand});
 }
 return result;
}

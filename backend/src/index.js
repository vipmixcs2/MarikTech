import {reconcile} from "./tailscale.js";
const json=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
const err=(s,n=400)=>json({error:s},n);
const now=()=>Date.now();
const accessActive=d=>!d.blocked&&(d.expires_at===-1||Number(d.expires_at)>now());
const accessState=d=>({accessActive:accessActive(d),accessMode:d.expires_at===-1?"unlimited":"timed",expiresAt:d.expires_at,blocked:!!d.blocked});
const random=()=>{const b=new Uint8Array(32);crypto.getRandomValues(b);return Array.from(b,x=>x.toString(16).padStart(2,"0")).join("");};
async function hash(s){const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");}
async function sameSecret(a,b){if(typeof a!=="string"||typeof b!=="string"||!a||!b)return false;const x=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(a));const y=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(b));const p=new Uint8Array(x),q=new Uint8Array(y);let diff=0;for(let i=0;i<p.length;i++)diff|=p[i]^q[i];return diff===0;}
function bearer(r){const h=r.headers.get("Authorization")||"";return h.startsWith("Bearer ")?h.slice(7):"";}
async function body(r){try{return await r.json();}catch{return {};}}
export default {async scheduled(event,e,ctx){ctx.waitUntil(reconcile(e.DB,e));},async fetch(r,e){
 try{
 const u=new URL(r.url), p=u.pathname, token=bearer(r);
 if(p==="/health"&&r.method==="GET")return json({ok:true});
 if(p==="/enroll"&&r.method==="POST"){
  const b=await body(r);if(!(await sameSecret(b.code,e.ENROLL_CODE)))return err("Invalid enrollment code",403);
  const name=String(b.name||"").trim().slice(0,80);if(!name)return err("Device name required");
  const id=crypto.randomUUID(),secret=random();await e.DB.prepare("INSERT INTO devices(id,name,token_hash,created_at) VALUES(?,?,?,?)").bind(id,name,await hash(secret),now()).run();return json({id,token:secret},201);
 }
 const admin=await sameSecret(token,e.ADMIN_TOKEN);
 const device=token?await e.DB.prepare("SELECT * FROM devices WHERE token_hash=?").bind(await hash(token)).first():null;
 if(p==="/devices"&&r.method==="GET"){
  if(!admin)return err("Unauthorized",401);
  const {results}=await e.DB.prepare("SELECT id,name,blocked,last_seen,vpn_state,expires_at,created_at,tailscale_id,tailscale_synced FROM devices ORDER BY created_at DESC").all();
  return json({devices:results.map(d=>({...d,online:!!d.last_seen&&now()-d.last_seen<90000}))});
 }
 if(p==="/requests"&&r.method==="GET"){
  if(!admin)return err("Unauthorized",401);
  const {results}=await e.DB.prepare("SELECT r.id,r.created_at,d.id AS device_id,d.name,d.blocked FROM connection_requests r JOIN devices d ON d.id=r.device_id ORDER BY r.created_at DESC LIMIT 50").all();
  return json({requests:results});
 }
 const bind=p.match(/^\/devices\/([a-f0-9-]+)\/tailscale$/);
 if(bind&&r.method==="POST"){
  if(!admin)return err("Unauthorized",401);
  const b=await body(r),id=String(b.tailscaleId||"");
  if(!/^[A-Za-z0-9_-]{1,128}$/.test(id))return err("Invalid Tailscale ID");
  const target=await e.DB.prepare("SELECT id,tailscale_id FROM devices WHERE id=?").bind(bind[1]).first();
  if(!target)return err("Not found",404);
  if(target.tailscale_id&&target.tailscale_id!==id)return err("Existing binding cannot be replaced automatically",409);
  const occupied=await e.DB.prepare("SELECT id FROM devices WHERE tailscale_id=? AND id!=?").bind(id,bind[1]).first();
  if(occupied)return err("Tailscale device already bound",409);
  const binding=await e.DB.prepare("UPDATE devices SET tailscale_id=?,tailscale_synced=NULL WHERE id=? AND tailscale_id IS NULL").bind(id,bind[1]).run();
  if(binding.meta.changes!==1)return err("Binding changed; refresh and retry",409);
  await reconcile(e.DB,e);return json({accepted:true},202);
 }
 if(admin&&r.method==="GET"){
  const history=p.match(/^\/devices\/([a-f0-9-]+)\/commands$/);
  if(history){const {results}=await e.DB.prepare("SELECT id,kind,payload,created_at,delivered_at,acknowledged_at,result FROM commands WHERE device_id=? ORDER BY created_at DESC LIMIT 50").bind(history[1]).all();return json({commands:results});}
 }
 const m=p.match(/^\/devices\/([a-f0-9-]+)\/commands$/);
 if(m&&r.method==="POST"){
  if(!admin)return err("Unauthorized",401);const d=await e.DB.prepare("SELECT id FROM devices WHERE id=?").bind(m[1]).first();if(!d)return err("Not found",404);
  const b=await body(r),kind=b.kind;
  if(!["message","disconnect","block","unblock","extend","unlimited","set_timed"].includes(kind))return err("Unsupported command");
  if(["unlimited","set_timed","extend"].includes(kind)){const minutes=Number(b.minutes);if(kind!=="unlimited"&&(!Number.isInteger(minutes)||minutes<1||minutes>43200))return err("Invalid minutes");}
  let payload=null;
  if(kind==="message"){payload=String(b.text||"").trim().slice(0,300);if(!payload)return err("Message required");}
  if(kind==="extend"){const minutes=Number(b.minutes);if(!Number.isInteger(minutes)||minutes<1||minutes>43200)return err("Invalid minutes");const row=await e.DB.prepare("SELECT expires_at FROM devices WHERE id=?").bind(m[1]).first();payload=String(Math.max(now(),row.expires_at||0)+minutes*60000);}
  if(kind==="unlimited")payload="-1";if(kind==="set_timed")payload=String(now()+Number(b.minutes)*60000);
  const id=crypto.randomUUID();const statements=[e.DB.prepare("INSERT INTO commands(id,device_id,kind,payload,created_at) VALUES(?,?,?,?,?)").bind(id,m[1],kind,payload,now())];
  if(kind==="disconnect")statements.push(e.DB.prepare("UPDATE devices SET expires_at=0,tailscale_synced=NULL WHERE id=?").bind(m[1]));
  if(kind==="block"||kind==="unblock")statements.push(e.DB.prepare("UPDATE devices SET blocked=?,tailscale_synced=NULL WHERE id=?").bind(kind==="block"?1:0,m[1]));
  if(kind==="unlimited"||kind==="set_timed")statements.push(e.DB.prepare("UPDATE devices SET expires_at=?,tailscale_synced=NULL WHERE id=?").bind(Number(payload),m[1]));
  if(kind==="extend")statements.push(e.DB.prepare("UPDATE devices SET expires_at=CASE WHEN expires_at=-1 THEN -1 ELSE MAX(?,COALESCE(expires_at,0),?) + ? END,tailscale_synced=NULL WHERE id=?").bind(now(),now(),Number(b.minutes)*60000,m[1]));

  await e.DB.batch(statements);await reconcile(e.DB,e);return json({id,accepted:true},202);
 }
 if(!device)return err("Unauthorized",401);
 if(p==="/request"&&r.method==="POST"){
  if(device.blocked)return err("Device blocked",403);
  if(accessActive(device))return json({error:"Access already active",...accessState(device)},409);
  const recent=await e.DB.prepare("SELECT created_at FROM connection_requests WHERE device_id=? ORDER BY created_at DESC LIMIT 1").bind(device.id).first();
  if(recent&&now()-recent.created_at<30000)return err("Please wait before sending another request",429);
  const id=crypto.randomUUID();await e.DB.batch([e.DB.prepare("INSERT INTO connection_requests(id,device_id,created_at) VALUES(?,?,?)").bind(id,device.id,now()),e.DB.prepare("UPDATE devices SET last_seen=? WHERE id=?").bind(now(),device.id)]);
  return json({id,accepted:true},202);
 }
 if(p==="/access"&&r.method==="GET")return json(accessState(device));
 if(p==="/heartbeat"&&r.method==="POST"){
  const b=await body(r),state=["connected","disconnected","unknown"].includes(b.vpnState)?b.vpnState:"unknown";
  await e.DB.prepare("UPDATE devices SET last_seen=?,vpn_state=? WHERE id=?").bind(now(),state,device.id).run();
  return json(accessState(device));
 }
 if(p==="/commands"&&r.method==="GET"){
  const {results}=await e.DB.prepare("SELECT id,kind,payload,created_at FROM commands WHERE device_id=? AND acknowledged_at IS NULL ORDER BY created_at LIMIT 50").bind(device.id).all();
  if(results.length)await e.DB.prepare("UPDATE commands SET delivered_at=COALESCE(delivered_at,?) WHERE device_id=? AND acknowledged_at IS NULL").bind(now(),device.id).run();
  return json({commands:results,...accessState(device)});
 }
 const ack=p.match(/^\/commands\/([a-f0-9-]+)\/ack$/);
 if(ack&&r.method==="POST"){
  const b=await body(r);if(!["applied","failed","unsupported"].includes(b.result))return err("Invalid result");
  await e.DB.prepare("UPDATE commands SET acknowledged_at=?,result=? WHERE id=? AND device_id=? AND acknowledged_at IS NULL").bind(now(),b.result,ack[1],device.id).run();return json({ok:true});
 }
 return err("Not found",404);
 }catch{return err("Internal error",500);}
}};

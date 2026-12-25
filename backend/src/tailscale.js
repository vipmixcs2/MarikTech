// Tailscale enforcement: server-side only. Never ship credentials in Android.
const base="https://api.tailscale.com/api/v2";
export function active(d,t=Date.now()){return !d.blocked&&(d.expires_at===-1||Number(d.expires_at)>t);}
export async function tailscale(id,authorized,env){
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(id))throw Error("Invalid Tailscale ID");
 if(!env.TAILSCALE_API_TOKEN)throw Error("Tailscale credential missing");
 const token=env.TAILSCALE_API_TOKEN.trim();
 if(!token||!/^[\x21-\x7e]+$/.test(token)||token.includes(":"))throw Error("Invalid Tailscale credential format: use the raw ASCII API token without quotes or labels");
 const auth="Basic "+btoa(token+":");
 const r=await fetch(base+"/device/"+encodeURIComponent(id)+"/authorized",{method:"POST",signal:AbortSignal.timeout(10000),headers:{Authorization:auth,"Content-Type":"application/json"},body:JSON.stringify({authorized})});
 if(!r.ok)throw Error("Tailscale HTTP "+r.status);
 const check=await fetch(base+"/device/"+encodeURIComponent(id),{signal:AbortSignal.timeout(10000),headers:{Authorization:auth}});
 if(!check.ok)throw Error("Tailscale verification HTTP "+check.status);
 const device=await check.json();
 if(typeof device.authorized!=="boolean"||device.authorized!==authorized)throw Error("Tailscale authorization not confirmed");
}
export async function reconcile(db,env){
 const {results}=await db.prepare("SELECT id,blocked,expires_at FROM devices WHERE tailscale_id IS NOT NULL AND (tailscale_synced IS NULL OR tailscale_synced != CASE WHEN blocked=0 AND (expires_at=-1 OR expires_at>?) THEN 1 ELSE 0 END) LIMIT 100").bind(Date.now()).all();
 for(const d of results){const wanted=active(d);const row=await db.prepare("SELECT tailscale_id,blocked,expires_at FROM devices WHERE id=?").bind(d.id).first();if(!row||!row.tailscale_id)continue;
 const lease=crypto.randomUUID(),until=Date.now()+60000;
 const claim=await db.prepare("UPDATE devices SET tailscale_lease=?,tailscale_lease_until=? WHERE id=? AND (tailscale_lease_until IS NULL OR tailscale_lease_until<?)").bind(lease,until,d.id,Date.now()).run();
 if(claim.meta.changes!==1)continue;
 try{
  const fresh=await db.prepare("SELECT tailscale_id,blocked,expires_at FROM devices WHERE id=? AND tailscale_lease=?").bind(d.id,lease).first();
  if(!fresh)continue;
  const desired=active(fresh);
  // Mark unknown before touching the remote device; failed or stale calls must retry.
  const invalidated=await db.prepare("UPDATE devices SET tailscale_synced=NULL WHERE id=? AND tailscale_lease=?").bind(d.id,lease).run();
  if(invalidated.meta.changes!==1)continue;
  await tailscale(fresh.tailscale_id,desired,env);
  await db.prepare("UPDATE devices SET tailscale_synced=? WHERE id=? AND tailscale_lease=? AND tailscale_id=? AND blocked=? AND expires_at IS ?").bind(desired?1:0,d.id,lease,fresh.tailscale_id,fresh.blocked,fresh.expires_at).run();
 }catch(e){console.error("Tailscale reconciliation failed",d.id,e.message);}
 finally{await db.prepare("UPDATE devices SET tailscale_lease=NULL,tailscale_lease_until=NULL WHERE id=? AND tailscale_lease=?").bind(d.id,lease).run();}}
}

// Tailscale enforcement: server-side only. Never ship credentials in Android.
const base="https://api.tailscale.com/api/v2";
export function active(d,t=Date.now()){return !d.blocked&&(d.expires_at===-1||Number(d.expires_at)>t);}
export async function tailscale(id,authorized,env){
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(id))throw Error("Invalid Tailscale ID");
 if(!env.TAILSCALE_API_TOKEN)throw Error("Tailscale credential missing");
 const r=await fetch(base+"/device/"+encodeURIComponent(id)+"/authorized",{method:"POST",headers:{Authorization:"Basic "+btoa(env.TAILSCALE_API_TOKEN+":"),"Content-Type":"application/json"},body:JSON.stringify({authorized})});
 if(!r.ok)throw Error("Tailscale HTTP "+r.status);
}
export async function reconcile(db,env){
 const {results}=await db.prepare("SELECT id,blocked,expires_at FROM devices WHERE tailscale_id IS NOT NULL AND (tailscale_synced IS NULL OR tailscale_synced != CASE WHEN blocked=0 AND (expires_at=-1 OR expires_at>?) THEN 1 ELSE 0 END) LIMIT 100").bind(Date.now()).all();
 for(const d of results){const wanted=active(d);const row=await db.prepare("SELECT tailscale_id,blocked,expires_at FROM devices WHERE id=?").bind(d.id).first();if(!row||!row.tailscale_id)continue;const currentWanted=active(row);try{await tailscale(row.tailscale_id,currentWanted,env);await db.prepare("UPDATE devices SET tailscale_synced=? WHERE id=? AND blocked=? AND expires_at IS ?").bind(currentWanted?1:0,d.id,row.blocked,row.expires_at).run();}catch(e){console.error("Tailscale reconciliation failed",d.id,e.message);}}
}

import {scrypt,randomBytes,createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {Buffer} from 'node:buffer';
const ROLES=new Set(['ADMIN_TOTAL','OPERADOR_MESA']);
const STATES=new Set(['Pendiente','Modificado','Conflicto','Realizado','Validado','Anulado','Facturado']);
const ORIGIN='https://lebenar.com.ar', BASE='/api/portal/', COOKIE='__Host-lebenar_session', TTL=1800;
const hash=x=>createHash('sha256').update(x).digest('hex');
const now=()=>Math.floor(Date.now()/1000);
const response=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',...extra}});
const err=(message,status)=>response({error:message},status);
const cookie=(v,age)=>COOKIE+'='+v+'; Max-Age='+age+'; Path=/; Secure; HttpOnly; SameSite=Strict';
const getToken=r=>{const match=(r.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='));const t=match?.slice(COOKIE.length+1)||'';return /^[0-9a-f]{64}$/.test(t)?t:null};
const derive=(password,salt,pepper)=>new Promise((resolve,reject)=>scrypt(createHmac('sha256',pepper).update(password).digest(),Buffer.from(salt,'hex'),32,{N:32768,r:8,p:3,maxmem:64*1024*1024},(e,key)=>e?reject(e):resolve(key)));
const publicUser=u=>({displayName:u.display_name,role:u.role});
async function getUser(req,db){const token=getToken(req);if(!token)return null;return db.prepare('SELECT u.id,u.display_name,u.role,u.company_id FROM sessions s JOIN users u ON s.user_id=u.id WHERE s.token_hash=? AND s.expires>? AND u.active=1').bind(hash(token),now()).first()}
async function rate(db,key,max){const w=Math.floor(now()/900);const row=await db.prepare('INSERT INTO login_attempts(key,window,count) VALUES(?,?,1) ON CONFLICT(key,window) DO UPDATE SET count=count+1 RETURNING count').bind(hash(key),w).first();return Number(row?.count)>max}
async function body(req){const text=await req.text();if(text.length>4096)throw Error('invalid body');const j=JSON.parse(text);if(!j||typeof j!=='object'||Array.isArray(j))throw Error('invalid body');return j}
export default {async fetch(req,env){
 const url=new URL(req.url),path=url.pathname;
 if(url.origin!==ORIGIN||!path.startsWith(BASE))return err('No encontrado',404);
 if(env.PORTAL_ENABLED!=='true'||!env.DB||!env.AUTH_PEPPER||env.AUTH_PEPPER.length<32)return err('Portal en preparación',503);
 const db=env.DB,op=path.slice(BASE.length),method=req.method;
 if(!['GET','HEAD'].includes(method)&&(req.headers.get('Origin')!==ORIGIN||!(req.headers.get('Content-Type')||'').startsWith('application/json')))return err('Solicitud no autorizada',403);
 try{
 if(op==='health'&&method==='GET'){const admin=await db.prepare("SELECT 1 AS ok FROM users WHERE role='ADMIN_TOTAL' AND active=1 LIMIT 1").first();return response({ready:!!admin})}
 if(op==='login'&&method==='POST'){
  let j;try{j=await body(req)}catch{return err('Solicitud inválida',400)}
  const username=typeof j.username==='string'?j.username.trim().toLowerCase():'',password=typeof j.password==='string'?j.password:'';
  if(!username||username.length>100||!password||password.length>200)return err('Credenciales incorrectas',401);
  const ip=req.headers.get('CF-Connecting-IP')||'unknown';
  if(await rate(db,'ip:'+ip,20)||await rate(db,'user:'+username,8))return err('Demasiados intentos. Volvé a intentar más tarde.',429);
  const u=await db.prepare('SELECT id,display_name,role,password_salt,password_hash,active FROM users WHERE username=? COLLATE NOCASE').bind(username).first();
  const salt=u?.password_salt||'00000000000000000000000000000000',expected=Buffer.from(u?.password_hash||'0'.repeat(64),'hex');
  const actual=await derive(password,salt,env.AUTH_PEPPER);
  if(expected.length!==actual.length||!timingSafeEqual(expected,actual)||!u?.active)return err('Credenciales incorrectas',401);
  const token=randomBytes(32).toString('hex'),old=getToken(req);
  if(old)await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(hash(old)).run();
  await db.prepare('INSERT INTO sessions(token_hash,user_id,expires) VALUES(?,?,?)').bind(hash(token),u.id,now()+TTL).run();
  return response({user:publicUser(u)},200,{'Set-Cookie':cookie(token,TTL)});
 }
 if(op==='logout'&&method==='POST'){const token=getToken(req);if(token)await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(hash(token)).run();return response({ok:true},200,{'Set-Cookie':cookie('',0)})}
 const u=await getUser(req,db);if(!u)return err('Iniciá sesión',401);
 if(op==='me'&&method==='GET')return response({user:publicUser(u)});
 if(op==='services'&&method==='GET'){
  const columns='id,project,date,service_type,origin,destination,price,invoice,status';
  if(!ROLES.has(u.role)&&!u.company_id)return err('Sin permisos',403);
  const stmt=ROLES.has(u.role)?db.prepare('SELECT '+columns+' FROM services ORDER BY date DESC,id LIMIT 100'):db.prepare('SELECT '+columns+' FROM services WHERE company_id=? ORDER BY date DESC,id LIMIT 100').bind(u.company_id);
  return response({services:(await stmt.all()).results||[]});
 }
 if(op.startsWith('services/')&&method==='PATCH'){
  if(!ROLES.has(u.role))return err('Sin permisos',403);
  const id=decodeURIComponent(op.slice(9));let j;try{j=await body(req)}catch{return err('Solicitud inválida',400)}
  if(!id||id.length>100||!STATES.has(j.status))return err('Estado inválido',400);
  const result=await db.batch([db.prepare('UPDATE services SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(j.status,id),db.prepare('INSERT INTO audit_log(actor,service_id,action) SELECT ?,id,? FROM services WHERE id=?').bind(u.id,'Estado: '+j.status,id)]);
  if(!result[0].meta.changes)return err('Servicio no encontrado',404);return response({ok:true});
 }
 return err('No encontrado',404);
 }catch{return err('No se pudo completar la operación',500)}
}};
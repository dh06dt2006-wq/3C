import { createServer } from 'node:http';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';

const root = process.cwd();
const dataDirectory = join(root, 'data');
const profileFile = join(dataDirectory, 'profile.json');
const systemsFile = join(dataDirectory, 'systems.json');
const types = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.mjs':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8' };
const defaultProfile = { user:{ id:'demo-duyen', name:'Duyen Le', role:'coach' }, bookmarks:[], progress:{}, attempts:[], shots:[], review:{url:'',title:'',markers:[]}, tableProfile:{table:'Tournament 3C',clothSpeed:5,cue:'12mm medium'}, notebook:{sets:[],entries:[]}, gamification:{streak:{current:0,best:0,lastDay:null},countdown:true,counters:{shots:0,scores:0,examplesPlayed:0,lessonsDone:0}} };
const validVersion = value => /^\d+\.\d+\.\d+$/.test(value || '');
export function validateSystem(system) {
  const errors=[];
  if (!system?.id || !/^[a-z0-9-]+$/.test(system.id)) errors.push('id chỉ gồm chữ thường, số và dấu gạch ngang');
  if (!system?.name?.trim()) errors.push('Thiếu tên hệ thống');
  if (!validVersion(system?.version)) errors.push('Version phải theo semver');
  if (!Array.isArray(system?.diamonds) || !system.diamonds.length || system.diamonds.some(n => !Number.isFinite(n) || n<0 || n>50)) errors.push('Diamond points không hợp lệ');
  if (!Number.isFinite(system?.aim) || system.aim<0 || system.aim>50) errors.push('Điểm ngắm không hợp lệ');
  if (!system?.rule?.trim()) errors.push('Thiếu quy tắc');
  return errors;
}
async function readJson(file, fallback) { try { return JSON.parse(await readFile(file, 'utf8')); } catch { return fallback; } }
async function writeJson(file, value) { await mkdir(dirname(file), { recursive:true }); await writeFile(file, JSON.stringify(value, null, 2)+'\n'); }
async function body(req) { let raw=''; for await (const chunk of req) raw += chunk; try { return JSON.parse(raw || '{}'); } catch { return null; } }
function reply(res, status, value) { res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}); res.end(JSON.stringify(value)); }
export function createAppServer({storageDirectory=dataDirectory}={}) {
  const profileFile=join(storageDirectory,'profile.json');
  const systemsFile=join(storageDirectory,'systems.json');
  return createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/api/health') return reply(res, 200, { status:'ok' });
    if (url.pathname === '/api/profile') {
      if (req.method === 'GET') return reply(res, 200, await readJson(profileFile, defaultProfile));
      if (req.method === 'PUT') { const payload=await body(req); if (!payload || !Array.isArray(payload.bookmarks) || typeof payload.progress !== 'object' || !Array.isArray(payload.attempts) || !Array.isArray(payload.shots || [])) return reply(res,400,{error:'Hồ sơ không hợp lệ'}); if (payload.notebook !== undefined && (typeof payload.notebook !== 'object' || payload.notebook === null || !Array.isArray(payload.notebook.sets) || !Array.isArray(payload.notebook.entries || []))) return reply(res,400,{error:'Sổ tay không hợp lệ'}); if (payload.gamification !== undefined && payload.gamification !== null && (typeof payload.gamification !== 'object' || typeof payload.gamification.countdown !== 'boolean')) return reply(res,400,{error:'Dữ liệu luyện tập không hợp lệ'}); const profile={...defaultProfile,...payload,user:defaultProfile.user}; await writeJson(profileFile,profile); return reply(res,200,profile); }
    }
    if (url.pathname === '/api/systems') {
      if (req.method === 'GET') return reply(res,200,await readJson(systemsFile,[]));
      if (req.method === 'POST') { const system=await body(req); const errors=validateSystem(system); if(errors.length) return reply(res,422,{errors}); const systems=await readJson(systemsFile,[]); if(systems.some(item=>item.id===system.id)) return reply(res,409,{errors:['id hệ thống đã tồn tại']}); systems.push(system); await writeJson(systemsFile,systems); return reply(res,201,system); }
    }
    if (url.pathname.startsWith('/api/')) return reply(res,404,{error:'Không tìm thấy API'});
    const pathname = url.pathname === '/' ? '/index.html' : url.pathname;
    const file = normalize(join(root, pathname));
    if (!file.startsWith(root)) return res.writeHead(403).end();
    try { await stat(file); res.writeHead(200, {'Content-Type':types[extname(file)] || 'text/plain'}); res.end(await readFile(file)); }
    catch { res.writeHead(404).end('Không tìm thấy trang'); }
  });
}
if (process.env.NODE_ENV !== 'test') createAppServer().listen(process.env.PORT || 4173, () => console.log('3C Coach running at http://localhost:4173'));

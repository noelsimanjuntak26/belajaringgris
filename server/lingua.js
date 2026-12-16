const enc=new TextEncoder(), day=86400000;
const hex=b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('');
const bytes=h=>Uint8Array.from(h.match(/../g),x=>parseInt(x,16));
const random=()=>hex(crypto.getRandomValues(new Uint8Array(24)));
const sha=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
async function hash(key,salt){
  const material=await crypto.subtle.importKey('raw',enc.encode(key),'PBKDF2',false,['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:bytes(salt),iterations:100000},material,256));
}
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
const publicAccount='id,name,role,active,created,last,rotate';
const now=()=>new Date().toISOString();
const tidy=name=>String(name??'').normalize('NFKC').trim().replace(/\s+/g,' ');
const respond=(data,headers={})=>Response.json(data,{headers:{'Cache-Control':'no-store',...headers}});
export async function api(req,db){
  const q=(sql,...args)=>db.prepare(sql).bind(...args);
  const first=(sql,...args)=>q(sql,...args).first();
  const run=(sql,...args)=>q(sql,...args).run();
  const path=new URL(req.url).pathname.slice(5);
  try{
    if(req.method!=='POST'||!req.headers.get('content-type')?.startsWith('application/json'))fail(405,'Permintaan tidak didukung.');
    if(req.headers.has('origin')&&req.headers.get('origin')!==new URL(req.url).origin)fail(403,'Asal permintaan tidak sesuai.');
    let raw=await req.text();if(raw.length>5000)fail(413,'Data terlalu besar.');
    let b;try{b=JSON.parse(raw)}catch{fail(400,'Format data tidak sesuai.')}
    if(!b||typeof b!=='object')fail(400,'Data tidak lengkap.');
    let setup=await first("SELECT v FROM setup WHERE id='secret'");
    if(!setup){
      await run("INSERT OR IGNORE INTO setup VALUES('secret',?)",random());
      setup=await first("SELECT v FROM setup WHERE id='secret'");
    }
    if(!await first("SELECT 1 FROM setup WHERE id='owner-noel-v1'")){
      if (!/^\d{4}$/.test(process.env.ADMIN_INITIAL_KEY || '')) {
        fail(503, 'Atur ADMIN_INITIAL_KEY dengan empat angka sebelum masuk pertama kali.');
      }
      // Only the transaction that creates this marker can transfer ownership.
      const marker=random(),salt=random(),digest=await hash(process.env.ADMIN_INITIAL_KEY,salt),tag=await sha(setup.v+process.env.ADMIN_INITIAL_KEY);
      const guard="(SELECT v FROM setup WHERE id='owner-noel-v1')=?";
      await db.batch([
        q("INSERT OR IGNORE INTO setup VALUES('owner-noel-v1',?)",marker),
        q("DELETE FROM sessions WHERE uid IN (SELECT id FROM accounts WHERE lookup='noel' OR role='admin') AND "+guard,marker),
        q("UPDATE accounts SET active=0 WHERE role='admin' AND lookup<>'noel' AND "+guard,marker),
        q("INSERT INTO accounts(id,name,lookup,role,created,salt,hash,tag,rotate) SELECT ?,'noel','noel','admin',?,?,?,CASE WHEN EXISTS(SELECT 1 FROM accounts WHERE active=1 AND lookup<>'noel' AND tag=?) THEN NULL ELSE ? END,0 WHERE "+guard+" ON CONFLICT(lookup) DO UPDATE SET name='noel',role='admin',active=1,salt=excluded.salt,hash=excluded.hash,tag=excluded.tag,rotate=0",random(),now(),salt,digest,tag,tag,marker),
      ]);
    }
    const cookie=(req.headers.get('cookie')||'').match(/(?:^|;\s*)lingua=([0-9a-f]{48})(?:;|$)/)?.[1];
    const presented=typeof b.sessionProof==='string'&&/^[0-9a-f]{48}$/.test(b.sessionProof)?b.sessionProof:cookie;
    const token=presented?await sha(presented):'';
    const cookieHeader=(v,age)=>'lingua='+v+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(new URL(req.url).protocol==='https:'?'; Secure':'');
    if(path==='login'){
      const name=tidy(b.name).toLowerCase(),key=String(b.key??'');
      if(!name||name.length>64||!/^\d{4}$/.test(key))fail(400,'Periksa kembali nama dan key.');
      const id=await sha('login:'+name),time=Date.now();
      const counter=await first('INSERT INTO attempts VALUES(?,1,0) ON CONFLICT(id) DO UPDATE SET n=CASE WHEN n>=5 AND until_ms<=? THEN 1 ELSE MIN(n+1,6) END,until_ms=CASE WHEN n=4 THEN ? WHEN n>=5 AND until_ms<=? THEN 0 ELSE until_ms END RETURNING n,until_ms',id,time,time+60000,time);
      if(counter.n>5)fail(429,'Terlalu banyak percobaan. Tunggu '+Math.max(1,Math.ceil((counter.until_ms-time)/1000))+' detik.');
      const a=await first('SELECT * FROM accounts WHERE lookup=?',name);
      if(!a||await hash(key,a.salt)!==a.hash)fail(counter.n===5?429:401,counter.n===5?'Lima percobaan gagal. Tunggu 60 detik.':'Nama atau key belum cocok. Coba lagi.');
      if(!a.active)fail(403,'Akun ini nonaktif. Hubungi admin untuk mengaktifkannya.');
      const session=random();await db.batch([q('DELETE FROM attempts WHERE id=?',id),q('DELETE FROM sessions WHERE expires<=?',time),q('INSERT INTO sessions VALUES(?,?,?)',await sha(session),a.id,time+30*day),q('UPDATE accounts SET last=? WHERE id=?',now(),a.id)]);
      return respond(b.allowCookieFallback===true?{ok:true,sessionProof:session}:{ok:true},{'Set-Cookie':cookieHeader(session,2592000)});
    }
    if(path==='logout'){await run('DELETE FROM sessions WHERE token=?',token);return respond({ok:true},{'Set-Cookie':cookieHeader('',0)})}
    const a=await first('SELECT a.* FROM accounts a JOIN sessions s ON s.uid=a.id WHERE s.token=? AND s.expires>? AND a.active=1',token,Date.now());
    if(!a)fail(401,'Silakan masuk kembali.');
    if(path==='me'){
      const rows=(await q('SELECT k,v FROM progress WHERE uid=?',a.id).all()).results;
      return respond({name:a.name,role:a.role,rotate:!!a.rotate,state:Object.fromEntries(rows.map(r=>[r.k,JSON.parse(r.v)]))});
    }
    if(path==='admin-key'&&a.role==='admin'){
      const key=String(b.key??'');if(!/^\d{4}$/.test(key)||await hash(key,a.salt)===a.hash)fail(400,'Pilih key baru yang terdiri dari empat angka.');
      const salt=random();await db.batch([q('UPDATE accounts SET hash=?,salt=?,tag=?,rotate=0 WHERE id=?',await hash(key,salt),salt,await sha(setup.v+key),a.id),q('DELETE FROM sessions WHERE uid=? AND token<>?',a.id,token)]);return respond({ok:true});
    }
    if(a.rotate)fail(403,'Ganti key admin terlebih dahulu.');
    if(path==='progress'){
      if(!/^(card|fav|lesson|pref):[\w.-]{1,80}$/.test(b.k)||JSON.stringify(b.v??null).length>800)fail(400,'Progres tidak valid.');
      await run('INSERT INTO progress VALUES(?,?,?) ON CONFLICT(uid,k) DO UPDATE SET v=excluded.v',a.id,b.k,JSON.stringify(b.v??null));return respond({ok:true});
    }
    if(path==='clear'){await run("DELETE FROM progress WHERE uid=? AND k NOT LIKE 'pref:%'",a.id);return respond({ok:true})}
    if(a.role!=='admin')fail(403,'Menu ini khusus admin.');
    if(path==='users')return respond((await q('SELECT '+publicAccount+' FROM accounts WHERE role=? ORDER BY created DESC','user').all()).results);
    if(path==='generate'){
      const tags=new Set((await q('SELECT tag FROM accounts WHERE active=1 AND tag IS NOT NULL').all()).results.map(r=>r.tag));
      if(!a.tag)tags.add(await sha(setup.v+process.env.ADMIN_INITIAL_KEY));
      const start=crypto.getRandomValues(new Uint32Array(1))[0]%10000;
      for(let i=0;i<10000;i++){const pin=String((start+i)%10000).padStart(4,'0');if(!tags.has(await sha(setup.v+pin)))return respond({key:pin})}
      fail(409,'Semua key sudah dipakai.');
    }
    if(['create','reset'].includes(path)){
      const key=String(b.key??''),name=tidy(b.name);
      if(!/^\d{4}$/.test(key))fail(400,'Key pengguna harus tepat empat angka.');
      const salt=random(),h=await hash(key,salt),tag=await sha(setup.v+key);
      if(!a.tag&&key===process.env.ADMIN_INITIAL_KEY)fail(409,'Key sudah dipakai.');
      if(path==='create'){
        if(!name||name.length>64)fail(400,'Isi nama sepanjang 1–64 karakter.');
        await run('INSERT INTO accounts(id,name,lookup,role,created,salt,hash,tag) VALUES(?,?,?,?,?,?,?,?)',random(),name,name.toLowerCase(),'user',now(),salt,h,tag);
      }else{
        if(!await first("SELECT id FROM accounts WHERE role='user' AND id=?",b.id))fail(404,'Pengguna tidak ditemukan.');
        await db.batch([q("UPDATE accounts SET salt=?,hash=?,tag=? WHERE id=? AND role='user'",salt,h,tag,b.id),q('DELETE FROM sessions WHERE uid=?',b.id)]);
      }return respond({ok:true});
    }
    if(['status','delete'].includes(path)){
      const target=await first("SELECT id FROM accounts WHERE id=? AND role='user'",b.id);if(!target)fail(404,'Pengguna tidak ditemukan.');
      await db.batch([q('DELETE FROM sessions WHERE uid=?',target.id),...(path==='delete'?[q('DELETE FROM progress WHERE uid=?',target.id),q('DELETE FROM accounts WHERE id=?',target.id)]:[q('UPDATE accounts SET active=? WHERE id=?',b.active?1:0,target.id)])]);return respond({ok:true});
    }
    fail(404,'Halaman tidak ditemukan.');
  }catch(e){const conflict=/UNIQUE constraint/i.test(String(e));return Response.json({error:conflict?'Nama atau key sudah dipakai. Pilih yang lain.':e.status?e.message:'Database belum siap atau server sedang bermasalah.'},{status:conflict?409:e.status||500,headers:{'Cache-Control':'no-store'}})}
}

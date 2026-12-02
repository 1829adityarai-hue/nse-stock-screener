import { webcrypto as crypto } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
const {subtle} = crypto;
const config = JSON.parse(readFileSync('keys.json'));
const b64 = v => Buffer.from(v).toString('base64');
const publicKey = await subtle.importKey('jwk',config.publicKey,{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt']);
const key = await subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt']);
const iv = crypto.getRandomValues(new Uint8Array(12));
const reports = JSON.stringify(JSON.parse(readFileSync(0,'utf8'))).replaceAll('<','\\u003c');
const html = readFileSync('index.html','utf8')
  .replace('<script src="snapshot.js"></script>', () => '<script>window.reports='+reports+'</script>')
  .replace('<script src="app.js"></script>', () => '<script>'+readFileSync('app.js','utf8')+'</script>');
const data = await subtle.encrypt({name:'AES-GCM',iv},key,Buffer.from(html));
const wrapped = await subtle.encrypt({name:'RSA-OAEP'},publicKey,await subtle.exportKey('raw',key));
mkdirSync('site',{recursive:true});
for (const file of ['snapshot.js','app.js']) rmSync('site/'+file,{force:true});
writeFileSync('site/index.html',readFileSync('gate.html'));
writeFileSync('site/report.json',JSON.stringify({iv:b64(iv),key:b64(wrapped),data:b64(data),lock:config.lock}));

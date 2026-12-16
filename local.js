import { createServer } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { createClient } from '@libsql/client';
import { connect } from './server/database.js';
import { api } from './server/lingua.js';

mkdirSync('private-data', {recursive:true});
const database = await connect(createClient({url:'file:private-data/lingua.sqlite'}));
const types = {'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json'};
const port = Number(process.env.PORT || 3000);
createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://' + req.headers.host);
    if (url.pathname.startsWith('/api/')) {
      const request = new Request(url, {
        method: req.method,
        headers: req.headers,
        ...(req.method === 'POST' ? {body:req,duplex:'half'} : {})
      });
      const reply = await api(request, database);
      res.writeHead(reply.status, Object.fromEntries(reply.headers));
      res.end(await reply.text());
      return;
    }
    const file = url.pathname === '/' ? '/index.html' : url.pathname;
    if (!['/index.html','/style.css','/app.js','/data/lessons.json','/data/vocab.json'].includes(file)) {
      res.writeHead(404).end();
      return;
    }
    res.setHeader('Content-Type', types[extname(file)] + '; charset=utf-8');
    res.end(readFileSync('public' + file));
  } catch {
    res.writeHead(500).end('Server lokal gagal merespons.');
  }
}).listen(port, '127.0.0.1', () => console.log('Buka http://127.0.0.1:' + port));

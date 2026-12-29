import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  base: './',
  plugins: [
    react(),
    {
      name: 'offline-shell',
      apply: 'build',
      generateBundle(_, bundle) {
        const files = Object.keys(bundle)
          .map((p) => './' + p)
          .concat(['./', './index.html', './icon.svg', './manifest.webmanifest'])
        const version = 'er-shift-' + Date.now()
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: [
            'const cacheName=' +
              JSON.stringify(version) +
              ', urls=' +
              JSON.stringify([...new Set(files)]) +
              ';',
            "self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(urls)).then(()=>self.skipWaiting())))",
            "self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('er-shift-')&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))",
            "self.addEventListener('fetch',e=>{if(e.request.method==='GET'&&e.request.url.startsWith(self.registration.scope))e.respondWith(caches.open(cacheName).then(c=>c.match(e.request,{ignoreSearch:true,ignoreVary:true})).then(res=>res||fetch(e.request)))})",
          ].join(';\n'),
        })
      },
    },
  ],
})

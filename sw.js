const cacheName='budapest-sunclock-v25';
self.oninstall=e=>e.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(['./','index.html','app.js','style.css','cities.js','solar.js','manifest.webmanifest','sun.svg','sun-32.png','sun-180.png','sun-192.png','sun-512.png'])));
self.onfetch=e=>e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)));

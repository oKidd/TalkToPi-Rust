const test=require('node:test');
const assert=require('node:assert/strict');
const {fetchDiscoveryItems,parseFeed,SOURCES,ogImage,youtubeThumbnail,publicIp,detectLanguage,translateDiscoveryItems,creatorFromInterest}=require('../electron/discovery-feed.cjs');

test('parses RSS and Atom entries into safe plain-text recommendations',()=>{
  const rss=parseFeed('<rss><channel><item><title><![CDATA[TypeScript &amp; tools]]></title><link>https://example.com/post</link><description><![CDATA[<p>Useful <b>release</b> notes.</p>]]></description><media:thumbnail url="https://images.example.com/cover.jpg"/><pubDate>Tue, 10 Jun 2025 12:00:00 GMT</pubDate></item></channel></rss>',{name:'Example'});
  assert.equal(rss.length,1);
  assert.equal(rss[0].title,'TypeScript & tools');
  assert.equal(rss[0].summary,'Useful release notes.');
  assert.equal(rss[0].url,'https://example.com/post');
  assert.equal(rss[0].source,'Example');
  assert.equal(rss[0].imageUrl,'https://images.example.com/cover.jpg');
  const atom=parseFeed('<feed><entry><title>Vite release</title><link href="https://example.com/vite" rel="alternate"/><summary>Fast tooling</summary><updated>2025-06-10T12:00:00Z</updated></entry></feed>',{name:'Atom'});
  assert.equal(atom.length,1);
  assert.equal(atom[0].url,'https://example.com/vite');
});

test('extrae imágenes Open Graph seguras y genera thumbnails de YouTube sin otra consulta',()=>{
  assert.equal(ogImage('<meta property="og:image" content="/images/cover.jpg">','https://example.com/post'),'https://example.com/images/cover.jpg');
  assert.equal(ogImage('<meta name="twitter:image" content="http://127.0.0.1/private.png">','https://example.com/post'),'');
  assert.equal(youtubeThumbnail('https://www.youtube.com/watch?v=abcdefghijk'),'https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg');
  assert.equal(youtubeThumbnail('https://youtube.com/watch?v=bad'),'');
  assert.equal(publicIp('127.0.0.1'),false);
  assert.equal(publicIp('169.254.169.254'),false);
  assert.equal(publicIp('8.8.8.8'),true);
});

test('detecta el idioma de los posts y solo traduce cuando difiere del idioma elegido',async()=>{
  assert.equal(detectLanguage('The NSA advises immediate transition to post-quantum cryptography'),'en');
  assert.equal(detectLanguage('La nueva versión está disponible para los usuarios'),'es');
  const original=global.fetch;let calls=0;
  global.fetch=async input=>{calls++;const url=new URL(String(input));assert.equal(url.hostname,'api.mymemory.translated.net');return new Response(JSON.stringify({responseStatus:200,responseData:{translatedText:url.searchParams.get('q')==='The new release is here'?'El nuevo lanzamiento ya está aquí':url.searchParams.get('q').startsWith('NSA advises')?'La NSA aconseja la transición inmediata a criptografía poscuántica':'Una descripción traducida para desarrolladores'}}),{status:200,headers:{'content-type':'application/json'}});};
  try{
    const post={id:'translation-test',title:'The new release is here',summary:'This is the new release for developers',url:'https://example.com/post',source:'Example'};
    const translated=await translateDiscoveryItems([post],'es');
    assert.equal(translated[0].title,'El nuevo lanzamiento ya está aquí');
    assert.equal(translated[0].translated,true);
    assert.equal(calls,2);
    calls=0;const alreadySpanish=await translateDiscoveryItems([{...post,id:'already-spanish',title:'La nueva versión está disponible',summary:'Una versión reciente para los usuarios'}],'es');
    assert.equal(alreadySpanish[0].translated,false);
    assert.equal(calls,0);
    const mixedLanguage=await translateDiscoveryItems([{id:'mixed-language',title:'NSA advises immediate transition to post-quantum cryptography',summary:'2763 puntos de la comunidad · 1295 comentarios.',url:'https://example.com/news',source:'Hacker News'}],'es');
    assert.equal(mixedLanguage[0].title,'La NSA aconseja la transición inmediata a criptografía poscuántica');
    assert.equal(mixedLanguage[0].summary,'2763 puntos de la comunidad · 1295 comentarios.');
    assert.equal(calls,1);
  }finally{global.fetch=original;}
});

test('rejects entries with unsafe or missing URLs',()=>{
  const items=parseFeed('<rss><item><title>Unsafe</title><link>javascript:alert(1)</link></item><item><title>No image</title><link>https://example.com/no-image</link><media:thumbnail url="javascript:alert(1)"/></item><item><title>No link</title></item></rss>',{name:'Test'});
  assert.equal(items.length,1);
  assert.equal(items[0].imageUrl,undefined);
});

test('reconoce canales de YouTube por @handle o URL de canal',()=>{
  assert.deepEqual(creatorFromInterest('@midudev'),{key:'@midudev',handle:'midudev',label:'@midudev'});
  assert.equal(creatorFromInterest('https://www.youtube.com/@FaztTech').handle,'FaztTech');
  assert.equal(creatorFromInterest('https://www.youtube.com/channel/UC8LeXCWOalN8SxlrPcG-PaQ').channelId,'UC8LeXCWOalN8SxlrPcG-PaQ');
  assert.equal(creatorFromInterest('JavaScript'),null);
});

test('carga videos del canal de YouTube que el usuario añadió como interés',async()=>{
  const original=global.fetch;const calls=[];
  global.fetch=async input=>{const url=new URL(String(input));calls.push(url.href);if(url.hostname==='hn.algolia.com')return new Response(JSON.stringify({hits:[]}),{status:200,headers:{'content-type':'application/json'}});if(url.pathname==='/@DiscoveryDemo/about')return new Response('<link rel="canonical" href="https://www.youtube.com/channel/UC8LeXCWOalN8SxlrPcG-PaQ">',{status:200,headers:{'content-type':'text/html'}});if(url.pathname==='/feeds/videos.xml')return new Response('<feed><entry><title>Video de DiscoveryDemo</title><link href="https://www.youtube.com/watch?v=abcdefghijk"/><summary>Actualización para sus seguidores.</summary><published>2025-06-10T12:00:00Z</published></entry></feed>',{status:200,headers:{'content-type':'application/atom+xml'}});throw new Error(`Unexpected URL: ${url.href}`);};
  try{const items=await fetchDiscoveryItems({interests:['@DiscoveryDemo'],limit:3});assert.equal(items.length,1);assert.equal(items[0].source,'@DiscoveryDemo · YouTube');assert.ok(calls.some(url=>url.endsWith('/@DiscoveryDemo/about')));assert.ok(calls.some(url=>url.includes('feeds/videos.xml?channel_id=UC8LeXCWOalN8SxlrPcG-PaQ')));}finally{global.fetch=original;}
});

test('incluye varios canales tech de YouTube entre las fuentes seleccionadas por intereses',async()=>{
  const original=global.fetch;let video=0;
  global.fetch=async input=>{const url=new URL(String(input));if(url.hostname==='hn.algolia.com')return new Response(JSON.stringify({hits:[]}),{status:200,headers:{'content-type':'application/json'}});const link=url.hostname==='www.youtube.com'?`https://www.youtube.com/watch?v=video${String(++video).padStart(6,'0')}`:`https://${url.hostname}/post-${++video}`;return new Response(`<rss><channel><item><title>JavaScript TypeScript React para desarrolladores</title><link>${link}</link><description>Novedades y herramientas de desarrollo</description><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`,{status:200,headers:{'content-type':'application/rss+xml'}});};
  try{const interests=['IA','JavaScript','TypeScript','React','Electron','Herramientas de desarrollo'];let page=await fetchDiscoveryItems({interests,limit:3}),all=[...page];while(page.length){page=await fetchDiscoveryItems({interests,excludeIds:all.map(item=>item.id),limit:3});all.push(...page);}const channels=new Set(all.filter(item=>item.source.endsWith('· YouTube')).map(item=>item.source));assert.ok(SOURCES.filter(source=>source.youtube).length>=5);assert.ok(channels.size>=3,[...channels]);assert.ok([...channels].some(source=>source.startsWith('midudev')));}finally{global.fetch=original;}
});

test('ordena recomendaciones por fecha descendente para priorizar las novedades recientes',async()=>{
  const original=global.fetch,interest=`javascript cronologia-${Date.now()}`;
  global.fetch=async input=>{const url=new URL(String(input));if(url.hostname==='hn.algolia.com')return new Response(JSON.stringify({hits:[]}),{status:200,headers:{'content-type':'application/json'}});const now=new Date(),yesterday=new Date(Date.now()-86400000),xml=`<rss><channel><item><title>JavaScript ${interest} hoy</title><link>https://${url.hostname}/today</link><description>Actualización reciente</description><pubDate>${now.toUTCString()}</pubDate></item><item><title>JavaScript ${interest} ayer</title><link>https://${url.hostname}/yesterday</link><description>Actualización anterior</description><pubDate>${yesterday.toUTCString()}</pubDate></item></channel></rss>`;return new Response(xml,{status:200,headers:{'content-type':'application/rss+xml'}});};
  try{const items=await fetchDiscoveryItems({interests:[interest],limit:3});assert.ok(items.length>1);assert.deepEqual(items.map(item=>item.publishedAt),[...items].map(item=>item.publishedAt).sort((a,b)=>b-a));}finally{global.fetch=original;}
});

test('caches curated feeds so Mostrar más only reads the prepared pool',async()=>{
  const original=global.fetch;let requests=0;
  global.fetch=async input=>{requests++;const url=new URL(String(input));if(url.hostname==='hn.algolia.com')return new Response(JSON.stringify({hits:[{objectID:'cache-test',url:'https://news.example/cache-test',title:'JavaScript cache probe',points:55,created_at_i:Math.floor(Date.now()/1000)}]}),{status:200,headers:{'content-type':'application/json'}});return new Response(`<rss><channel><item><title>JavaScript cache probe</title><link>https://${url.hostname}/cache-test</link><description>Developer tool</description><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`,{status:200,headers:{'content-type':'application/rss+xml'}});};
  try{const interests=['javascript cache probe'];const first=await fetchDiscoveryItems({interests,limit:3}),calls=requests;assert.equal(first.length,3);const next=await fetchDiscoveryItems({interests,excludeIds:first.map(item=>item.id),limit:3});assert.ok(next.length>0);assert.equal(requests,calls);}finally{global.fetch=original;}
});

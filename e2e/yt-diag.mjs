import { createServer } from 'node:http'; import { chromium } from 'playwright';
const html = `<body><div id=p></div><script src="https://www.youtube.com/iframe_api"></script><script>window.ev=[];onYouTubeIframeAPIReady=()=>{window.pl=new YT.Player('p',{videoId:new URLSearchParams(location.search).get('v'),width:640,height:360,playerVars:{autoplay:1,mute:1,playsinline:1},events:{onStateChange:e=>ev.push('s'+e.data),onError:e=>ev.push('e'+e.data)}})}</script>`;
createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(html); }).listen(8123);
const b = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
for (const v of ['M7lc1UVf-VE', 'dQw4w9WgXcQ', 'jNQXAC9IVRw']) { const p = await b.newPage(); await p.goto(`http://127.0.0.1:8123/?v=${v}`); await p.waitForTimeout(9000);
  const f = p.frames().find((x) => x.url().includes('/embed')); console.log('CONTROL', v, await p.evaluate(() => ev.join()), await f.evaluate(() => { const m = document.querySelector('#movie_player'); const s = m?.getPlayerResponse?.()?.playabilityStatus; return JSON.stringify([m?.getCurrentTime?.(), s?.status, s?.reason, document.referrer]); }).catch((e) => e.message)); await p.close(); }
await b.close(); process.exit();

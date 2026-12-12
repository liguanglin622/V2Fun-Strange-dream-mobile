const puppeteer=require('puppeteer-core');
(async()=>{
 const clip=process.argv[2]||'crawl', out=process.argv[3]||'/tmp/one.png';
 const b=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:'new',args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--hide-scrollbars'],defaultViewport:{width:1960,height:840}});
 const p=await b.newPage();
 p.on('pageerror',e=>console.log('ERR',e.message));
 await p.goto('http://127.0.0.1:8099/index.html',{waitUntil:'networkidle2',timeout:120000});
 await p.waitForFunction('window.__ready===true',{timeout:120000});
 await p.evaluate(c=>window.__app.play(c),clip);
 await new Promise(r=>setTimeout(r,1600));
 await p.screenshot({path:out});
 await b.close();
})();

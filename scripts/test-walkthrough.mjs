// Browser regression tests. All external requests are blocked and the form receiver is mocked.
// Synthetic values only. The receiver has its own tests: worker/jsm-request.test.js in the
// DakotaValleyHaul-Rebuild repository.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright';
const root = resolve('dist');
const mime = {'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.xml':'application/xml'};
const server = createServer((req,res) => {
  const path = new URL(req.url || '/', 'http://localhost').pathname;
  let file = resolve(root,'.'+decodeURIComponent(path));
  if(!file.startsWith(root+'/') && file !== root) {res.writeHead(403);res.end();return;}
  if(path.endsWith('/')) file += '/index.html';
  if(!existsSync(file)){res.writeHead(404);res.end('Not found');return;}
  res.setHeader('Content-Type',mime[extname(file)] || 'application/octet-stream');
  try{res.end(readFileSync(file));}catch{res.writeHead(500);res.end();}
});
await new Promise(r=>server.listen(4173,'127.0.0.1',r));
mkdirSync('qa-artifacts',{recursive:true});
const origin = 'http://127.0.0.1:4173';
const routes = ['/','/quote/','/contact/','/commercial-cleaning-twin-cities/','/locations/apple-valley/office-cleaning/','/locations/eagan/office-cleaning/'];
const browser = await chromium.launch({headless:true});
const results = [];
const check = (label,condition) => {assert.ok(condition,label);results.push(label);console.log('PASS:',label);};
async function offline(context){await context.route('**/*',route=>{const u = new URL(route.request().url());return u.origin === origin ? route.continue() : route.abort();});}
try{
  const context = await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
  await offline(context);
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror',error=>pageErrors.push(error.message));
  for(const width of [375,768,1440]){
    await page.setViewportSize({width,height:1000});
    for(const route of routes){
      const response = await page.goto(origin+route,{waitUntil:'networkidle'});
      check(`${route} loads at ${width}px`,response.status()===200);
      await page.evaluate(()=>document.fonts.ready);
      check(`${route} has one H1 at ${width}px`,await page.locator('h1').count()===1);
      const overflow = await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth+1);
      check(`${route} has no horizontal overflow at ${width}px`,!overflow);
      if(width !== 768){const slug=route==='/'?'home':route.split('/').filter(Boolean).join('-');await page.screenshot({path:`qa-artifacts/${slug}-${width}.png`,fullPage:true,animations:'disabled'});}
    }
  }
  for(const route of routes){
    await page.goto(origin+route);
    check(`${route} has descriptive title`,(await page.title()).length>20);
    check(`${route} has description`,(await page.locator('meta[name="description"]').getAttribute('content')).length>80);
    check(`${route} canonical is production URL`,await page.locator('link[rel="canonical"]').getAttribute('href')==='https://jsmcommercialservice.com'+route);
    check(`${route} is indexable`,!(await page.locator('meta[name="robots"]').getAttribute('content')).includes('noindex'));
    const schemas=await page.locator('script[type="application/ld+json"]').allTextContents();
    schemas.forEach(text=>JSON.parse(text));check(`${route} has valid JSON-LD`,schemas.length >= (route === '/contact/' ? 1 : 2));
    const links=await page.locator('main a[href]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href')).filter(h=>h.startsWith('/')));
    for(const link of new Set(links)){const pathname=new URL(link,origin).pathname;const file=resolve(root,'.'+pathname+(pathname.endsWith('/')?'index.html':''));check(`${route} internal link ${pathname}`,existsSync(file));}
  }
  check('SEO landing page is in core XML sitemap',readFileSync('dist/sitemap-core.xml','utf8').includes('https://jsmcommercialservice.com/commercial-cleaning-twin-cities/'));
  // ---- Request forms
  const received=[];let answerWith=null;let hold=null;
  const headers={'Access-Control-Allow-Origin':origin};
  await page.route('**/jsm/start',route=>route.fulfill({json:{ticket:'qa-ticket',bits:8,wait:0},headers}));
  await page.route('**/jsm/request?**',async route=>{
    const request=route.request();const {searchParams}=new URL(request.url());
    const form=await new Response(request.postDataBuffer(),{headers:{'content-type':request.headers()['content-type']}}).formData();
    const solved=createHash('sha256').update(`${searchParams.get('ticket')}:${searchParams.get('answer')}`).digest()[0]===0;
    received.push({form,solved});
    await hold;
    await route.fulfill({json:answerWith ?? {success:true,missing:[]},headers});
  });
  const field=name=>page.locator(`form[data-request-form] [name="${name}"]`);
  const note=name=>page.locator(`#request-${name}-note`).innerText();
  const send=()=>page.locator('form[data-request-form] button[type="submit"]').click();
  const pdf=name=>({name,mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.7 synthetic QA file')});
  const customer={first_name:'QA',last_name:'Example',company:'QA Only LLC',email:'qa@qa-only-example.com',phone:'6514478036',city_zip:'Eagan 55122',square_footage:'12500'};
  const fill=async(answers=customer)=>{for(const [name,value] of Object.entries(answers)) await field(name).fill(value);};
  const complete=async()=>{await fill();await page.locator('.choice input').first().check();await field('frequency').selectOption('3 days a week');};
  const thanked=()=>page.waitForURL('**/thank-you/');

  for(const route of ['/quote/','/contact/']){
    await page.goto(origin+route);await send();
    check(`${route} empty request is not sent`,received.length===0);
    check(`${route} marks all nine required answers`,await page.locator('.field-note.wrong').count()===9);
    check(`${route} moves to the first missing answer`,await page.evaluate(()=>document.activeElement.name)==='first_name');
  }
  await page.goto(origin+'/quote/');
  for(const id of ['quick-inquiry','walkthrough-request','walkthrough-form','free-commercial-cleaning-walkthrough']) check(`Older links to #${id} still land on the form`,await page.locator(`#${id}`).count()===1);
  await fill({email:'qa@gmail.com',phone:'447-8036',square_footage:'lots'});await field('company').focus();
  check('Personal email is refused beside the question',(await note('email')).includes('company email'));
  check('Incomplete phone number is refused',(await note('phone')).includes('10-digit'));
  check('Square feet must be a number',(await note('square_footage')).includes('12,000'));
  await complete();await field('company').focus();
  check('Corrected answers clear their messages',await page.locator('.field-note.wrong').count()===0);
  check('Phone and size are tidied up',await field('phone').inputValue()==='(651) 447-8036' && await field('square_footage').inputValue()==='12,500');
  await field('start_date').fill('2000-01-01');await field('company').focus();
  check('Past start date is refused',(await note('start_date')).includes('today or a later date'));
  await field('start_date').fill('');
  const picker=page.locator('#request-files');
  await picker.setInputFiles({name:'setup.exe',mimeType:'application/octet-stream',buffer:Buffer.from('MZ')});
  check('Programs cannot be attached',(await note('files')).includes('setup.exe') && await page.locator('.file-list li').count()===0);
  await picker.setInputFiles([pdf('QA scope.pdf'),pdf('QA floor plan.pdf')]);
  check('RFP files are listed',await page.locator('.file-list li').count()===2);
  await page.locator('.file-list button').last().click();
  check('A file can be removed again',await page.locator('.file-list li').count()===1);
  await field('scope').fill('QA TEST ONLY. Three days a week.');

  answerWith={success:false,errors:{email:'QA: no mailbox there.'}};await send();
  await page.locator('#request-email-note.wrong').waitFor();
  check('A problem found by the receiver shows beside its question',await note('email')==='QA: no mailbox there.');
  answerWith={success:false,error:'QA: Telegram is down.'};await send();
  await page.locator('[data-problem]').waitFor();
  check('A failed request says so and gives the phone number',/Telegram is down[\s\S]*\(651\) 447-8036/.test(await page.locator('[data-problem]').innerText()));
  check('A failed request can be emailed instead, already written',decodeURIComponent(await page.locator('[data-problem-email]').getAttribute('href')).includes('Company or property: QA Only LLC'));
  check('Answers are kept after a failed request',await field('company').inputValue()==='QA Only LLC');
  answerWith=null;received.length=0;
  let release;hold=new Promise(resolve=>{release=resolve;});await send();
  await page.locator('[data-wait]',{hasText:'Please keep this page open'}).waitFor();
  check('While sending, the customer is asked to keep the page open',await page.locator('form[data-request-form] button[type="submit"]').getAttribute('aria-disabled')==='true');
  hold=null;release();await thanked();
  check('Customer is told the request was sent',await page.locator('h1').innerText()==='Your request has been sent.');
  const receipt=await page.locator('[data-receipt]').innerText();
  check('Customer sees what was received, files included',['QA Only LLC','Office or janitorial','12,500 sq ft, 3 days a week','QA scope.pdf',customer.email,'(651) 447-8036'].every(answer=>receipt.includes(answer)));
  const {form,solved}=received[0];
  check('Request is sent once and lands on the thank-you page',received.length===1);
  check('Browser solves the receiver’s puzzle',solved);
  check('Request carries every contact answer',form.get('first_name')==='QA' && form.get('last_name')==='Example' && form.get('company')==='QA Only LLC' && form.get('email')===customer.email && form.get('phone')==='(651) 447-8036');
  check('Request carries size, services and schedule',form.get('square_footage')==='12,500' && form.getAll('services_needed').join()==='Office or janitorial' && form.get('frequency')==='3 days a week' && form.get('city_zip')==='Eagan 55122');
  check('Request carries the scope and the RFP file',form.get('scope').includes('QA TEST ONLY') && form.getAll('files').map(file=>file.name).join()==='QA scope.pdf' && form.get('files').size>10);
  check('Request says which page and form it came from',form.get('page')==='/quote/' && form.get('form_type')==='cleaning');
  check('Hidden spam trap stays empty',form.get('_gotcha')==='');

  await page.goto(origin+'/contact/');await complete();await picker.setInputFiles(pdf('QA lost.pdf'));answerWith={success:true,missing:['QA lost.pdf']};await send();
  const lost=page.locator('.form-problem',{hasText:'QA lost.pdf'});await lost.waitFor();
  check('A file that got lost is named, with the request still sent',(await lost.innerText()).includes('Your request has been sent, but not every file came through.'));
  answerWith=null;

  const ticked=async route=>{await page.goto(origin+route);return page.locator('.choice input:checked').evaluateAll(inputs=>inputs.map(input=>input.value).join());};
  for(const [route,service] of [['/services/office-cleaning/','Office or janitorial'],['/services/medical-office-cleaning/','Medical or clinic'],['/services/industrial-warehouse-cleaning/','Warehouse'],['/services/floor-care/','Floors or carpet'],['/services/window-cleaning/','Windows'],['/services/day-porter-services/','Day porter'],['/services/disinfection-services/','Disinfection'],['/services/post-construction-cleaning/','Move-out or construction'],['/locations/eagan/office-cleaning/','Office or janitorial'],['/janitorial-contracts/','Office or janitorial'],['/locations/eagan/',''],['/industries/retail-store-cleaning/',''],['/industries/stadium-event-venue-cleaning/','']]) check(`${route} form starts with ${service || 'no service'} ticked`,await ticked(route)===service);

  await page.goto(origin+'/services/snow-removal/');await send();
  check('Snow form marks its twelve required answers',await page.locator('.field-note.wrong').count()===12);
  await fill({first_name:'QA',last_name:'Example',company:'QA Only LLC',email:customer.email,phone:customer.phone,city_zip:'Eagan 55122',building_name:'QA Plaza',building_address:'100 Test Street',walkthrough_date:'2099-01-05'});
  await field('facility_type').selectOption({index:1});await field('frequency').selectOption({index:1});await field('trigger_depth').selectOption('2 inches');await page.locator('.choice input').first().check();await picker.setInputFiles(pdf('QA site plan.pdf'));
  received.length=0;await Promise.all([thanked(),send()]);
  const snow=received[0].form;
  check('Snow request carries its own questions and the site plan',snow.get('form_type')==='snow-removal' && snow.get('trigger_depth')==='2 inches' && snow.get('building_address')==='100 Test Street' && snow.get('walkthrough_date')==='2099-01-05' && snow.get('files').name==='QA site plan.pdf');

  await page.goto(origin+'/');await page.locator('main a[href="/quote/"]').first().click();await page.waitForURL('**/quote/');await complete();received.length=0;await Promise.all([thanked(),send()]);
  check('Form works after moving between pages',received.length===1);
  await page.goto(origin+'/resources/cleaning-cost-calculator/');
  const estimate=async()=>(await page.locator('#c-result .range').innerText()).replace(/\s/g,'');
  check('Cost calculator matches the cost guide office example',await estimate()==='$1,000–$3,000');
  await page.locator('#c-type').selectOption('warehouse');await page.locator('#c-sqft').fill('100000');
  check('Cost calculator matches the cost guide warehouse example',await estimate()==='$1,500–$4,000');
  const slow=await browser.newContext({viewport:{width:375,height:900}});await offline(slow);const waiting=await slow.newPage();
  await waiting.route('**/track?*',async route=>{await new Promise(done=>setTimeout(done,6000));await route.abort().catch(()=>{});});
  await waiting.goto(origin+'/resources/cleaning-cost-calculator/',{waitUntil:'commit'});
  check('Cost calculator does not wait for a slow visitor tracker',await waiting.locator('#c-result .range').waitFor({timeout:3000}).then(()=>true,()=>false));
  await slow.close();
  await page.goto(origin+'/resources/commercial-cleaning-cost-minneapolis/');
  check('Cost guide still publishes the office example',(await page.locator('main').innerText()).includes('$1,000–$3,000 per month'));
  const noJS=await browser.newContext({javaScriptEnabled:false,viewport:{width:375,height:900}});await offline(noJS);const fallback=await noJS.newPage();await fallback.goto(origin+'/quote/');
  check('Without JavaScript the form says to call or email',/needs JavaScript[\s\S]*\(651\) 447-8036[\s\S]*@/.test(await fallback.locator('.form-end').innerText()));await fallback.screenshot({path:'qa-artifacts/quote-no-js-375.png',fullPage:true});
  await fallback.goto(origin+'/thank-you/');check('Confirmation page shows no receipt until something is sent',await fallback.locator('[data-receipt]').isHidden());
  await noJS.close();
  check('No browser JavaScript errors',pageErrors.length===0);
  await context.close();
}finally{
  writeFileSync('qa-artifacts/results.json',JSON.stringify({passed:results.length,checks:results,note:'The receiver is mocked. Its checks, limits and Telegram delivery are tested in the DakotaValleyHaul-Rebuild repository.'},null,2));
  await browser.close();await new Promise(r=>server.close(r));
}

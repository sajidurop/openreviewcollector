'use strict';
// OpenReviewCollector — real server (Node.js, zero dependencies). Serves UI + tool API.
const http=require('http'),fs=require('fs'),path=require('path');
const TOOL={"name": "OpenReviewCollector", "slug": "openreviewcollector"};
const PORT=process.env.PORT||3000;
const DATA=path.join(__dirname,'data'),HIST=path.join(DATA,'history.json');

function runTool(slug,v){
 v=v||{}; var sections=[],downloads=[],metrics={};
 function s(k){return (v[k]==null?'':String(v[k])).trim();}
 function n(k){var x=parseFloat(v[k]);return isNaN(x)?0:x;}
 function lines(t){return String(t||'').split(/\n+/).map(function(x){return x.trim();}).filter(Boolean);}
 function esc(t){return String(t||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
 function csvCell(t){t=String(t==null?'':t);return /[",\n]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t;}
 function toCSV(rows){return rows.map(function(r){return r.map(csvCell).join(',');}).join('\n');}
 function dl(filename,content,mime){downloads.push({filename:filename,content:content,mime:mime||'text/plain'});}
 function sec(h,body){sections.push({h:h,body:body});}
 function money(x){return '₹'+Number(x||0).toLocaleString('en-IN');}
 function digits(t){return String(t||'').replace(/\D/g,'');}
 function phoneOf(t){var m=String(t||'').match(/(?:\+?91[\s-]?)?[6-9]\d{9}\b/);return m?digits(m[0]).replace(/^91(?=\d{10}$)/,''):'';}
 function handleOf(t){var m=String(t||'').match(/@[\w.]{2,30}/);return m?m[0].toLowerCase():'';}
 function emailOf(t){var m=String(t||'').match(/[\w.+-]+@[\w-]+\.[\w.]+/);return m?m[0]:'';}
 function wa(num,msg){var d=digits(num);if(d.length===10)d='91'+d;return 'https://wa.me/'+d+(msg?'?text='+encodeURIComponent(msg):'');}
 function parseItems(t){return lines(t).map(function(l){var p=l.split('|').map(function(x){return x.trim();});
   var price=parseFloat(String(p[1]||'').replace(/[^\d.]/g,''))||0;
   return {name:p[0]||'',price:price,note:p[2]||''};}).filter(function(x){return x.name;});}
 function htmlPage(title,bodyCss,body){return '<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8">'
   +'<meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title>'
   +'<style>body{font-family:system-ui,sans-serif;margin:0;background:#fafafa;color:#171717}'+bodyCss+'</style></head><body>'+body
   +'<footer style="text-align:center;padding:20px;color:#666;font-size:13px">Made with a free tool by <a href="https://alltoolfree.site">Sajidur</a> · Grow on Instagram: <a href="https://growinsta.alltoolfree.site">30-day plan ebook</a></footer></body></html>';}
 function sentences(t){return String(t||'').replace(/\s+/g,' ').match(/[^.!?]+[.!?]+|[^.!?]+$/g)||[];}
 function keywords(t){var stop='the a an and or to of in is hai ki ka ke ko se me mein bhi nahi ye wo for with your you this that are was will can'.split(' ');
   var freq={};String(t||'').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,' ').split(/\s+/).forEach(function(w){
   if(w.length>3&&stop.indexOf(w)<0)freq[w]=(freq[w]||0)+1;});
   return Object.keys(freq).sort(function(a,b){return freq[b]-freq[a];}).slice(0,8);}
 var title='',summary='';
 switch(slug){
 case 'opendmlead':{
   var seen={},leads=[];
   lines(s('chats')).forEach(function(l){
     var ph=phoneOf(l),hd=handleOf(l),em=emailOf(l);
     var name=l.replace(/@[\w.]+/,'').replace(/(?:\+?91[\s-]?)?[6-9]\d{9}/,'').replace(/[\w.+-]+@[\w-]+\.[\w.]+/,'')
       .replace(/\b(interested|price|details|please|hi|hello|send|want|course|info|in|for|the|chahiye)\b/gi,'').replace(/[,:|-]+/g,' ').replace(/\s+/g,' ').trim();
     var key=ph||hd||em||name.toLowerCase(); if(!key||seen[key])return; seen[key]=1;
     var intent=/price|cost|fees|kitna/i.test(l)?'asked price':/interested|want|join|buy|order/i.test(l)?'interested':/details|info|batao/i.test(l)?'asked details':'general';
     leads.push({name:name||hd||'Lead',phone:ph,handle:hd,email:em,intent:intent,raw:l});});
   metrics.leadsFound=leads.length;
   var offer=s('offer')||'our offer',me=s('yourName')||'us';
   var rows=[['name','phone','handle','email','intent','whatsapp_link']];
   var msgs=leads.map(function(L,i){
     var msg='Hi '+(L.name.split(' ')[0]||'there')+'! '+(me)+' here. You asked about '+offer+'. '
       +(L.intent==='asked price'?'Price and full details bhej raha hu — koi doubt ho to yahi reply kar do.':'Details bhej raha hu, 2 min me check kar lo.')
       +' Reply YES and I will send everything.';
     rows.push([L.name,L.phone,L.handle,L.email,L.intent,L.phone?wa(L.phone,msg):'']);
     return (i+1)+'. '+L.name+(L.phone?' ('+L.phone+')':'')+(L.handle?' '+L.handle:'')+' ['+L.intent+']\n'+msg+(L.phone?'\nSend: '+wa(L.phone,msg):'');});
   sec('Leads found ('+leads.length+', deduped)',msgs.join('\n\n')||'No leads parsed. Paste one lead per line with name, number or @handle.');
   dl('leads.csv',toCSV(rows),'text/csv'); dl('whatsapp-followups.txt',msgs.join('\n\n'));
   title='DM leads extracted';summary=leads.length+' unique leads with WhatsApp follow-up messages + CSV.';break;}
 case 'openreelclipper':{
   var raw=s('transcript'),cues=[];
   var blocks=raw.split(/\n\s*\n/);
   blocks.forEach(function(b){var m=b.match(/(\d{1,2}:\d{2}(?::\d{2})?)[,.](\d{1,3})\s*-->\s*(\d{1,2}:\d{2}(?::\d{2})?)[,.](\d{1,3})/);
     if(!m)return;function toSec(t){var p=t.split(':').map(Number);return p.length===3?p[0]*3600+p[1]*60+p[2]:p[0]*60+p[1];}
     var text=b.split(/\n/).filter(function(l){return l.indexOf('-->')<0&&!/^\d+$/.test(l.trim())&&l.trim()!=='WEBVTT';}).join(' ').trim();
     if(text)cues.push({start:toSec(m[1]),end:toSec(m[3]),text:text});});
   if(!cues.length){ // plain transcript fallback: sentence chunks, timing estimated at 2.5 words/sec (labelled)
     var t=0;sentences(raw).forEach(function(sn){var w=sn.trim().split(/\s+/).length;var d=Math.max(2,w/2.5);
       cues.push({start:t,end:t+d,text:sn.trim()});t+=d;});
     sec('Note','No SRT/VTT timestamps found, so timings are ESTIMATED from word count (2.5 words/sec). Paste an SRT/VTT for exact cuts.');}
   var target=Math.max(10,n('clipSeconds')||35);
   function hookScore(t){var sc=0;
     if(/(secret|nobody|never|stop|mistake|truth|why|how|free|galti|koi nahi|ruk)/i.test(t))sc+=3;
     if(/\d/.test(t))sc+=2; if(t.indexOf('?')>=0)sc+=2;
     if(/(you|aap|tum|your)/i.test(t))sc+=1; return sc;}
   var wins=[];
   for(var i=0;i<cues.length;i++){var j=i,txt='';
     while(j<cues.length&&(cues[j].end-cues[i].start)<target){txt+=' '+cues[j].text;j++;}
     if(j===i)j=i+1;
     wins.push({start:cues[i].start,end:cues[j-1].end,text:txt.trim(),score:hookScore(txt)+Math.min(3,(j-i)/4)});}
   wins.sort(function(a,b){return b.score-a.score;});
   var picked=[];
   wins.forEach(function(w){if(picked.length>=8)return;
     if(picked.some(function(p){return w.start<p.end&&w.end>p.start;}))return;picked.push(w);});
   picked.sort(function(a,b){return a.start-b.start;});
   function ts(x){var m=Math.floor(x/60),ss=Math.floor(x%60);return m+':'+(ss<10?'0':'')+ss;}
   var vf=s('videoFile')||'video.mp4';
   var cmds=picked.map(function(w,i){return 'ffmpeg -ss '+w.start.toFixed(1)+' -to '+w.end.toFixed(1)+' -i "'+vf+'" -c copy clip-'+(i+1)+'.mp4';});
   metrics.cues=cues.length;metrics.clips=picked.length;
   sec('Best clip segments',picked.map(function(w,i){return 'Clip '+(i+1)+': '+ts(w.start)+' → '+ts(w.end)
     +' ('+Math.round(w.end-w.start)+'s, hook score '+Math.round(w.score*10)/10+')\n"'+w.text.slice(0,220)+'"';}).join('\n\n')||'No segments found.');
   sec('ffmpeg cut commands (run in the video folder)',cmds.join('\n'));
   dl('clip-commands.txt',cmds.join('\n')); dl('clips.csv',toCSV([['clip','start_sec','end_sec','duration','hook_score','text']]
     .concat(picked.map(function(w,i){return [i+1,w.start.toFixed(1),w.end.toFixed(1),Math.round(w.end-w.start),Math.round(w.score*10)/10,w.text];}))),'text/csv');
   title='Clip segments found';summary=picked.length+' non-overlapping clips from '+cues.length+' transcript cues, with ffmpeg commands.';break;}
 case 'openhinglishcaptions':{
   var words=s('text').replace(/\s+/g,' ').split(' ').filter(Boolean);
   var per=Math.max(3,Math.min(12,n('wordsPerCaption')||7)),t0=n('startSec')||0;
   var chunks=[];for(var i=0;i<words.length;i+=per)chunks.push(words.slice(i,i+per));
   function srtTime(x){var h=Math.floor(x/3600),m=Math.floor(x%3600/60),ss=Math.floor(x%60),ms=Math.round((x%1)*1000);
     function p2(a){return (a<10?'0':'')+a;}return p2(h)+':'+p2(m)+':'+p2(ss)+','+('00'+ms).slice(-3);}
   var cur=t0,srt='',preview=[];
   chunks.forEach(function(c,idx){var dur=Math.max(1.2,c.length/2.5); // ~2.5 words/sec speaking pace
     var half=Math.ceil(c.length/2);
     var line=c.length>5?c.slice(0,half).join(' ')+'\n'+c.slice(half).join(' '):c.join(' ');
     srt+=(idx+1)+'\n'+srtTime(cur)+' --> '+srtTime(cur+dur)+'\n'+line+'\n\n';
     preview.push(srtTime(cur).slice(3,8)+'  '+c.join(' '));cur+=dur;});
   metrics.captions=chunks.length;metrics.totalSeconds=Math.round(cur-t0);
   sec('Caption preview (timing at ~2.5 words/sec speaking pace)',preview.join('\n'));
   dl('captions.srt',srt);dl('captions.txt',preview.join('\n'));
   title='Captions ready';summary=chunks.length+' timed captions, ~'+Math.round(cur-t0)+'s total. Download captions.srt and import into CapCut/Premiere.';break;}
 case 'opencarouselmaker':{
   var pts=lines(s('points')),topic=s('topic')||'My carousel',handle=s('handle')||'',cta=s('cta')||'Follow for more';
   var slides=[{h:topic,b:'Swipe →'}].concat(pts.map(function(p,i){return {h:(i+1)+'. '+p.split(/[.:]/)[0],b:p};}))
     .concat([{h:cta,b:handle+' · Save this post'}]);
   metrics.slides=slides.length;
   var longOnes=pts.filter(function(p){return p.length>140;}).length;
   var body='<div class="deck">'+slides.map(function(sl,i){return '<section class="slide"><div class="num">'+(i+1)+'/'+slides.length
     +'</div><h1>'+esc(sl.h)+'</h1><p>'+esc(sl.b)+'</p><div class="foot">'+esc(handle)+'</div></section>';}).join('')+'</div>';
   var css='.deck{display:flex;flex-direction:column;gap:24px;align-items:center;padding:24px}'
     +'.slide{width:min(540px,94vw);aspect-ratio:4/5;background:linear-gradient(150deg,#db2777,#7c3aed);color:#fff;border-radius:22px;'
     +'padding:44px 38px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;position:relative}'
     +'.slide h1{font-size:40px;line-height:1.15;margin:0 0 18px}.slide p{font-size:21px;line-height:1.5;opacity:.95}'
     +'.num{position:absolute;top:20px;right:24px;opacity:.8;font-weight:700}.foot{position:absolute;bottom:20px;left:38px;opacity:.85}';
   sec('Slide plan ('+slides.length+' slides, 4:5)',slides.map(function(sl,i){return 'Slide '+(i+1)+': '+sl.h+' — '+sl.b;}).join('\n')
     +(longOnes?'\n\nNote: '+longOnes+' point(s) over 140 chars may overflow a slide — shorten them.':''));
   dl('carousel.html',htmlPage(topic,css,body),'text/html');
   dl('carousel-text.txt',slides.map(function(sl,i){return 'SLIDE '+(i+1)+'\n'+sl.h+'\n'+sl.b;}).join('\n\n'));
   title='Carousel deck ready';summary=slides.length+' slides. Open carousel.html and screenshot each slide, or print to PDF.';break;}
 case 'openhookscript':{
   var niche=s('niche')||'your niche',topic=s('topic')||'this topic',pain=s('pain')||'struggling';
   var hooks=['Nobody in '+niche+' tells you this about '+topic+'.',
     'Stop doing '+topic+' wrong — '+pain+' is the real reason.',
     '3 '+topic+' mistakes keeping you stuck ('+pain+' edition).',
     'I wasted 6 months on '+topic+'. Learn from my galti.',
     'Why does '+topic+' work for everyone except you?',
     'POV: you finally fix '+topic+' without spending money.',
     'The '+topic+' truth '+niche+' gurus hide from you.',
     'Agar '+pain+' hai, to ye '+topic+' video tumhare liye hai.',
     'Do this for 7 days and watch your '+topic+' change.',
     '1 minute me samjho: '+topic+' ka pura game.'];
   var secs=s('duration').indexOf('60')>=0?60:s('duration').indexOf('45')>=0?45:30;
   function script(hook,style){return 'HOOK (0-3s): '+hook
     +'\nPROBLEM (3-'+Math.round(secs*0.3)+'s): "'+pain+' — ye problem har '+niche+' beginner ko hoti hai. Reason simple hai, lekin koi batata nahi."'
     +'\nVALUE ('+Math.round(secs*0.3)+'-'+Math.round(secs*0.8)+'s): "Step 1: '+topic+' ka basics fix karo. Step 2: roz ek chhota action, consistency > motivation. Step 3: jo kaam kare use repeat karo, jo na kare use band." ('+style+')'
     +'\nPAYOFF + CTA ('+Math.round(secs*0.8)+'-'+secs+'s): "7 din ye karo, phir comment me batao result. Save kar lo, aur follow karo daily '+niche+' tips ke liye."';}
   metrics.hooks=hooks.length;
   sec('10 hooks for '+topic,hooks.map(function(h,i){return (i+1)+'. '+h;}).join('\n'));
   sec('Script A — direct',script(hooks[0],'bolte hue camera ki taraf dekho, har step pe text overlay'));
   sec('Script B — story',script(hooks[3],'apni galti se shuru karo, phir fix dikhao'));
   sec('Script C — Hinglish',script(hooks[7],'dost ko samjhane wale tone me bolo'));
   dl('hooks-and-scripts.txt',hooks.join('\n')+'\n\n'+script(hooks[0],'direct')+'\n\n'+script(hooks[7],'hinglish'));
   title='Hooks + scripts ready';summary='10 hooks and 3 timed '+secs+'s scripts for '+topic+'.';break;}
 case 'openpainminer':{
   var cs=lines(s('comments'));metrics.comments=cs.length;
   var themes={price:['price','cost','fees','kitna','charge','rate'],link:['link','where','kahan','send'],
     howToStart:['how','kaise','start','begin','shuru'],trust:['real','fake','scam','proof','result','genuine'],
     time:['time','kitne din','days','fast','jaldi'],language:['hindi','english','language','samajh'],
     quality:['best','good','review','worth','acha']};
   var counts={},examples={};
   cs.forEach(function(c){var low=c.toLowerCase();Object.keys(themes).forEach(function(k){
     if(themes[k].some(function(w){return low.indexOf(w)>=0;})){counts[k]=(counts[k]||0)+1;
       (examples[k]=examples[k]||[]).push(c);}});});
   var ranked=Object.keys(counts).sort(function(a,b){return counts[b]-counts[a];});
   var wordFreq=keywords(cs.join(' '));
   var ideaMap={price:'Reel: "'+(s('niche')||'Is kaam')+' ka asli price koi kyun nahi batata" — transparent rate breakdown',
     link:'Reel + pinned comment with clear link/DM keyword — people are asking, make it one tap',
     howToStart:'Reel: "Zero se start kaise karein — 3 steps" beginner guide',
     trust:'Reel: proof/results dikhao — before-after, screenshots, honest numbers',
     time:'Reel: "Result kitne din me aata hai — sach ye hai" expectation setting',
     language:'Reel Hinglish me banao — audience ko language barrier hai',
     quality:'Reel: honest review/comparison — "worth hai ya nahi"'};
   sec('Pain clusters (from '+cs.length+' comments)',ranked.map(function(k){
     return k+': '+counts[k]+' comments ('+Math.round(counts[k]/Math.max(1,cs.length)*100)+'%)\n  e.g. "'+examples[k][0]+'"';}).join('\n')||'No known pain keywords found — paste more comments.');
   sec('Most repeated words',wordFreq.join(', '));
   sec('Ranked reel ideas',ranked.map(function(k,i){return (i+1)+'. '+ideaMap[k];}).join('\n'));
   var qs=cs.filter(function(c){return c.indexOf('?')>=0;});
   metrics.questions=qs.length;
   if(qs.length)sec('Questions people asked ('+qs.length+')',qs.slice(0,15).join('\n'));
   dl('pain-report.txt',ranked.map(function(k){return k+': '+counts[k];}).join('\n')+'\n\n'+ranked.map(function(k){return ideaMap[k];}).join('\n'));
   title='Pain mining done';summary=cs.length+' comments clustered into '+ranked.length+' pain themes with ranked reel ideas.';break;}
 case 'openmediakit':{
   var fol=n('followers'),views=n('avgViews'),er=n('engagementRate');
   var base=fol*0.02*(er>=4?1.5:er>=2?1:0.6);
   var viewBonus=views>fol&&fol>0?1.3:1;
   var rate=Math.round(base*viewBonus/50)*50;
   metrics.estimatedRate=rate;
   var body='<main style="max-width:760px;margin:0 auto;padding:36px 22px">'
     +'<h1 style="font-size:38px;margin:0">'+esc(s('name')||'Creator')+'</h1>'
     +'<p style="color:#db2777;font-weight:700;font-size:19px">'+esc(s('handle'))+' · '+esc(s('niche'))+'</p>'
     +'<div style="display:flex;gap:14px;flex-wrap:wrap;margin:26px 0">'
     +[['Followers',fol.toLocaleString('en-IN')],['Avg reel views',views.toLocaleString('en-IN')],['Engagement',er+'%']]
       .map(function(x){return '<div style="background:#fff;border:1px solid #eee;border-radius:14px;padding:18px 24px"><div style="font-size:28px;font-weight:800">'+x[1]+'</div><div style="color:#666">'+x[0]+'</div></div>';}).join('')
     +'</div><h2>Audience</h2><p>'+esc(s('audience')||'—')+'</p>'
     +(s('pastBrands')?'<h2>Past brand work</h2><p>'+esc(s('pastBrands'))+'</p>':'')
     +'<h2>Rate card (estimate)</h2><p>1 reel: <b>'+money(rate)+'</b> · 1 story set: <b>'+money(Math.round(rate*0.4/50)*50)+'</b> · 1 carousel: <b>'+money(Math.round(rate*0.7/50)*50)+'</b></p>'
     +'<p style="color:#666;font-size:14px">Rates are a rough estimate from followers + engagement. Final quote depends on deliverables and usage rights.</p>'
     +'<h2>Contact</h2><p><b>'+esc(s('contact')||'DM on Instagram')+'</b></p></main>';
   sec('Rate estimate (labelled estimate)','1 reel ≈ '+money(rate)+' · story set ≈ '+money(Math.round(rate*0.4/50)*50)
     +' · carousel ≈ '+money(Math.round(rate*0.7/50)*50)
     +'\nFormula: followers × 2% × engagement factor'+(viewBonus>1?' × 1.3 (views exceed followers)':'')+'. Niche and views move real rates a lot — negotiate from here, not below.');
   sec('Brand outreach DM','Hi! Main '+(s('name')||'creator')+' ('+s('handle')+'), '+s('niche')+' creator. '
     +fol.toLocaleString('en-IN')+' followers, avg '+views.toLocaleString('en-IN')+' reel views, '+er+'% engagement. '
     +'Aapke brand ke liye ek reel idea hai — media kit bhej du?');
   dl('media-kit.html',htmlPage((s('name')||'Creator')+' — Media Kit','',body),'text/html');
   title='Media kit ready';summary='Downloadable media kit page + rate estimate '+money(rate)+'/reel (estimate).';break;}
 case 'openfakeengagement':{
   var fol=n('followers'),likes=n('avgLikes'),com=n('avgComments'),views=n('avgViews');
   var er=fol>0?Math.round((likes+com)/fol*1000)/10:0;
   var commentRatio=likes>0?Math.round(com/likes*1000)/10:0;
   var viewRatio=fol>0?Math.round(views/fol*100):0;
   var flags=[],score=100;
   if(fol>10000&&er<1){flags.push('Big audience ('+fol.toLocaleString('en-IN')+') but engagement under 1% — classic bought/ghost signal.');score-=35;}
   else if(er>=3)flags.push('Engagement '+er+'% looks healthy for this size.');
   else if(er>0&&er<1.5){flags.push('Engagement '+er+'% is low — audience may be inactive or bought.');score-=20;}
   if(likes>0&&commentRatio<0.5){flags.push('Comments are only '+commentRatio+'% of likes — bought likes rarely come with real comments.');score-=20;}
   if(views>0&&viewRatio<5){flags.push('Avg views are only '+viewRatio+'% of followers — followers are not watching.');score-=20;}
   else if(viewRatio>=50)flags.push('Views = '+viewRatio+'% of followers — real reach.');
   if(n('following')>fol&&fol>0){flags.push('Following more than followers — follow-for-follow growth.');score-=10;}
   if(n('posts')>0&&n('posts')<10&&fol>50000){flags.push('Huge followers with under 10 posts — sudden/unearned growth signal.');score-=15;}
   score=Math.max(0,score);metrics.engagementRate=er;metrics.qualityScore=score;
   var verdict=score>=75?'Likely real audience':score>=50?'Mixed — verify before paying':'High fake/ghost risk';
   sec('ESTIMATE ONLY — from public numbers you entered, not Instagram internal data',
     'Engagement rate: '+er+'%\nComments vs likes: '+commentRatio+'%\nViews vs followers: '+viewRatio+'%\nQuality score (estimate): '+score+'/100 — '+verdict);
   sec('Signals',flags.join('\n')||'Not enough numbers entered.');
   sec('Before paying for a collab','Ask for Insights screenshots (reach, audience city/age, story views). Real creators share them; fake ones refuse.');
   dl('engagement-check.txt','Handle: '+s('handle')+'\nER: '+er+'%\nQuality score (estimate): '+score+'/100\n'+flags.join('\n'));
   title='Engagement quality estimate';summary=verdict+' ('+score+'/100 estimate). Public numbers only — verify with Insights screenshots.';break;}
 case 'openbiolinkshop':{
   var items=parseItems(s('products')),num=s('whatsapp');
   metrics.products=items.length;
   var cards=items.map(function(it){var msg='Hi '+(s('shop')||'')+'! Mujhe "'+it.name+'" order karna hai ('+money(it.price)+'). Details bhej dijiye.';
     return '<div style="background:#fff;border:1px solid #eee;border-radius:16px;padding:20px;margin:14px 0;display:flex;justify-content:space-between;gap:14px;align-items:center">'
       +'<div><div style="font-weight:800;font-size:19px">'+esc(it.name)+'</div>'
       +(it.note?'<div style="color:#666">'+esc(it.note)+'</div>':'')
       +'<div style="color:#16a34a;font-weight:800;font-size:18px;margin-top:6px">'+money(it.price)+'</div></div>'
       +'<a href="'+wa(num,msg)+'" style="background:#25d366;color:#fff;text-decoration:none;font-weight:800;padding:13px 20px;border-radius:11px;white-space:nowrap">Order on WhatsApp</a></div>';}).join('');
   var body='<main style="max-width:640px;margin:0 auto;padding:34px 20px"><h1 style="margin:0;font-size:34px">'+esc(s('shop')||'My Shop')
     +'</h1><p style="color:#666;font-size:17px">'+esc(s('tagline'))+'</p>'+cards
     +'<p style="text-align:center;margin-top:22px"><a href="'+wa(num,'Hi! Mujhe kuch puchna hai.')+'" style="color:#16a34a;font-weight:800">Chat on WhatsApp →</a></p></main>';
   sec('Products parsed ('+items.length+')',items.map(function(it){return it.name+' — '+money(it.price)+(it.note?' ('+it.note+')':'');}).join('\n')
     ||'No products parsed. Format: name | price | note');
   sec('How to use','Download shop.html, host it free (Netlify Drop / GitHub Pages / Cloudflare Pages), put that link in your Instagram bio. Every Order button opens WhatsApp with the product pre-filled.');
   dl('shop.html',htmlPage(s('shop')||'Shop','',body),'text/html');
   title='Bio-link shop ready';summary=items.length+' products with WhatsApp order buttons. Host shop.html free and link it in bio.';break;}
 case 'openstoryleads':{
   var seen2={},leads2=[];
   lines(s('replies')).forEach(function(l){var ph=phoneOf(l),hd=handleOf(l);
     var key=ph||hd||l.toLowerCase();if(seen2[key])return;seen2[key]=1;
     var hot=/yes|interested|send|price|details|chahiye|link/i.test(l);
     leads2.push({handle:hd,phone:ph,hot:hot,raw:l});});
   leads2.sort(function(a,b){return (b.hot?1:0)-(a.hot?1:0);});
   metrics.leads=leads2.length;metrics.hot=leads2.filter(function(x){return x.hot;}).length;
   var offer2=s('offer')||'the offer';
   var script='Hi! Story pe aapne '+offer2+' me interest dikhaya tha. Details bhej raha hu — '
     +'koi doubt ho to yahi puch lo. Chaho to main price + next step bhi bhej du?';
   sec('Leads ('+leads2.length+', hot first)',leads2.map(function(L,i){return (i+1)+'. '+(L.hot?'🔥 ':'')
     +(L.handle||'')+(L.phone?' '+L.phone:'')+' — "'+L.raw+'"';}).join('\n'));
   sec('Follow-up DM (send within 1 hour of the story)',script);
   dl('story-leads.csv',toCSV([['handle','phone','hot','raw_reply']].concat(leads2.map(function(L){
     return [L.handle,L.phone,L.hot?'yes':'no',L.raw];}))),'text/csv');
   dl('follow-up-dm.txt',script);
   title='Story leads cleaned';summary=leads2.length+' leads ('+metrics.hot+' hot) + CSV + follow-up DM.';break;}
 case 'opendmbooking':{
   var date=s('date'),sh=n('startHour')||10,eh=n('endHour')||18,slot=Math.max(10,n('slotMins')||30);
   var slots=[];for(var m=sh*60;m+slot<=eh*60;m+=slot){
     function fmt(x){var h=Math.floor(x/60),mm=x%60;var ap=h>=12?'PM':'AM';var h12=h%12||12;
       return h12+':'+(mm<10?'0':'')+mm+' '+ap;}
     slots.push({start:m,end:m+slot,label:fmt(m)+' – '+fmt(m+slot)});}
   metrics.slots=slots.length;
   var svc=s('service')||'appointment';
   sec('Available slots on '+date+' ('+slots.length+')',slots.map(function(x,i){return (i+1)+'. '+x.label;}).join('\n'));
   sec('DM to send customers','Hi! '+svc+' ke liye '+date+' ko ye slots available hain:\n'
     +slots.slice(0,10).map(function(x,i){return (i+1)+'. '+x.label;}).join('\n')
     +'\nJo slot chahiye uska number reply kar do, main confirm kar dunga. — '+(s('yourName')||''));
   var first=slots[0];
   var ics='BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//OpenDMBooking//EN\n';
   if(first&&/^\d{4}-\d{2}-\d{2}$/.test(date)){
     function icsTime(mins){var d=date.replace(/-/g,'');var h=Math.floor(mins/60),mm=mins%60;
       return d+'T'+(h<10?'0':'')+h+(mm<10?'0':'')+mm+'00';}
     slots.forEach(function(x,i){ics+='BEGIN:VEVENT\nUID:slot-'+i+'-'+date+'@opendmbooking\nDTSTART:'+icsTime(x.start)
       +'\nDTEND:'+icsTime(x.end)+'\nSUMMARY:'+svc+' slot '+(i+1)+(s('customerName')?' — '+s('customerName'):'')
       +'\nEND:VEVENT\n';});}
   ics+='END:VCALENDAR\n';
   sec('Confirmation DM','Done '+(s('customerName')||'')+'! Aapka '+svc+' '+date+' ko confirm hai. '
     +'10 min pehle aa jana / join kar lena. Reschedule chahiye to yahi bata do.');
   dl('booking-slots.ics',ics,'text/calendar');
   dl('booking-dm.txt',slots.map(function(x){return x.label;}).join('\n'));
   title='Booking slots ready';summary=slots.length+' slots on '+date+' + customer DM + .ics calendar file.';break;}
 case 'openquotereply':{
   var items2=parseItems(s('items'));metrics.items=items2.length;
   var list=items2.map(function(it){return '• '+it.name+' — '+money(it.price);}).join('\n');
   var cheapest=items2.slice().sort(function(a,b){return a.price-b.price;})[0];
   var replies={
     'Price ask':'Hi! '+(s('business')||'Humari')+' price list ye rahi:\n'+list+'\n'+(s('delivery')||'')
       +'\nKaunsa wala chahiye? Main abhi book kar deta hu.',
     'Quotation':'Quotation — '+(s('business')||'')+'\n'+list+'\nValidity: '+(s('validity')||'this week')
       +'\n'+(s('delivery')||'')+'\nConfirm karne ke liye bas YES reply karo.',
     'Discount ask':'Samajh sakta hu, budget sabka hota hai. Price already best rakha hai kyunki quality pe compromise nahi karte. '
       +(cheapest?'Start karne ke liye '+cheapest.name+' ('+money(cheapest.price)+') best rahega. ':'')
       +'Aaj confirm karo to main priority slot de dunga.',
     'Bulk / combo':'2 ya zyada items lete ho to combo price bana dunga. Kaun kaun se chahiye, batao — total calculate karke bhejta hu.',
     'Follow-up (no reply)':'Hi! Kal price list bheji thi. Koi doubt hai to puch lo, bina pressure. '
       +(s('validity')?'Offer '+s('validity')+' tak hai.':'')};
   Object.keys(replies).forEach(function(k){sec(k,replies[k]);});
   dl('quote-replies.txt',Object.keys(replies).map(function(k){return '## '+k+'\n'+replies[k];}).join('\n\n'));
   title='Quote replies ready';summary=items2.length+' rate-card items turned into 5 copy-paste DM replies.';break;}
 case 'opensearchdemand':{
   var seed=(s('seed')||'').toLowerCase(),niche2=s('niche')||'',city=s('city')||'';
   var suffixes=['for beginners','at home','tips','mistakes','plan','diet','workout','course','near me','india','hindi me','kaise kare','results','transformation','for women','for men','without gym','fast','daily routine','challenge'];
   var prefixes=['best','easy','free','how to','top','simple'];
   var vars=[];
   suffixes.forEach(function(x){vars.push(seed+' '+x);});
   prefixes.forEach(function(x){vars.push(x+' '+seed);});
   if(city){vars.push(seed+' in '+city.toLowerCase());vars.push(seed+' '+city.toLowerCase());}
   if(niche2)vars.push(seed+' by '+niche2.toLowerCase());
   var firstLines=vars.slice(0,10).map(function(x){return x.replace(/\b\w/g,function(c){return c.toUpperCase();})+' — ye galti mat karna 👇';});
   var tags=vars.slice(0,15).map(function(x){return '#'+x.replace(/[^a-z0-9]+/g,'');});
   metrics.variations=vars.length;
   sec('Honest note','These are generated keyword variations from your seed — not live Instagram search-volume data. Use them in name field, bio and caption first lines, then check Instagram search suggestions yourself to confirm demand.');
   sec('Keyword variations ('+vars.length+')',vars.join('\n'));
   sec('Caption first lines (SEO)',firstLines.join('\n'));
   sec('Hashtags from keywords',tags.join(' '));
   sec('Name field suggestion','Your Name | '+seed.replace(/\b\w/g,function(c){return c.toUpperCase();})+(city?' '+city:''));
   dl('keywords.csv',toCSV([['keyword']].concat(vars.map(function(x){return [x];}))),'text/csv');
   title='Search keywords generated';summary=vars.length+' keyword variations + caption first lines + hashtags.';break;}
 case 'opencovermaker':{
   var t=s('title')||'My Reel';
   var clean=t.replace(/\s+/g,' ').trim();
   var words2=clean.split(' ');
   var opts=[];
   opts.push(words2.slice(0,5).join(' ').toUpperCase());
   var numMatch=clean.match(/\d+\s*\w*/);
   if(numMatch)opts.push((numMatch[0]+' '+words2.filter(function(w){return !/\d/.test(w);}).slice(0,3).join(' ')).toUpperCase());
   opts.push(words2.slice(0,3).join(' ').toUpperCase()+'?');
   var kw3=keywords(clean);if(kw3.length>=2)opts.push((kw3[0]+' '+kw3[1]+' TRUTH').toUpperCase());
   opts.push(clean.length<=34?clean.toUpperCase():words2.slice(0,4).join(' ').toUpperCase()+'…');
   opts=opts.filter(function(x,i){return x&&opts.indexOf(x)===i;});
   function readScore(x){var w=x.split(' ').length;var sc=100;
     if(w>6)sc-=(w-6)*12; if(x.length>38)sc-=(x.length-38)*2; if(/\d/.test(x))sc+=5;
     return Math.max(0,Math.min(100,sc));}
   metrics.options=opts.length;
   sec('Cover text options (readability score)',opts.map(function(o,i){
     return (i+1)+'. "'+o+'" — '+o.split(' ').length+' words, '+o.length+' chars, readability '+readScore(o)+'/100';}).join('\n')
     +'\nRule: max 5-6 words, big bold text, face visible, readable at grid size.');
   var best=opts.slice().sort(function(a,b){return readScore(b)-readScore(a);})[0]||clean.toUpperCase();
   var body2='<main style="display:flex;justify-content:center;padding:30px"><div style="width:min(450px,94vw);aspect-ratio:4/5;'
     +'background:linear-gradient(160deg,#111,#db2777);color:#fff;border-radius:20px;display:flex;flex-direction:column;'
     +'justify-content:center;padding:40px;box-sizing:border-box;text-align:center">'
     +'<div style="font-size:46px;font-weight:900;line-height:1.12">'+esc(best)+'</div>'
     +'<div style="margin-top:22px;opacity:.9;font-weight:700">'+esc(s('handle'))+(s('niche')?' · '+esc(s('niche')):'')+'</div></div></main>';
   dl('cover.html',htmlPage('Reel Cover','',body2),'text/html');
   title='Cover options ready';summary=opts.length+' cover texts scored; best: "'+best+'". HTML cover exported.';break;}
 case 'opencontentcalendar':{
   var niche3=s('niche')||'your niche',goal=s('goal')||'followers';
   var ppw=Math.max(1,Math.min(7,n('postsPerWeek')||4));
   var start=/^\d{4}-\d{2}-\d{2}$/.test(s('startDate'))?new Date(s('startDate')+'T00:00:00'):new Date();
   var formats=['Reel: mistake/myth hook','Reel: 3-step tutorial','Carousel: checklist','Reel: before/after',
     'Reel: beginner guide','Carousel: myths vs truth','Reel: day in the life','Story series: poll + Q&A'];
   var angles=['beginners ki 3 galtiyan','koi nahi batata ye baat','zero se start kaise karein','mera honest result',
     'sasta vs sahi tareeka','7 din challenge','sawal jawab: sabse common doubt','pehle aur ab'];
   var rows3=[['date','day','type','format','hook','cta']],planLines=[];
   var postCount=0;
   for(var d=0;d<30;d++){var dt=new Date(start.getTime()+d*86400000);
     var iso=dt.toISOString().slice(0,10);
     var isPost=(d%7)<ppw;
     var fmt=isPost?formats[postCount%formats.length]:'Engage: reply comments + 3 stories';
     var hook=isPost?niche3+': '+angles[postCount%angles.length]:'Story poll: '+niche3+' me sabse badi dikkat kya hai?';
     var cta=goal==='sales'?'DM keyword for link/price':goal==='brand deals'?'Save + share':'Follow for daily '+niche3+' tips';
     if(isPost)postCount++;
     rows3.push([iso,'Day '+(d+1),isPost?'post':'engage',fmt,hook,cta]);
     planLines.push(iso+' [Day '+(d+1)+'] '+fmt+' — '+hook);}
   metrics.postsPlanned=postCount;
   sec('30-day calendar ('+postCount+' posts, goal: '+goal+')',planLines.join('\n'));
   dl('content-calendar.csv',toCSV(rows3),'text/csv');
   title='Content calendar ready';summary='30 days planned, '+postCount+' posts, CSV exported.';break;}
 case 'openreviewpost':{
   var biz=s('business')||'hum',cust=s('customer')||'Customer',rev=s('review'),stars='★'.repeat(parseInt(s('rating'))||5);
   var caption=stars+' "'+rev+'"\n— '+cust+'\n\nDhanyavaad '+cust+'! Aapka bharosa hi '+biz+' ki asli kamai hai. 🙏\n'
     +'Aap bhi try karna chahte ho? DM karo "START" aur hum details bhej denge.\n'+(s('handle')||'')
     +'\n#customerreview #happycustomer #'+biz.replace(/[^a-zA-Z0-9]/g,'').toLowerCase();
   sec('Post caption',caption);
   sec('Story text',stars+'\n"'+rev.slice(0,120)+'"\n— '+cust+'\n\nAapka review bhi yaha aa sakta hai 👇 DM "START"');
   sec('Thank-you DM','Hi '+cust+'! Itne pyaare review ke liye dil se thanks 🙏 '
     +'Aapke review ko hum post kar rahe hain. Koi dost ko bhi zarurat ho to share kar dena, bahut help hogi.');
   dl('review-post.txt',caption);
   title='Review post ready';summary='Caption, story text and thank-you DM generated from the review.';break;}
 case 'opencollabmatch':{
   var creators=lines(s('creators')).map(function(l){var p=l.split('|').map(function(x){return x.trim();});
     return {handle:p[0]||'',niche:(p[1]||'').toLowerCase(),followers:parseFloat(String(p[2]||'').replace(/[^\d.]/g,''))||0,city:(p[3]||'').toLowerCase()};})
     .filter(function(c){return c.handle;});
   var myNiche=s('yourNiche').toLowerCase(),myFol=n('yourFollowers'),myCity=s('yourCity').toLowerCase();
   creators.forEach(function(c){var sc=0,reasons=[];
     if(myNiche&&c.niche&&(c.niche.indexOf(myNiche.split(' ')[0])>=0||myNiche.indexOf(c.niche.split(' ')[0])>=0)){sc+=40;reasons.push('same niche');}
     if(myFol>0&&c.followers>0){var ratio=c.followers/myFol;
       if(ratio>=0.5&&ratio<=2.5){sc+=30;reasons.push('similar size ('+ratio.toFixed(1)+'x)');}
       else if(ratio>2.5&&ratio<=6){sc+=18;reasons.push('bigger reach ('+ratio.toFixed(1)+'x)');}
       else if(ratio<0.5){sc+=8;reasons.push('smaller than you');}}
     if(myCity&&c.city===myCity){sc+=20;reasons.push('same city: '+c.city);}
     if(c.followers>=5000)sc+=10;
     c.score=sc;c.reasons=reasons;});
   creators.sort(function(a,b){return b.score-a.score;});
   metrics.creators=creators.length;
   sec('Ranked collab matches',creators.map(function(c,i){return (i+1)+'. '+c.handle+' — score '+c.score
     +' ('+c.followers.toLocaleString('en-IN')+' followers, '+c.niche+(c.city?', '+c.city:'')+') — '+c.reasons.join(', ');}).join('\n')
     ||'No creators parsed. Format: handle | niche | followers | city');
   var top=creators.slice(0,3);
   sec('Outreach DMs (top '+top.length+')',top.map(function(c){
     return c.handle+':\nHi! Main bhi '+s('yourNiche')+' me content banata hu ('+myFol.toLocaleString('en-IN')+' followers). '
       +'Aapka content pasand aaya. Ek collab reel karein? Dono ke audience ko value milegi. Idea ready hai, batau?';}).join('\n\n'));
   dl('collab-matches.csv',toCSV([['handle','niche','followers','city','score','reasons']]
     .concat(creators.map(function(c){return [c.handle,c.niche,c.followers,c.city,c.score,c.reasons.join('; ')];}))),'text/csv');
   title='Collab matches ranked';summary=creators.length+' creators scored; top match: '+(creators[0]?creators[0].handle:'none')+'.';break;}
 case 'opendmcloser':{
   var prod=s('product')||'ye product',price=money(n('price'));
   var replies2={
     'Price zyada hai':'Samajh gaya. '+price+' me aapko sirf '+prod+' nahi mil raha, pura result mil raha hai. '
       +(s('guarantee')?s('guarantee')+' bhi hai, risk zero. ':'')+'Sasta wala leke dobara kharcha karne se better ek baar sahi lo.',
     'Soch ke batata hu':'Bilkul, soch lo. Bas ek baat — sochne me jo time jayega, wahi result delay karega. '
       +'Koi specific doubt hai to abhi puch lo, main clear kar deta hu. Phir decision easy hoga.',
     'Trust nahi hai':'Valid hai, online trust mushkil hota hai. Isliye '+(s('guarantee')||'hum pehle value dete hain')
       +'. Reviews bhej du? Real customers ke naam ke saath hain.',
     'Abhi paisa nahi hai':'Koi baat nahi. '+(s('payment')||'UPI')+' se part payment bhi chalega — aadha abhi, aadha result ke baad. '
       +'Seat book kar du aapke naam pe?',
     'Dusri jagah sasta hai':'Ho sakta hai. Fark ye hai: hum result ki zimmedari lete hain, sirf product nahi bechte. '
       +'Compare kar lo, phir bhi hum hi choose karoge — aur tab price yahi milega, tension mat lo.',
     'Time nahi hai':'Isi liye ye bana hai — roz sirf 20-30 min. Time nahi hai matlab system chahiye, aur wahi hum de rahe hain. '
       +'Kal se start karein?',
     'Final close':'To main aapke liye book kar du? Bas YES reply karo, payment link bhejta hu ('+(s('payment')||'UPI')+'). '
       +price+' me '+prod+' aaj se aapka.'};
   Object.keys(replies2).forEach(function(k){sec(k,replies2[k]);});
   dl('dm-closing-replies.txt',Object.keys(replies2).map(function(k){return '## '+k+'\n'+replies2[k];}).join('\n\n'));
   title='Closing replies ready';summary='7 objection replies for '+prod+' at '+price+'.';break;}
 case 'opentrendidea':{
   var trends=lines(s('trendNotes')),niche4=s('niche')||'your niche';
   metrics.trends=trends.length;
   var ideas=trends.map(function(tr,i){
     return 'Trend '+(i+1)+': '+tr
       +'\n  Hook: "Sab ye trend kar rahe hain, lekin '+niche4+' walo ke liye asli matlab ye hai…"'
       +'\n  Reel: trend format use karo, beech me '+niche4+' ki ek real tip/value do (sirf copy mat karo).'
       +(s('product')?'\n  Soft sell: end me "'+s('product')+'" ka ek line mention + DM keyword CTA.':'')
       +'\n  Caption first line: '+niche4+' + trend keyword, taaki search me bhi aaye.'
       +'\n  CTA: Save karo + follow for daily '+niche4+' ideas.';});
   sec('Honest note','No live trend data is fetched — these ideas adapt the trends YOU pasted. Check the audio/topic is still rising before posting; dead trends waste a reel.');
   sec('Reel ideas ('+trends.length+')',ideas.join('\n\n')||'Paste at least one trending audio/topic, one per line.');
   dl('trend-reel-ideas.txt',ideas.join('\n\n'));
   title='Trend ideas adapted';summary=trends.length+' pasted trends turned into '+niche4+' reel ideas.';break;}
 case 'openreeltranscript':{
   var tr=s('transcript'),sents=sentences(tr).map(function(x){return x.trim();}).filter(Boolean);
   var kw4=keywords(tr);
   var scored=sents.map(function(sn,i){var sc=kw4.filter(function(k){return sn.toLowerCase().indexOf(k)>=0;}).length;
     return {sn:sn,i:i,sc:sc};}).sort(function(a,b){return b.sc-a.sc;});
   var summarySents=scored.slice(0,3).sort(function(a,b){return a.i-b.i;}).map(function(x){return x.sn;});
   var first=sents[0]||'';
   metrics.sentences=sents.length;metrics.words=tr.split(/\s+/).filter(Boolean).length;
   sec('Summary (extractive — key sentences from your transcript)',summarySents.join(' '));
   sec('Key topics',kw4.join(', '));
   sec('Hook rewrites','Original: "'+first.slice(0,120)+'"\n'
     +'1. Nobody in '+(s('niche')||'this niche')+' tells you: '+(kw4[0]||'this')+' ka sach.\n'
     +'2. Stop ignoring '+(kw4[0]||'this')+' — ye galti mehngi padegi.\n'
     +'3. 3 baatein jo '+(kw4[0]||'is topic')+' me sab galat karte hain.');
   var third=Math.ceil(sents.length/3)||1;
   sec('Chapters (by transcript thirds)',[0,1,2].map(function(k){
     var part=sents.slice(k*third,(k+1)*third);
     return 'Part '+(k+1)+': '+(part[0]?part[0].slice(0,80):'—');}).join('\n'));
   sec('Caption',summarySents.join(' ')+'\n\nSave karo, share karo us dost ko jise zarurat hai. Follow for daily '+(s('niche')||'tips')+'.\n'
     +kw4.map(function(k){return '#'+k.replace(/[^a-z0-9]/g,'');}).join(' '));
   dl('transcript-pack.txt',summarySents.join(' ')+'\n\nTopics: '+kw4.join(', '));
   title='Transcript processed';summary=metrics.words+' words → summary, hook rewrites, chapters, caption.';break;}
 case 'openwhatsapplink':{
   var num2=s('number'),biz2=s('business')||'',prod2=s('product')||'';
   var templates=[
     s('message')||('Hi '+biz2+'! Mujhe '+prod2+' ki details chahiye.'),
     'Hi! Price bata dijiye '+prod2+' ka.',
     'Hi! Main order karna chahta hu: '+prod2+'.',
     'Hi! '+prod2+' available hai kya?'];
   var links=templates.map(function(m){return {msg:m,link:wa(num2,m)};});
   metrics.links=links.length;
   sec('WhatsApp links',links.map(function(x,i){return (i+1)+'. "'+x.msg+'"\n   '+x.link;}).join('\n'));
   sec('Where to use','Bio link: pehla wala link lagao.\nStory link sticker: order wala link.\nDM shortcut: price wala link save kar lo.');
   dl('whatsapp-links.txt',links.map(function(x){return x.msg+'\n'+x.link;}).join('\n\n'));
   dl('whatsapp-button.html',htmlPage('Chat on WhatsApp','',
     '<main style="text-align:center;padding:50px 20px"><h1>'+esc(biz2||'Chat with us')+'</h1>'
     +'<a href="'+links[0].link+'" style="display:inline-block;background:#25d366;color:#fff;font-weight:800;'
     +'padding:16px 30px;border-radius:12px;text-decoration:none;font-size:18px">Chat on WhatsApp</a></main>'),'text/html');
   title='WhatsApp links ready';summary=links.length+' wa.me links + button page for bio.';break;}
 case 'openpricelist':{
   var items3=parseItems(s('items'));metrics.items=items3.length;
   var prices=items3.map(function(x){return x.price;}).filter(function(x){return x>0;});
   var dmText='💰 '+(s('business')||'')+' Price List\n'
     +items3.map(function(it){return '• '+it.name+' — '+money(it.price)+(it.note?' ('+it.note+')':'');}).join('\n')
     +(s('note')?'\n\n'+s('note'):'')+(s('whatsapp')?'\nOrder: '+wa(s('whatsapp'),'Hi! Order karna hai.'):'');
   var body3='<main style="max-width:560px;margin:0 auto;padding:36px 22px"><h1 style="margin:0">'+esc(s('business')||'Price List')
     +'</h1><p style="color:#666">Price List</p>'
     +items3.map(function(it){return '<div style="display:flex;justify-content:space-between;background:#fff;border:1px solid #eee;'
       +'border-radius:12px;padding:15px 18px;margin:10px 0"><span><b>'+esc(it.name)+'</b>'
       +(it.note?' <span style="color:#666">('+esc(it.note)+')</span>':'')+'</span><b style="color:#16a34a">'+money(it.price)+'</b></div>';}).join('')
     +(s('note')?'<p style="color:#666">'+esc(s('note'))+'</p>':'')
     +(s('whatsapp')?'<p style="text-align:center"><a href="'+wa(s('whatsapp'),'Hi! Order karna hai.')+'" style="background:#25d366;color:#fff;font-weight:800;padding:14px 26px;border-radius:11px;text-decoration:none">Order on WhatsApp</a></p>':'')
     +'</main>';
   sec('DM price list (copy-paste)',dmText);
   if(prices.length)sec('Range','Cheapest '+money(Math.min.apply(null,prices))+' · Costliest '+money(Math.max.apply(null,prices))+' · '+items3.length+' items');
   dl('price-list.html',htmlPage((s('business')||'')+' Price List','',body3),'text/html');
   dl('price-list.txt',dmText);
   title='Price list ready';summary=items3.length+' items: DM text + HTML poster.';break;}
 case 'openofferposter':{
   var biz3=s('business')||'',offer3=s('offer')||'Special Offer';
   var body4='<main style="display:flex;justify-content:center;padding:30px"><div style="width:min(540px,94vw);aspect-ratio:4/5;'
     +'background:linear-gradient(150deg,#ea580c,#db2777);color:#fff;border-radius:22px;padding:44px 38px;box-sizing:border-box;'
     +'display:flex;flex-direction:column;justify-content:center;text-align:center">'
     +'<div style="font-weight:800;letter-spacing:2px;opacity:.9">'+esc(biz3.toUpperCase())+'</div>'
     +'<div style="font-size:46px;font-weight:900;line-height:1.12;margin:20px 0">'+esc(offer3)+'</div>'
     +(s('code')?'<div style="background:rgba(255,255,255,.22);border:2px dashed #fff;border-radius:12px;padding:14px;font-size:24px;font-weight:900">CODE: '+esc(s('code'))+'</div>':'')
     +'<div style="margin-top:20px;font-size:19px">Valid till: '+esc(s('validTill')||'limited time')+'</div>'
     +(s('whatsapp')?'<a href="'+wa(s('whatsapp'),'Hi! Offer chahiye: '+offer3)+'" style="margin-top:24px;background:#fff;color:#db2777;font-weight:900;padding:15px;border-radius:12px;text-decoration:none">Order on WhatsApp</a>':'')
     +'</div></main>';
   sec('Caption','🔥 '+offer3+'\n'+biz3+' pe limited time offer! '
     +(s('code')?'Code: '+s('code')+' use karo. ':'')+'Valid till: '+(s('validTill')||'jald khatam hoga')
     +'.\nDM karo "OFFER" ya bio link se order karo. Save + share kar do doston ko!');
   sec('Story text','🔥 '+offer3+'\n'+(s('code')?'Code: '+s('code')+'\n':'')+'Sirf '+(s('validTill')||'kuch time')+' tak!\nSwipe up / DM "OFFER" 👇');
   sec('DM broadcast','Hi! '+biz3+' pe '+offer3+' chal raha hai'
     +(s('code')?' (code: '+s('code')+')':'')+'. Valid till '+(s('validTill')||'limited time')
     +'. Chahiye to bas YES reply karo, main book kar dunga.');
   dl('offer-poster.html',htmlPage(offer3,'',body4),'text/html');
   title='Offer poster ready';summary='Poster page + caption + story + DM broadcast.';break;}
 case 'openfaqbot':{
   var faqs=lines(s('faqs')).map(function(l){var p=l.split('|');return {q:(p[0]||'').trim(),a:(p.slice(1).join('|')||'').trim()};})
     .filter(function(x){return x.q&&x.a;});
   metrics.faqs=faqs.length;
   function match(test){var tw=test.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,' ').split(/\s+/).filter(function(w){return w.length>2;});
     var best=null,bestScore=0;
     faqs.forEach(function(f){var qw=f.q.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,' ').split(/\s+/);
       var sc=tw.filter(function(w){return qw.indexOf(w)>=0;}).length;
       if(sc>bestScore){bestScore=sc;best=f;}});
     return {faq:best,score:bestScore};}
   var m2=match(s('testQuestion')||'');
   sec('Test result','Customer: "'+s('testQuestion')+'"\nReply: '+(m2.faq?m2.faq.a:(s('fallback')||'Thanks! Hum jald reply karenge.'))
     +'\n('+(m2.faq?'matched FAQ "'+m2.faq.q+'" with '+m2.score+' keyword(s)':'no FAQ matched — fallback used')+')');
   sec('Reply library ('+faqs.length+' FAQs)',faqs.map(function(f,i){return (i+1)+'. Q: '+f.q+'\n   A: '+f.a;}).join('\n'));
   sec('How to use','Ye library apne DM replies ke liye ready hai. Instagram app me Settings → Creator tools → Saved replies me ye answers save kar lo, phir ek tap me reply jayega.');
   dl('faq-replies.json',JSON.stringify({faqs:faqs,fallback:s('fallback')},null,2),'application/json');
   dl('faq-replies.txt',faqs.map(function(f){return f.q+' | '+f.a;}).join('\n'));
   title='FAQ reply library ready';summary=faqs.length+' FAQs; test message '+(m2.faq?'matched':'used fallback')+'.';break;}
 case 'openleadmagnet':{
   var niche5=s('niche')||'your niche',pain2=s('pain')||'struggling',kw5=(s('keyword')||'GUIDE').toUpperCase();
   var titles=[niche5+' Starter Checklist: '+pain2+' khatam karne ke 7 steps',
     'Free Guide: '+pain2+' se bahar niklo — bina paise kharch kiye',
     '30-Day '+niche5+' Action Sheet (printable)'];
   sec('Lead magnet titles',titles.map(function(t,i){return (i+1)+'. '+t;}).join('\n'));
   sec('Outline (7 pages/sections)',['Page 1: Problem — '+pain2+' kyun hota hai (asli reason)',
     'Page 2: Galtiyan jo sab karte hain','Page 3-5: Step-by-step fix (ek page = ek step, screenshot/checklist ke saath)',
     'Page 6: 7-day action plan table','Page 7: Next step — paid offer / DM me baat karo'].join('\n'));
   sec('Reel/post CTA','Comment karo "'+kw5+'" aur main free guide DM me bhej dunga. Save kar lo, baad me kaam aayega.');
   sec('DM delivery script (manual send)','Hi! Aapne "'+kw5+'" comment kiya tha — ye raha free guide: [apna link yaha lagao]\n'
     +'Padh ke batao sabse useful step kaunsa laga. Aur haan, '+pain2+' pe personal help chahiye to yahi reply kar do. — '+(s('yourName')||''));
   sec('Follow-up (2 din baad)','Hi! Guide padha? Ek step try kiya kya? Result batao, main next step bhi bhej dunga.');
   dl('lead-magnet-plan.txt',titles.join('\n')+'\n\nCTA keyword: '+kw5);
   title='Lead magnet plan ready';summary='Titles, 7-page outline, comment CTA and DM delivery script (keyword: '+kw5+').';break;}
 case 'openclassfunnel':{
   var ct=s('classTitle')||'Free Class',dt=s('date'),tm=s('time')||'',host=s('host')||'';
   sec('Registration DM','Hi! '+ct+' ke liye seat book kar du? Class '+dt+' ko '+tm+' pe hai ('+(s('platform')||'online')+'), '
     +'bilkul free. '+(s('audience')?'Ye khaas '+s('audience')+' ke liye hai. ':'')+'Bas apna naam + WhatsApp number bhej do, seat confirm kar deta hu.');
   sec('Confirmation','Done! Seat confirm ✅ '+ct+' — '+dt+', '+tm+'.\nJoin link: '+(s('link')||'[link yaha]')
     +'\nCalendar me add kar lo, class se 10 min pehle join karna. — '+host);
   sec('Reminder sequence','1 din pehle: Kal '+tm+' pe '+ct+' hai. Notebook ready rakhna, live Q&A bhi hoga.\n'
     +'1 ghanta pehle: Ek ghante me live hain! Link: '+(s('link')||'[link]')+'\n'
     +'10 min pehle: Hum live ja rahe hain 🔴 Abhi join karo: '+(s('link')||'[link]'));
   sec('Follow-up — attended','Class attend karne ke liye thanks! Sabse badi seekh kya lagi? '
     +'Agar aage ka full program chahiye to batao, details bhejta hu.');
   sec('Follow-up — no-show','Aaj class miss ho gayi, koi baat nahi. Recording chahiye to YES reply karo, bhej deta hu. '
     +'Agli class ki date bhi sabse pehle aapko bataunga.');
   var ics2='BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//OpenClassFunnel//EN\n';
   if(/^\d{4}-\d{2}-\d{2}$/.test(dt)){var dstr=dt.replace(/-/g,'');
     ics2+='BEGIN:VEVENT\nUID:class-'+dstr+'@openclassfunnel\nDTSTART:'+dstr+'T190000\nDTEND:'+dstr+'T200000\n'
       +'SUMMARY:'+ct+'\nDESCRIPTION:Join: '+(s('link')||'')+' ('+tm+')\nEND:VEVENT\n';}
   ics2+='END:VCALENDAR\n';
   dl('class-reminder.ics',ics2,'text/calendar');
   dl('class-funnel-messages.txt','Registration, confirmation, reminders and follow-ups for '+ct+' on '+dt+' '+tm);
   title='Class funnel ready';summary='Registration DM, 3 reminders, 2 follow-ups + calendar file.';break;}
 case 'openorderparser':{
   var ot=s('orderText');
   var ph2=phoneOf(ot),pin=(ot.match(/\b\d{6}\b/)||[''])[0];
   var amountM=ot.match(/(?:total|amount|rs\.?|₹)\s*[:=]?\s*(\d[\d,]*)/i);
   var qtyItems=[];var qre=/(\d+)\s*(?:x|×|pcs?|piece)?\s+([a-zA-Z][a-zA-Z ]{2,30}?)(?=\s*(?:aur|and|,|\.|₹|rs|total|$))/gi;var qm;
   while((qm=qre.exec(ot))!==null){var nm=qm[2].trim().replace(/\s+(chahiye|please|bhej do|de do)$/i,'');
     if(!/^(total|rs|pin|road|street)$/i.test(nm))qtyItems.push({qty:parseInt(qm[1]),item:nm});}
   var payment=/cod|cash on delivery/i.test(ot)?'COD':/upi|gpay|phonepe|paytm/i.test(ot)?'UPI':/paid|payment done/i.test(ot)?'Paid':'Not mentioned';
   var addrLine=lines(ot.replace(/,/g,'\n')).filter(function(l){return /(road|street|nagar|sector|house|flat|near|delhi|mumbai|kolkata|bangalore|chennai|hyderabad|pune|jaipur|lucknow)/i.test(l);}).join(', ');
   var missing=[];if(!ph2)missing.push('phone number');if(!pin)missing.push('pincode');
   if(!amountM)missing.push('total amount');if(!qtyItems.length)missing.push('items with quantity');
   metrics.items=qtyItems.length;
   var order={phone:ph2,pincode:pin,items:qtyItems,amount:amountM?amountM[1].replace(/,/g,''):'',payment:payment,address:addrLine};
   sec('Structured order','Phone: '+(ph2||'— missing')+'\nItems: '
     +(qtyItems.map(function(x){return x.qty+' x '+x.item;}).join(', ')||'— not parsed')
     +'\nAmount: '+(order.amount?money(order.amount):'— missing')+'\nPayment: '+payment
     +'\nAddress hint: '+(addrLine||'—')+'\nPincode: '+(pin||'— missing'));
   if(missing.length)sec('Ask customer for',missing.join(', ')+'\nDM: Hi! Order confirm karne ke liye bas ye bhej do: '+missing.join(', ')+'.');
   sec('Confirmation DM','Order confirm ✅ '+(qtyItems.map(function(x){return x.qty+' x '+x.item;}).join(', '))
     +(order.amount?' — Total '+money(order.amount):'')+' ('+payment+'). Delivery details jald bhejte hain. — '+(s('business')||''));
   dl('order.csv',toCSV([['phone','items','amount','payment','address','pincode'],
     [ph2,qtyItems.map(function(x){return x.qty+' x '+x.item;}).join('; '),order.amount,payment,addrLine,pin]]),'text/csv');
   dl('order.json',JSON.stringify(order,null,2),'application/json');
   title='Order parsed';summary=qtyItems.length+' items parsed'+(missing.length?'; missing: '+missing.join(', '):'; complete order')+'.';break;}
 case 'openpaymentreminder':{
   var cust2=s('customer')||'Customer',amt=money(n('amount')),upi=s('upi'),due=s('dueDate');
   var overdueDays=null;
   if(/^\d{4}-\d{2}-\d{2}$/.test(due)){overdueDays=Math.floor((Date.now()-new Date(due+'T00:00:00').getTime())/86400000);}
   metrics.overdueDays=overdueDays;
   var payLine=upi?'UPI: '+upi+' pe bhej do, screenshot yahi share kar dena.':'Payment details bhej du?';
   sec('Reminder 1 — polite (due date pe)','Hi '+cust2+'! Chhota sa reminder — '+amt+' ka payment'
     +(s('invoice')?' ('+s('invoice')+')':'')+' aaj due hai. '+payLine+' Thanks!');
   sec('Reminder 2 — firm (3 din baad)','Hi '+cust2+', '+amt+' abhi pending hai'
     +(overdueDays!==null&&overdueDays>0?' ('+overdueDays+' din overdue)':'')
     +'. Kaam humne time pe diya tha, payment bhi time pe ho jaye to accha rahega. '+payLine);
   sec('Reminder 3 — final (7 din baad)','Hi '+cust2+', ye final reminder hai '+amt+' ke liye. '
     +'Aaj payment kar do to hum aage ka kaam bina ruke continue karenge. '
     +'Agar koi dikkat hai to bata do, milke solution nikalte hain — chup rehne se kaam rukega.');
   dl('payment-tracker.csv',toCSV([['customer','amount','upi','due_date','business','note','status'],
     [cust2,n('amount'),upi,due,s('business'),s('invoice'),'pending']]),'text/csv');
   title='Payment reminders ready';summary='3-step reminder sequence for '+amt+(overdueDays!==null&&overdueDays>0?' ('+overdueDays+' days overdue)':'')+' + tracker CSV.';break;}
 case 'openreviewcollector':{
   var biz4=s('business')||'hum',cust3=s('customer')||'Customer',svc2=s('service')||'service';
   sec('Ask (delivery ke turant baad)','Hi '+cust3+'! '+svc2+' kaisa laga? Agar accha laga ho to ek chhota sa review de do, '
     +'bahut help hogi 🙏 '+(s('reviewLink')?'Link: '+s('reviewLink'):'')+' Sirf 30 second lagega.');
   sec('Gentle remind (2 din baad)','Hi '+cust3+', bas yaad dila raha tha review ke liye. '
     +'Aapke 2 shabd kisi aur customer ka bharosa ban sakte hain. '+(s('reviewLink')||''));
   sec('Thank-you (review ke baad)','Dil se thanks '+cust3+'! Aapka review humne post bhi kar diya hai. '
     +'Agli baar '+biz4+' se kuch chahiye ho to pehle aapko hi offer milega. ❤️');
   sec('Story text','⭐⭐⭐⭐⭐\nHamare customer ka pyaar!\nAap bhi review do, feature ho jao 👇');
   dl('review-requests.txt','Ask, remind and thank-you messages for '+cust3+' ('+biz4+')');
   title='Review sequence ready';summary='Ask, remind, thank-you DMs + story text.';break;}
 case 'openrepurposer':{
   var idea=s('idea'),niche6=s('niche')||'your niche';
   var sents2=sentences(idea).map(function(x){return x.trim();}).filter(Boolean);
   var kw6=keywords(idea);
   var core=sents2[0]||idea.slice(0,120);
   metrics.sentences=sents2.length;
   sec('Reel script (30s)','HOOK (0-3s): "'+core.slice(0,90)+'"\n'
     +'BODY (3-24s): '+(sents2.slice(1,4).join(' ')||'Apne 3 main points ek-ek karke bolo, har point pe text overlay.')
     +'\nCTA (24-30s): '+(s('cta')||'Follow for daily tips'));
   sec('Carousel outline','Slide 1 (cover): '+core.slice(0,60)+'\n'
     +sents2.slice(0,6).map(function(sn,i){return 'Slide '+(i+2)+': '+sn.slice(0,110);}).join('\n')
     +'\nLast slide: '+(s('cta')||'Follow')+' '+(s('handle')||''));
   sec('Story sequence (4 stories)','1. Poll: "'+(kw6[0]||niche6)+' me sabse badi dikkat?" (2 options do)\n'
     +'2. Value: '+core.slice(0,100)+'\n3. Proof/example: apna result ya customer ka screenshot\n'
     +'4. CTA: '+(s('cta')||'DM karo')+' — question sticker lagao');
   sec('Captions (3 versions)','Short: '+core.slice(0,100)+' 👇 Save karo!\n\n'
     +'Medium: '+sents2.slice(0,3).join(' ')+'\n'+(s('cta')||'')+'\n\n'
     +'SEO: '+niche6+' tips — '+idea.slice(0,180)+'\n'+kw6.map(function(k){return '#'+k.replace(/[^a-z0-9]/g,'');}).join(' '));
   dl('repurposed-content.txt','IDEA:\n'+idea+'\n\nREEL:\n'+core+'\n\nCAROUSEL:\n'+sents2.join('\n'));
   title='Content repurposed';summary='1 idea → reel script, carousel, 4 stories, 3 captions.';break;}
 default:
   sec('Unknown tool','This slug has no runner.');title='Unknown tool';summary='No runner for '+slug;
 }
 return {title:title,summary:summary,sections:sections,downloads:downloads,metrics:metrics,
   ebook:{title:'Grow Your Instagram in 30 Days',url:'https://growinsta.alltoolfree.site',
     message:'Tool ne kaam kar diya. Ab growth ka pura 30-day plan bhi le lo'}};
}

function readHist(){try{return JSON.parse(fs.readFileSync(HIST,'utf8'));}catch(e){return[];}}
function saveHist(entry){fs.mkdirSync(DATA,{recursive:true});const h=readHist();h.unshift(entry);
  fs.writeFileSync(HIST,JSON.stringify(h.slice(0,200),null,2));}
function send(res,code,obj){const b=JSON.stringify(obj);res.writeHead(code,{'Content-Type':'application/json'});res.end(b);}
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/'||url.pathname==='/index.html'){
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
    return res.end(fs.readFileSync(path.join(__dirname,'index.html'),'utf8'));}
  if(url.pathname==='/api/health')return send(res,200,{ok:true,tool:TOOL.name,slug:TOOL.slug});
  if(url.pathname==='/api/history'&&req.method==='GET')return send(res,200,{history:readHist()});
  if((url.pathname==='/api/run'||url.pathname==='/api/check')&&req.method==='POST'){
    let body='';req.on('data',c=>{body+=c;if(body.length>2e6)req.destroy();});
    req.on('end',()=>{
      let payload;try{payload=JSON.parse(body||'{}');}catch(e){return send(res,400,{error:'Invalid JSON'});}
      const inputs=payload.inputs||{};
      let result;try{result=runTool(TOOL.slug,inputs);}
      catch(e){return send(res,500,{error:'Tool failed: '+String(e.message||e)});}
      const trimmed={};Object.keys(inputs).forEach(k=>{trimmed[k]=String(inputs[k]==null?'':inputs[k]).slice(0,2000);});
      const entry={at:new Date().toISOString(),inputs:trimmed,title:result.title,summary:result.summary};
      saveHist(entry);
      return send(res,200,{tool:TOOL.name,result:result});
    });return;}
  res.writeHead(404,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Not found'}));
});
server.listen(PORT,()=>console.log(TOOL.name+' running at http://localhost:'+PORT));

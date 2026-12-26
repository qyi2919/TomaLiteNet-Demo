/* Viewer for saved predictions on the six public example photos. */
(() => {
  'use strict';
  const one = selector => document.querySelector(selector);
  const all = selector => Array.from(document.querySelectorAll(selector));
  const album = JSON.parse(one('#records').textContent);
  const minis = all('#rail button');
  const images = minis.map(el => el.querySelector('img'));
  const labels = ['Ripe', 'Unripe', 'Rotten'];
  const lineColors = ['#ff453c', '#16b76b', '#ff971d'];
  const fills = ['#e73931', '#008751', '#bf6204'];
  const titleOf = n => 'Sample ' + String(n+1).padStart(2, '0');
  const versionButtons = all('#versions button');
  const cutoff = one('#cutoff');
  const switcher = one('#variant');
  const current = { index:0, version:'S1', turn:0, percent:50, scores:true, show:true };
  const recent = [];
  let noticeTimer;
  function notify(message) {
    one('#notice').textContent=message;
    one('#notice').hidden=false;
    clearTimeout(noticeTimer);
    noticeTimer=setTimeout(()=>one('#notice').hidden=true,3100);
  }

  function selection(state) {
    const sample=album[state.index];
    const [width,height]=state.turn%2 ? sample.size.slice().reverse() : sample.size;
    const run=sample[state.version][state.turn];
    const visible=run.boxes.filter(box=>box[4]>=state.percent/100);
    const counts=[0,0,0];
    let sum=0;
    for(const box of visible) {
      counts[box[5]]++;
      sum+=box[4];
    }
    return {sample,width,height,visible,counts,time:run.time,mean:visible.length?sum/visible.length:null};
  }

  // Draw the stored rectangles in the pixel space of the selected orientation.
  function annotate(pen, list, width, height, unit, scores) {
    const occupied=[];
    const size=unit*(list.length>13 ? 11.25 : 13.5);
    pen.lineWidth=2.1*unit;
    pen.lineJoin='round';
    for(const [x,y,right,bottom,,kind] of list) {
      pen.strokeStyle=lineColors[kind];
      pen.strokeRect(x,y,right-x,bottom-y);
    }
    pen.font='600 '+size+'px -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif';
    pen.textBaseline='middle';
    const cap=(n,limit)=>Math.min(Math.max(0,n),Math.max(0,limit));
    for(const [x,y,right,bottom,confidence,kind] of list) {
      const caption=labels[kind]+(scores?' '+Math.round(confidence*100)+'%':'');
      const w=pen.measureText(caption).width+11*unit;
      const h=size+8*unit;
      const choices=[];
      for(const edge of [y-h, y, bottom, bottom-h]) {
        for(const side of [x-unit,right+unit-w,(x+right-w)/2]) {
          choices.push([cap(side,width-w), cap(edge,height-h)]);
        }
      }
      let best=Infinity, left,top;
      for(const [a,b] of choices) {
        let overlap=0;
        for(const rect of occupied) {
          overlap+=Math.max(0,Math.min(a+w,rect[2])-Math.max(a,rect[0]))*
                   Math.max(0,Math.min(b+h,rect[3])-Math.max(b,rect[1]));
        }
        if(overlap<best) {best=overlap; left=a; top=b;}
        if(!best) break;
      }
      occupied.push([left,top,left+w,top+h]);
      pen.fillStyle=fills[kind];
      pen.beginPath();
      if(pen.roundRect) pen.roundRect(left,top,w,h,3*unit);
      else pen.rect(left,top,w,h);
      pen.fill();
      pen.fillStyle='#fff';
      pen.fillText(caption,left+5.5*unit,top+h/2+unit*.5);
    }
  }
  function paint(target,state,exporting=false) {
    const {width,height,visible}=selection(state);
    const image=images[state.index];
    target.width=width;
    target.height=height;
    if(!image.complete || !image.naturalWidth) return false;
    const pen=target.getContext('2d');
    pen.save();
    pen.translate(width/2,height/2);
    pen.rotate(state.turn*Math.PI/2);
    pen.drawImage(image,-image.naturalWidth/2,-image.naturalHeight/2);
    pen.restore();
    if(state.show||exporting) {
      const displayWidth=exporting ? 650 : target.getBoundingClientRect().width;
      const relative=Math.max(1,Math.min(width/255,width/Math.max(1,displayWidth)));
      const unit=relative*(displayWidth<480 && !exporting ? .80 : 1);
      annotate(pen,visible,width,height,unit,state.scores);
    }
    return true;
  }
  let pendingFrame;
  function refreshImage() {
    cancelAnimationFrame(pendingFrame);
    pendingFrame=requestAnimationFrame(()=>{
      if(!one('#workspace').hidden) paint(one('#photo'),current);
      if(one('#large').open) paint(one('#zoom'),current);
    });
  }
  function summarize({counts,mean,time,visible}) {
    const n=visible.length;
    const share=count=>100*count/(n||1);
    one('#total').textContent=n;
    one('#noun').textContent=n===1?'Tomato':'Tomatoes';
    one('.ring').classList.toggle('blank',!n);
    one('.ring').style.setProperty('--ripe',share(counts[0])+'%');
    one('.ring').style.setProperty('--fresh',share(counts[0]+counts[1])+'%');
    all('#counts tr').forEach((row,i)=>{
      row.cells[1].textContent=counts[i];
      row.cells[2].textContent=n?Math.round(share(counts[i]))+'%':'—';
    });
    one('#speed').textContent=time.toFixed(1);
    one('#average').textContent=n?(mean*100).toFixed(1):'—';
    one('#percent').hidden=!n;
  }
  function update(remember=false) {
    const data=selection(current);
    const {index,version,percent,scores,show,turn}=current;
    if(remember) {
      recent.unshift({...current, viewed:new Date().toLocaleTimeString('en-GB'), total:data.visible.length});
      if(recent.length>12) recent.length=12;
    }
    switcher.value=version;
    cutoff.value=percent;
    cutoff.style.setProperty('--progress',((percent-5)/95)*100+'%');
    one('#value').textContent=percent+'%';
    cutoff.setAttribute('aria-valuetext',percent+'%');
    one('#scores').checked=scores;
    one('#original').setAttribute('aria-pressed',String(!show));
    one('#detected').setAttribute('aria-pressed',String(show));
    minis.forEach((item,i)=>item.setAttribute('aria-pressed',String(i===index)));
    one('#frame').classList.toggle('tall',data.height>data.width);
    one('#frame').style.setProperty('--photo-ratio',data.width+' / '+data.height);
    one('#filename').textContent=titleOf(index)+'.webp';
    one('#dimensions').textContent=data.width+' × '+data.height+' px'+(turn?' · '+turn*90+'°':'');
    one('#source').href=data.sample.source;
    one('#source span').textContent=data.sample.credit;
    one('#source').title='Photo by '+data.sample.credit+' · Wikimedia Commons';
    one('#photo').setAttribute('aria-label',data.sample.alt);
    one('#frame').setAttribute('aria-label','Enlarge '+data.sample.alt.toLowerCase());
    versionButtons.forEach(el=>{
      const active=el.dataset.version===version;
      el.disabled=active;
      el.textContent=active?'In use':'Use '+el.dataset.version;
    });
    summarize(data);
    refreshImage();
  }
  function chooseVersion(id) {
    if(current.version!==id) {
      current.version=id;
      current.show=true;
      update(true);
    }
  }
  minis.forEach((el,i)=>{
    el.onclick=()=>{current.index=i;current.turn=0;current.show=true;update(true);};
    images[i].addEventListener('load',refreshImage);
    images[i].addEventListener('error',()=>notify('Could not load a photo. Please reload the page.'));
  });
  switcher.onchange=()=>chooseVersion(switcher.value);
  cutoff.oninput=()=>{current.percent=Number(cutoff.value);update();};
  one('#scores').onchange=ev=>{current.scores=ev.target.checked;update();};
  one('#turn').onclick=()=>{current.turn=(current.turn+1)%4;current.show=true;update(true);};
  one('#original').onclick=()=>{current.show=false;update();};
  one('#detected').onclick=()=>{current.show=true;update();};
  one('#reset').onclick=()=>{
    const changed=current.version!=='S1';
    Object.assign(current,{version:'S1',percent:50,scores:true,show:true});
    update(changed);
  };
  one('#frame').onclick=one('#enlarge').onclick=()=>{
    one('#large').showModal();
    paint(one('#zoom'),current);
  };
  one('#help').onclick=()=>one('#guide').showModal();
  all('dialog').forEach(d=>{
    d.querySelector('.close').onclick=()=>d.close();
    d.addEventListener('click',e=>{
      if(e.target!==d)return;
      const r=d.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();
    });
  });
  window.addEventListener('resize',refreshImage);

  function renderLog() {
    const list=one('#recent');
    list.replaceChildren();
    one('#clear').disabled=!recent.length;
    one('.empty').hidden=!!recent.length;
    recent.forEach((entry,index)=>{
      const frag=one('#entry').content.cloneNode(true);
      const header=titleOf(entry.index)+'.webp';
      const thumb=frag.querySelector('img');
      thumb.src=album[entry.index].image;
      thumb.style.transform='rotate('+entry.turn*90+'deg)';
      frag.querySelector('h3').textContent=header;
      frag.querySelector('p').textContent=[entry.viewed,entry.version,'Threshold '+entry.percent+'%',
        ...(entry.turn?[entry.turn*90+'°']:[]),entry.total+(entry.total===1?' tomato':' tomatoes')].join(' · ');
      frag.querySelector('.reopen').onclick=()=>{
        Object.assign(current,{index:entry.index,version:entry.version,turn:entry.turn,
          percent:entry.percent,scores:entry.scores,show:true});
        update();
        location.hash='workspace';
      };
      const remove=frag.querySelector('.remove');
      remove.setAttribute('aria-label','Remove '+header+' from history');
      remove.title='Remove from history';
      remove.onclick=()=>{
        recent.splice(index,1);
        renderLog();
        const next=all('.remove');
        (next[Math.min(index,next.length-1)]||one('.empty a')).focus();
      };
      list.append(frag);
    });
  }
  one('#clear').onclick=()=>one('#confirm').showModal();
  one('#erase').onclick=()=>{recent.length=0;renderLog();one('#confirm').close();};
  versionButtons.forEach(el=>el.onclick=()=>{chooseVersion(el.dataset.version);location.hash='workspace';});

  // Exports contain only the visible example detections and the photo credit.
  function report(state) {
    const {sample,width,height,counts,visible,time,mean}=selection(state);
    return {
      sample:titleOf(state.index), photo:sample.image, author:sample.credit, source:sample.source,
      model:'TomaLiteNet', version:state.version, width, height, rotation_clockwise_deg:state.turn*90,
      threshold:state.percent/100, precomputed:true, recorded_cpu_forward_ms:time,
      total:visible.length, counts:Object.fromEntries(labels.map((k,i)=>[k,counts[i]])),
      average_confidence:mean, coordinates:'Pixels relative to the rotated image, origin at top left',
      detections:visible.map(([x1,y1,x2,y2,confidence,id],k)=>({
        number:k+1,class_id:id,label:labels[id],confidence,x1,y1,x2,y2
      }))
    };
  }
  function csv(r) {
    const fields=['number','class_id','label','confidence','x1','y1','x2','y2'];
    const common=['sample','model','version','width','height','threshold','rotation_clockwise_deg','recorded_cpu_forward_ms','author','source'];
    const encode=v=>'"'+String(v).replaceAll('"','""')+'"';
    const lines=[[...fields,...common].join(',')];
    for(const item of r.detections) {
      lines.push([...fields.map(k=>item[k]), ...common.map(k=>r[k])].map(encode).join(','));
    }
    return '\uFEFF'+lines.join('\r\n')+'\r\n';
  }
  function save(file,content) {
    if(!content)return notify('This export could not be prepared. Please try again.');
    const a=document.createElement('a');
    const url=URL.createObjectURL(content);
    a.href=url;
    a.download=file;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function exportView(kind) {
    const state={...current};
    const r=report(state);
    const filename=['TomaLiteNet',r.sample.replace(' ','-'),state.version,'r'+state.turn*90,'t'+state.percent].join('_')+'.'+kind;
    if(kind==='png') {
      const sheet=document.createElement('canvas');
      if(!paint(sheet,state,true))return notify('Please wait for the photo to load.');
      sheet.toBlob(blob=>save(filename,blob),'image/png');
    } else if(kind==='csv')save(filename,new Blob([csv(r)],{type:'text/csv;charset=utf-8'}));
    else save(filename,new Blob([JSON.stringify(r,null,2)],{type:'application/json'}));
  }
  const download=one('#download');
  const formats=one('#formats');
  function toggleMenu(open) {
    formats.hidden=!open;
    download.setAttribute('aria-expanded',String(open));
  }
  download.onclick=()=>toggleMenu(formats.hidden);
  all('#formats button').forEach(button=>button.onclick=()=>{
    toggleMenu(false);
    download.focus();
    exportView(button.dataset.type);
  });
  document.addEventListener('click',ev=>{if(!ev.target.closest('.exporter'))toggleMenu(false);});
  document.addEventListener('focusin',ev=>{if(!ev.target.closest('.exporter'))toggleMenu(false);});
  document.addEventListener('keydown',ev=>{
    if(ev.key==='Escape'&&!formats.hidden){toggleMenu(false);download.focus();}
  });
  function route() {
    const active=['#model','#history'].includes(location.hash) ? location.hash : '#workspace';
    all('.page').forEach(s=>s.hidden='#'+s.id!==active);
    all('nav a').forEach(a=>{
      if(a.hash===active)a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    });
    if(active==='#history')renderLog();
    if(active==='#workspace')refreshImage();
    document.title='TomaLiteNet · '+one(active+' h1').textContent;
    scrollTo(0,0);
  }
  window.addEventListener('hashchange',route);
  all('nav a,.brand').forEach(a=>a.addEventListener('click',ev=>{
    if(a.hash===(location.hash||'#workspace')){ev.preventDefault();scrollTo(0,0);}
  }));
  update(true);
  route();
})();

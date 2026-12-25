'use strict';
(()=>{
  const $=id=>document.getElementById(id);
  const tekst=(id,s)=>{if($(id).textContent!==s)$(id).textContent=s;};
  const kamer=location.hash.slice(1),sleutel='kerstquiz-speler-'+kamer;
  const schoon=s=>s.trim().replace(/\s+/gu,' ').normalize('NFC');
  const gelijk=(a,b)=>schoon(a).toLocaleLowerCase('nl')===schoon(b).toLocaleLowerCase('nl');
  // Alleen voor weergave tijdens het verbinden. De quizmaster bepaalt de stand.
  const scoreSleutel=sleutel+'-punten';
  const scoreTekst=n=>n+(n===1?' punt':' punten');
  function laatstBekend(naam){
    try{
      const oud=JSON.parse(localStorage.getItem(scoreSleutel));
      if(naam&&oud?.naam===naam&&oud.tot>Date.now()&&Number.isSafeInteger(oud.score))return scoreTekst(oud.score);
      localStorage.removeItem(scoreSleutel);
    }catch{}
    return '';
  }
  function toonScore(m){
    if(!Number.isSafeInteger(m.score)||m.score<0)return;
    tekst('score',scoreTekst(m.score));
    if(spel?.score===m.score&&spel.naam===m.naam)return;
    try{
      localStorage.setItem(scoreSleutel,JSON.stringify({naam:m.naam,score:m.score,tot:Date.now()+12*3600000}));
    }catch{}
  }
  let link,naam='',spel=null,lijn='verbinden',laatste=0,gestopt=false;
  let onderweg='',weg=null,terugmelding=null,verstuurd=0,start=0,controle;
  let gezongen='';
  const maxDansers=13,beelden=new Map(),feestKnoppen=[...$('feest').querySelectorAll('[data-effect]')];
  let vraagTijd=0,keuzeOpen=false,keuzeVerstuurd=-1,keuzeTot=0;
  let feestRonde='',feestTot=0,feestKnop=null,feestTimer,feestFout=false;
  let duelToken='',zijde='',duelWeergave='',batVolg=0,batPos=.5,batTijd=0,vinger=null,batTimer,herhaalBat;
  let klaarTot=0,stopTot=0,uitdagenTot=0,tegenstanders='';
  // Een eerder gedownloade quiz kan alleen een getypte naam ontvangen.
  const oudereLink=!(Number(new URLSearchParams(location.search).get('v'))>=59);
  let gekozen=false,lijstSinds=0,lijstGeladen=false,typen=false;
  function verbinding(ververs=true){
    if(!naam&&oudereLink&&!lijstGeladen&&!typen&&lijstSinds&&Date.now()-lijstSinds>5000){
      typen=true;
      toonKiezer();
    }
    const goed=lijn==='online'&&laatste&&Date.now()-laatste<13000;
    const opstart=!laatste;
    const fout=lijn==='offline'||(!goed&&Date.now()-(laatste||start)>=(opstart?30000:13000));
    const toestand=goed?'goed':fout?'fout':'wacht';
    if($('verbinding').dataset.link!==toestand)$('verbinding').dataset.link=toestand;
    tekst('verbinding',goed?'Verbonden':fout?'Geen contact':typen&&!naam?'Meespelen':'Verbinden…');
    if(spel?.fase==='muziek')toonZang(goed);
    if(ververs){
      if(!$('duel').hidden)duelStatus();
      else if(spel?.avatars||spel?.feest)werkFeestBij();
    }
    $('opnieuw').hidden=!(fout&&!spel&&!$('bericht').hidden);
    if(!spel&&!$('bericht').hidden)tekst('toelichting',fout?'Geen reactie van de quizmaster. Controleer je internet en vraag of de quiz al openstaat.':
      opstart&&Date.now()-start>8000?'Verbinden duurt iets langer. Houd deze pagina open.':'We zoeken de quizmaster.');
  }
  function melding(label,titel,uitleg){
    sluitDuel();
    sluitFeest();
    document.body.classList.remove('speelt');
    $('zang').hidden=$('vraagvak').hidden=true;$('bericht').hidden=false;
    tekst('label',label);tekst('titel',titel);tekst('toelichting',uitleg);
  }
  function stop(titel,uitleg){
    clearTimeout(controle);
    gestopt=true;$('aanmelden').hidden=$('speler').hidden=$('verbinding').hidden=$('opnieuw').hidden=true;
    melding('De Familie Kerstquiz',titel,uitleg);link?.sluit();
  }
  function stuur(bericht){
    if(gestopt||!link)return false;
    try{return link.stuur(bericht)!==false;}catch{return false;}
  }
  function verbonden(){
    return !gestopt&&lijn==='online'&&navigator.onLine!==false&&laatste&&Date.now()-laatste<13000;
  }
  function toonUitdaging(){
    const namen=Array.isArray(spel.tegenstanders)?spel.tegenstanders.filter(n=>typeof n==='string'&&n):[];
    const lijst=$('tegenstander'),nieuw=JSON.stringify(namen);
    if(tegenstanders!==nieuw){
      tegenstanders=nieuw;
      const vorig=lijst.value;
      lijst.replaceChildren(...namen.map(n=>new Option(n,n)));
      if(namen.includes(vorig))lijst.value=vorig;
    }
    $('uitdaging').hidden=!namen.length;
    const bezig=Date.now()<uitdagenTot;
    $('uitdagen').disabled=bezig||!verbonden()||!spel.ronde;
    tekst('uitdagen',bezig?'Uitgedaagd!':'Daag uit');
    $('duelWinnaar').hidden=!spel.duelWinnaar;
    tekst('duelWinnaar',spel.duelWinnaar?spel.duelWinnaar+' wint het duel!':'');
  }
  $('uitdagen').onclick=()=>{
    const naam=$('tegenstander').value;
    if(spel?.fase!=='einde'||spel.battle||!verbonden()||!spel.tegenstanders?.includes(naam)||Date.now()<uitdagenTot)return;
    if(stuur({type:'uitdagen',ronde:spel.ronde,naam})){
      uitdagenTot=Date.now()+2000;
      werkFeestBij();
    }
  };
  function stopSlepen(){
    clearTimeout(batTimer);clearTimeout(herhaalBat);
    if(vinger!==null&&$('duelVeld').hasPointerCapture(vinger))$('duelVeld').releasePointerCapture(vinger);
    vinger=null;
  }
  function sluitDuel(){
    if($('duel').hidden)return;
    stopSlepen();$('duel').hidden=true;
    document.body.classList.remove('duel-actief');
    duelToken='';zijde='';duelWeergave='';
  }
  function kanSpelen(){
    return !!duelToken&&spel?.battle&&spel.duel?.token===duelToken&&zijde!=='publiek'&&
      !spel.duel.winnaar&&!document.hidden&&verbonden();
  }
  function zetBat(y){
    batPos=Math.max(0,Math.min(1,y));
    $('duelBat').style.top=80*batPos+'%';
    $('duelVeld').setAttribute('aria-valuenow',String(Math.round(batPos*100)));
  }
  function stuurBat(){
    if(!kanSpelen())return;
    batTijd=performance.now();
    stuur({type:'bat',ronde:duelToken,y:batPos,volg:++batVolg});
  }
  function beweegBat(e,klaar=false){
    const vak=$('duelVeld').getBoundingClientRect();
    zetBat((e.clientY-vak.top)/vak.height);
    clearTimeout(batTimer);clearTimeout(herhaalBat);
    const wacht=50-(performance.now()-batTijd);
    if(klaar||wacht<=0)stuurBat();
    else batTimer=setTimeout(stuurBat,Math.ceil(wacht));
    if(klaar)herhaalBat=setTimeout(stuurBat,160);
  }
  const veld=$('duelVeld');
  veld.onpointerdown=e=>{
    if(!kanSpelen()||vinger!==null||e.button!==0)return;
    e.preventDefault();
    vinger=e.pointerId;veld.setPointerCapture(vinger);
    beweegBat(e);
  };
  veld.onpointermove=e=>{if(vinger===e.pointerId&&kanSpelen())beweegBat(e);};
  veld.onpointerup=e=>{
    if(vinger!==e.pointerId)return;
    vinger=null;
    if(kanSpelen())beweegBat(e,true);
  };
  veld.onpointercancel=veld.onlostpointercapture=e=>{if(vinger===e.pointerId)stopSlepen();};
  veld.onkeydown=e=>{
    if(!kanSpelen())return;
    const y={ArrowUp:batPos-.06,ArrowDown:batPos+.06,Home:0,End:1}[e.key];
    if(typeof y!=='number')return;
    e.preventDefault();
    const vak=veld.getBoundingClientRect();
    beweegBat({clientY:vak.top+y*vak.height});
  };
  veld.onkeyup=e=>{
    if(!kanSpelen()||!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
    clearTimeout(batTimer);clearTimeout(herhaalBat);stuurBat();herhaalBat=setTimeout(stuurBat,160);
  };
  $('duelKlaar').onclick=()=>{
    if(!kanSpelen()||spel.duel.speelt||spel.duel.klaar||Date.now()<klaarTot)return;
    if(stuur({type:'klaar',ronde:duelToken})){klaarTot=Date.now()+2000;duelStatus();}
  };
  $('duelStop').onclick=()=>{
    if(!kanSpelen()||!spel.duel.voorDeLol||Date.now()<stopTot)return;
    if(stuur({type:'bedanken',ronde:duelToken})){stopTot=Date.now()+2000;duelStatus();}
  };
  function duelStatus(){
    if($('duel').hidden)return;
    const d=spel.duel,publiek=zijde==='publiek',klaar=d.klaar||Date.now()<klaarTot;
    const weergave=JSON.stringify([duelToken,zijde,verbonden(),d.speelt,d.klaar,d.winnaar,d.voorDeLol,klaar,Date.now()<stopTot]);
    if(weergave===duelWeergave)return;
    duelWeergave=weergave;
    if(!verbonden()||d.winnaar)stopSlepen();
    tekst('duelStatus',!verbonden()?'Even wachten op verbinding…':d.winnaar?d.winnaar+' wint!':
      publiek?'Kijk op tv':'Jij speelt '+zijde+(d.speelt?' · Kijk op tv!':' · Probeer je batje uit.'));
    veld.hidden=publiek||!!d.winnaar;
    $('duelKlaar').hidden=publiek||!!d.winnaar||d.speelt;
    $('duelKlaar').disabled=!verbonden()||klaar;
    tekst('duelKlaar',d.klaar?'Klaar! Wacht op je tegenstander…':klaar?'Even geduld…':'Ik ben klaar');
    $('duelStop').hidden=publiek||!!d.winnaar||!d.voorDeLol;
    $('duelStop').disabled=!verbonden()||Date.now()<stopTot;
  }
  function toonDuel(){
    const d=spel.duel;
    const kant=['links','rechts'].includes(d.zijde)?d.zijde:'publiek';
    if($('duel').hidden||duelToken!==d.token||kant!==zijde){
      stopSlepen();zijde=kant;duelToken=d.token;
      batVolg=batTijd=klaarTot=stopTot=uitdagenTot=0;
      zetBat(.5);
      $('bericht').hidden=$('zang').hidden=$('vraagvak').hidden=true;
      document.body.classList.add('speelt','duel-actief');
      $('duel').hidden=false;$('duel').dataset.zijde=kant;
      window.scrollTo(0,0);
    }
    $('duel').classList.toggle('vrij',!!d.voorDeLol);
    tekst('duelType',d.voorDeLol?'Voor de lol':'Finaleduel');
    tekst('duelLinks',d.links);tekst('duelRechts',d.rechts);
    tekst('duelStand',(d.stand||[0,0]).join(' – '));
    duelStatus();
  }
  function aantalDansers(){
    return Number.isInteger(spel?.avatars)?Math.min(maxDansers,Math.max(0,spel.avatars)):0;
  }
  function heeftDanser(){
    return Number.isInteger(spel?.avatar)&&spel.avatar>=0&&spel.avatar<aantalDansers();
  }
  function sluitFeest(){
    $('feest').hidden=$('avatarKeuze').hidden=true;
    keuzeOpen=false;keuzeVerstuurd=-1;
    clearTimeout(feestTimer);
  }
  function toonBeeld(img,index){
    const src=beelden.get(index);
    if(src&&img.getAttribute('src')!==src)img.src=src;
    img.hidden=!src;
  }
  function vraagBeelden(nu){
    if(verbonden()&&!document.hidden&&nu-vraagTijd>8000){
      vraagTijd=nu;stuur({type:'avatars'});
    }
  }
  function dansers(){
    const n=aantalDansers(),grid=$('avatarGrid'),nu=Date.now();
    const einde=spel.fase==='einde',gekozen=heeftDanser(),vast=spel.vastAvatar===true;
    if(vast){keuzeOpen=false;keuzeVerstuurd=-1;}
    if(keuzeVerstuurd>=0&&(keuzeVerstuurd===spel.avatar||nu>=keuzeTot)){
      if(keuzeVerstuurd===spel.avatar)keuzeOpen=false;
      keuzeVerstuurd=-1;
    }
    if(einde){
      $('avatarBalk').hidden=false;
      $('wisselDanser').hidden=vast||!gekozen&&!keuzeOpen;
      $('wisselDanser').setAttribute('aria-expanded',String(keuzeOpen));
      tekst('wisselDanser',keuzeOpen?'Sluiten':gekozen?'Wijzig':'Kies');
      $('wisselDanser').setAttribute('aria-label',keuzeOpen?'Keuze sluiten':'Poppetje kiezen');
      toonBeeld($('mijnDanser'),gekozen?spel.avatar:-1);
      tekst('dansTekst',gekozen?'Laat mij dansen!':vast?'Je danser komt eraan…':'Kies een poppetje');
    }
    $('avatarKeuze').hidden=einde&&!keuzeOpen;
    grid.hidden=vast;
    tekst('avatarTitel',vast?'Je doet mee!':'Kies je danser');
    toonBeeld($('vasteDanser'),vast&&!einde&&gekozen?spel.avatar:-1);
    if(vast){
      const klaar=gekozen&&beelden.has(spel.avatar);
      tekst('avatarStatus',!verbonden()?'Even wachten op verbinding…':!klaar?'Je danser komt eraan…':
        'Kijk naar de tv. Zodra je kunt antwoorden, verschijnt de vraag hier.');
      if(gekozen&&!klaar)vraagBeelden(nu);
      return;
    }
    if(grid.children.length!==n){
      grid.replaceChildren();
      for(let index=0;index<n;index++){
        const knop=document.createElement('button'),img=document.createElement('img');
        knop.type='button';knop.dataset.avatar=index;
        knop.setAttribute('aria-label','Poppetje '+(index+1));
        img.alt='';img.className='danser';img.hidden=true;
        knop.append(img);grid.append(knop);
      }
    }
    let klaar=true;
    for(let i=0;i<n;i++){
      const knop=grid.children[i];
      toonBeeld(knop.firstChild,i);
      knop.setAttribute('aria-pressed',String(i===spel.avatar));
      knop.disabled=!verbonden()||!beelden.has(i)||keuzeVerstuurd>=0;
      if(!beelden.has(i))klaar=false;
    }
    tekst('avatarStatus',!verbonden()?'Even wachten op verbinding…':
      keuzeVerstuurd>=0?'Je keuze wordt verstuurd…':!klaar?'De dansers komen eraan…':
      gekozen?'Je danser staat klaar voor de finale.':'Tik op een poppetje voor de finale. Je kunt ook gewoon meespelen.');
    if(!klaar)vraagBeelden(nu);
  }
  $('wisselDanser').onclick=()=>{
    if(spel?.vastAvatar===true)return;
    keuzeOpen=!keuzeOpen;
    dansers();
  };
  $('avatarGrid').onclick=e=>{
    const knop=e.target.closest('button[data-avatar]');
    if(!knop||knop.disabled||$('avatarGrid').hidden||$('avatarKeuze').hidden||!verbonden())return;
    const index=Number(knop.dataset.avatar);
    if(index===spel.avatar){keuzeOpen=false;dansers();return;}
    keuzeVerstuurd=index;keuzeTot=Date.now()+3000;
    if(!stuur({type:'avatar',index}))keuzeVerstuurd=-1;
    dansers();
  };
  function magFeesten(code){
    return verbonden()&&spel?.fase==='einde'&&spel.feest&&spel.ronde&&
      (code==='avatar'?heeftDanser()&&!spel.battle&&spel.beeld!==false:spel.beeld!==false||spel.geluid!==false);
  }
  function werkFeestBij(){
    if($('feest').hidden&&$('avatarKeuze').hidden)return;
    if(aantalDansers())dansers();
    if($('feest').hidden)return;
    toonUitdaging();
    const wacht=Date.now()<feestTot,beeld=spel.beeld!==false,geluid=spel.geluid!==false;
    $('feest').classList.toggle('wacht',wacht);
    for(const knop of feestKnoppen){
      const kiezen=knop===$('toonDanser')&&aantalDansers()&&!heeftDanser()&&spel.vastAvatar!==true;
      knop.disabled=kiezen?!verbonden():wacht||!magFeesten(knop.dataset.effect);
      knop.classList.toggle('actief',wacht&&knop===feestKnop);
    }
    tekst('feestUitleg',beeld?(geluid?'Tik en vier het mee op tv!':'Tik voor een effect op tv. Het geluid staat uit.'):
      geluid?'Tik voor geluid. De beeldeffecten staan uit.':'De quizmaster heeft de effecten uitgezet.');
    tekst('feestStatus',!verbonden()?'Even wachten op verbinding…':
      feestFout?'Niet verstuurd. Probeer het opnieuw.':
      wacht?(feestKnop===$('toonDanser')?'Dansje':feestKnop.textContent.trim())+' verstuurd!':
      beeld||geluid?'Kies elke 2 seconden een effect.':'Fijne kerst!');
  }
  function toonFeest(){
    const einde=spel.fase==='einde',n=aantalDansers();
    const nieuw=einde?$('feest').hidden||feestRonde!==spel.ronde:$('avatarKeuze').hidden||!$('feest').hidden;
    if(nieuw){
      keuzeOpen=false;keuzeVerstuurd=-1;
      if(feestRonde!==spel.ronde){feestRonde=spel.ronde;feestTot=0;feestFout=false;}
      window.scrollTo(0,0);
    }
    $('bericht').hidden=$('zang').hidden=$('vraagvak').hidden=true;
    document.body.classList.add('speelt');
    $('feest').hidden=!einde;
    $('feest').toggleAttribute('data-dansers',!!n);
    $('avatarBalk').hidden=!n;
    $('avatarKeuze').hidden=!n;
    if(einde&&!$('feestKeuze').contains($('avatarKeuze')))$('feestKeuze').append($('avatarKeuze'));
    if(!einde&&$('feestKeuze').contains($('avatarKeuze')))$('feest').before($('avatarKeuze'));
    werkFeestBij();
  }
  for(const knop of feestKnoppen)knop.onclick=()=>{
    const effect=knop.dataset.effect;
    if(effect==='avatar'&&aantalDansers()&&!heeftDanser()&&spel.vastAvatar!==true){
      keuzeOpen=!keuzeOpen;dansers();return;
    }
    if($('feest').hidden||Date.now()<feestTot||!magFeesten(effect)||document.hidden)return;
    // Verstuur één keer, zonder herhaling bij een volgende verbinding.
    feestFout=!stuur({type:'feest',ronde:spel.ronde,effect});
    if(!feestFout){
      feestTot=Date.now()+2000;feestKnop=knop;
      clearTimeout(feestTimer);feestTimer=setTimeout(werkFeestBij,2000);
      navigator.vibrate?.(30);
    }
    werkFeestBij();
  };
  function hallo(){
    if(!naam){
      if(!typen&&stuur({type:'namen'}))lijstSinds||=Date.now();
      return;
    }
    if(terugmelding&&stuur(terugmelding))terugmelding=null;
    stuur({type:'hallo',naam,automatisch:!gekozen,weg:document.hidden,ronde:spel?.ronde||''});
  }
  function toonKiezer(){
    $('bericht').hidden=true;$('aanmelden').hidden=false;
    $('inschrijven').hidden=!typen;$('namen').hidden=typen;
    if(typen)tekst('kiestitel','Doe je mee?');
  }
  function toonNamen({lijst,teams}){
    laatste=Date.now();lijstGeladen=true;typen=false;
    tekst('kiestitel',teams?'Tik op je team':'Tik op je naam');
    const vak=$('namen');
    lijst.forEach(({naam,bezet},i)=>{
      let knop=vak.children[i];
      if(!knop){
        knop=document.createElement('button');
        knop.type='button';knop.className='goud';
        knop.append(document.createElement('span'),document.createElement('small'));
        knop.lastChild.textContent='Bezet';
        knop.onclick=()=>aanmelden(knop.value,'',true);
        vak.append(knop);
      }
      if(knop.value!==naam){knop.value=naam;knop.firstChild.textContent=naam;}
      knop.disabled=bezet;knop.lastChild.hidden=!bezet;
    });
    while(vak.children.length>lijst.length)vak.lastChild.remove();
    $('naamhulp').hidden=!lijst.some(p=>p.bezet);
    tekst('naamhulp',teams?'Een bezet team kan de quizmaster vrijmaken.':'Staat je naam op ‘Bezet’? De quizmaster kan die vrijmaken.');
    toonKiezer();verbinding();
  }
  function aanmelden(voornaam='',fout='',keuze=false){
    clearTimeout(controle);
    gekozen=keuze;
    naam=voornaam;spel=null;laatste=0;onderweg='';gezongen='';weg=null;terugmelding=null;start=Date.now();
    try{if(naam)localStorage.setItem(sleutel,naam);else localStorage.removeItem(sleutel);}catch{}
    $('aanmelden').hidden=true;$('speler').hidden=!naam;$('wijzig').disabled=true;
    tekst('wie',naam);tekst('score',laatstBekend(naam));tekst('fout',fout);
    melding('✦  Fryslân  ✦',naam?'Hoi '+naam+'!':'Even geduld…','We zoeken de quizmaster.');
    if(!naam&&typen)toonKiezer();
    window.scrollTo(0,0);
    verbinding();hallo();
  }
  function tijd(){
    if(!spel)return;
    const toon=spel.fase==='open'&&spel.rest>=0;
    $('tijd').hidden=!toon;
    if(!toon)return;
    const seconden=Math.max(0,Math.ceil(spel.rest-(spel.loopt?(Date.now()-laatste)/1000:0)));
    tekst('tijd',String(seconden));
    $('tijd').classList.toggle('haast',spel.loopt&&seconden<=5);
    $('tijd').setAttribute('aria-label',seconden+' seconden'+(spel.loopt?'':' · gepauzeerd'));
  }
  function ontvangst(){
    if(!spel||$('vraagvak').hidden)return;
    const {ingevuld,fase,correct}=spel,open=fase==='open';
    let melding='';
    const wachten=onderweg&&open;
    const fout=Date.now()-laatste>=13000||lijn==='offline';
    if(wachten)melding=fout||Date.now()-verstuurd>4000?'Nog geen bevestiging. We proberen het opnieuw.':'Antwoord versturen…';
    else if(ingevuld)melding='✓ Ontvangen · '+ingevuld;
    else if(!open)melding='Geen antwoord ontvangen.';
    else if(fout)melding='Geen contact. We proberen opnieuw te verbinden.';
    else if(spel.kudde)melding=spel.teamnaam?'Tik op een team of typ zelf een teamnaam.':'Tik op een naam of typ er zelf een.';
    else if(!$('opties').hidden)melding='Tik op je antwoord. Je kunt je keuze nog wijzigen.';
    if(!open&&fase==='dicht')melding='Tijd voorbij. '+melding;
    tekst('bevestiging',melding);
    $('bevestiging').classList.toggle('bewaard',!!ingevuld&&!wachten);
    for(const knop of $('opties').children){
      const actief=knop.value===(onderweg||ingevuld);
      knop.classList.toggle('gekozen',actief);
      knop.classList.toggle('onderweg',actief&&!!wachten);
      knop.setAttribute('aria-pressed',String(actief));
      knop.disabled=!open;
    }
    $('uitslag').hidden=!(fase==='antwoord'&&correct);
    tekst('goed',$('uitslag').hidden?'':correct);
  }
  function kies(waarde){
    if(!waarde||spel?.fase!=='open')return;
    onderweg=waarde;verstuurd=Date.now();
    stuur({type:'keuze',ronde:spel.ronde,waarde});
    ontvangst();
  }
  function toonZang(verbonden){
    const {nummer,ronde,microfoon,eerste}=spel;
    const vrij=microfoon==='call'&&ronde;
    $('zingKnop').disabled=!verbonden||!vrij||!!eerste||gezongen===ronde;
    $('zang').toggleAttribute('data-eerste',!!eerste);
    tekst('zangNummer','Muziek · Vraag '+nummer);
    let titel,uitleg;
    if(eerste){
      titel=eerste+' drukte als eerste!';
      uitleg=gelijk(eerste,naam)?'Jij bent aan de beurt. Zing de volgende regel!':'Luister mee en kijk naar de tv.';
    }else if(!verbonden){
      titel='Even geduld…';uitleg='We herstellen de verbinding.';
    }else if(vrij){
      const getikt=gezongen===ronde;
      titel=getikt?'Je hebt gedrukt!':'Nu!';
      uitleg=getikt?'Wie was het snelst?':'Ken je de volgende regel? Tik op de microfoon!';
    }else{
      titel=microfoon==='listen'?'Luister goed…':'Klaar om te zingen?';
      uitleg='Zodra de muziek stopt, kun je op de microfoon tikken.';
    }
    tekst('zangStatus',titel);tekst('zangUitleg',uitleg);
  }
  $('zingKnop').onclick=()=>{
    if($('zingKnop').disabled||spel?.fase!=='muziek')return;
    // Eén druk per vrijgave. Een oude druk nooit na een reconnect versturen.
    if(stuur({type:'zing',ronde:spel.ronde}))gezongen=spel.ronde;
    verbinding();
  };
  function ontvang(m){
    if(gestopt||!m)return;
    if(m.type==='stop'&&m.los){aanmelden('','Je telefoon is losgekoppeld. Kies opnieuw.');return;}
    if(m.type==='stop'){stop('De quiz is gestopt','Bedankt voor het meespelen!');return;}
    if(!naam&&m.type==='namen'&&Array.isArray(m.lijst)){toonNamen(m);return;}
    if(!naam)return;
    if(m.type==='avatarbeeld'){
      if(Number.isInteger(m.index)&&m.index>=0&&m.index<maxDansers&&typeof m.src==='string'&&
        m.src.length<=10000&&/^data:image\/webp;base64,[a-zA-Z0-9+/]+=*$/.test(m.src)){
        beelden.set(m.index,m.src);
        werkFeestBij();
      }
      return;
    }
    if(m.type==='fout'){aanmelden('',m.tekst||'Controleer je naam.');return;}
    if(m.type!=='spel'||!m.naam||!gelijk(naam,m.naam))return;
    // Dezelfde invoer behouden bij een nieuw klokbericht en tijdens het typen.
    const nieuw=$('vraagvak').hidden||spel?.ronde!==m.ronde||spel?.vraag!==m.vraag||spel?.opties?.join('\n')!==m.opties?.join('\n');
    toonScore(m);
    spel=m;laatste=Date.now();gekozen=false;
    $('wijzig').disabled=m.fase==='open'||m.fase==='muziek'||!!m.battle;
    clearTimeout(controle);controle=setTimeout(verbinding,13000);
    if(nieuw||m.ingevuld===onderweg||m.fase!=='open'||(m.kudde&&onderweg&&gelijk(m.ingevuld||'',onderweg)))onderweg='';
    tekst('wie',m.naam);
    if(m.fase==='einde'&&m.battle){
      if(!m.duel){melding('Finaleduel','Kijk op tv','De spelers maken zich klaar.');verbinding(false);return;}
      if(!$('feest').hidden||!$('avatarKeuze').hidden)sluitFeest();
      toonDuel();verbinding(false);return;
    }
    sluitDuel();
    const feest=m.fase==='einde'&&m.feest||m.fase==='wacht'&&aantalDansers();
    if(!feest)sluitFeest();
    verbinding(false);
    if(feest){toonFeest();return;}
    if(m.fase==='muziek'){
      $('bericht').hidden=$('vraagvak').hidden=true;
      document.body.classList.add('speelt');
      if($('zang').hidden){$('zang').hidden=false;window.scrollTo(0,0);}
      return;
    }
    $('zang').hidden=true;
    if(m.fase==='einde'){melding('Eindstand','Folle lok!', 'Je hebt '+m.score+(m.score===1?' punt':' punten')+'. Kijk op de tv voor de eindstand.');return;}
    if(m.fase==='wacht'){melding('✦  Fryslân  ✦','Je doet mee!','Kijk naar de tv. Zodra je kunt antwoorden, verschijnt de vraag hier.');return;}
    $('bericht').hidden=true;$('vraagvak').hidden=false;document.body.classList.add('speelt');
    tekst('categorie',m.categorie||'');tekst('nummer',/^\d+$/.test(m.nummer)?'Vraag '+m.nummer:m.nummer||'');
    tekst('vraag',m.vraag||'Kijk naar de tv.');
    if(nieuw){
      const veld=$('antwoord');
      veld.blur();
      veld.maxLength=m.kudde?35:100;
      veld.placeholder=m.kudde?(m.teamnaam?'Teamnaam':'Naam'):'';
      veld.value=m.kudde&&m.opties?.includes(m.ingevuld)?'':(m.ingevuld||'');
      $('vrij').classList.toggle('kudde',!!m.kudde);
      tekst('antwoordLabel',m.kudde?'Typ zelf een naam':'Jouw antwoord');
      tekst('verstuur',m.kudde?'Verstuur':'Verstuur antwoord');
      $('opties').replaceChildren();
      $('opties').classList.toggle('kudde',!!m.kudde);
      (m.opties||[]).forEach((waarde,i)=>{
        const knop=document.createElement('button'),letter=document.createElement('b'),label=document.createElement('span');
        knop.type='button';knop.value=waarde;
        letter.textContent=i<26?String.fromCharCode(65+i):String(i+1);label.textContent=waarde;
        knop.append(letter,label);
        knop.onclick=()=>{
          if(m.kudde){veld.value='';veld.blur();}
          kies(waarde);
        };
        $('opties').append(knop);
      });
      window.scrollTo(0,0);
    }
    $('opties').hidden=!m.opties?.length;
    $('vrij').hidden=(!m.kudde&&!!m.opties?.length)||m.fase!=='open';
    tijd();ontvangst();
  }
  function verlaat(){
    stopSlepen();
    if(!naam||spel?.fase!=='open'||weg||gestopt)return;
    weg={ronde:spel.ronde,vanaf:Date.now()};
    stuur({type:'weg',ronde:weg.ronde});
  }
  function terug(){
    if(gestopt||document.hidden)return;
    if(weg){
      terugmelding={type:'terug',ronde:weg.ronde,seconden:Math.max(0,Math.round((Date.now()-weg.vanaf)/1000))};
      weg=null;
    }
    hallo();verbinding();
  }
  $('inschrijven').onsubmit=e=>{
    e.preventDefault();
    const naam=schoon($('naam').value);
    if(!naam){tekst('fout','Vul je voornaam in.');$('naam').focus();return;}
    aanmelden(naam,'',true);
  };
  $('wijzig').onclick=()=>{
    if($('wijzig').disabled)return;
    $('naam').value=naam;aanmelden();
    if(typen){$('naam').focus();$('naam').select();}
  };
  $('vrij').onsubmit=e=>{
    e.preventDefault();
    const antwoord=spel?.kudde?schoon($('antwoord').value):$('antwoord').value.trim();
    if(!antwoord){$('antwoord').focus();return;}
    kies(antwoord);$('antwoord').blur();
  };
  $('opnieuw').onclick=()=>location.reload();
  addEventListener('hashchange',()=>location.reload());
  if(!/^[a-zA-Z0-9_-]{43}$/.test(kamer)){
    stop('Scan de QR-code','Gebruik de QR-code van de quizmaster om mee te spelen.');return;
  }
  try{
    link=quizLijn.speler({kamer,ontvang,status:s=>{
      lijn=s;
      if(s==='online')queueMicrotask(()=>{
        hallo();
        if(onderweg&&spel?.fase==='open')stuur({type:'keuze',ronde:spel.ronde,waarde:onderweg});
      });
      verbinding();ontvangst();
    }});
  }catch{stop('Verbinden lukt niet','Controleer je internet en open de QR-code opnieuw.');return;}
  let bekend='';
  try{bekend=localStorage.getItem(sleutel)||'';}catch{}
  aanmelden(bekend);
  document.addEventListener('visibilitychange',()=>document.hidden?verlaat():terug());
  addEventListener('pagehide',verlaat);
  addEventListener('pageshow',terug);
  addEventListener('online',terug);
  addEventListener('offline',()=>{lijn='offline';verbinding();ontvangst();});
  setInterval(()=>{
    if(gestopt)return;
    hallo();
    if(onderweg&&spel?.fase==='open'&&Date.now()-verstuurd>=3500)
      stuur({type:'keuze',ronde:spel.ronde,waarde:onderweg});
  },4000);
  setInterval(()=>{
    if(gestopt||document.hidden)return;
    tijd();verbinding();
    if(onderweg||Date.now()-laatste>=13000)ontvangst();
  },500);
})();

'use strict';
(()=>{
  const $=id=>document.getElementById(id);
  const tekst=(id,s)=>{if($(id).textContent!==s)$(id).textContent=s;};
  const kamer=location.hash.slice(1),sleutel='kerstquiz-speler-'+kamer;
  const schoon=s=>s.trim().replace(/\s+/gu,' ').normalize('NFC');
  const gelijk=(a,b)=>schoon(a).toLocaleLowerCase('nl')===schoon(b).toLocaleLowerCase('nl');
  let link,naam='',spel=null,lijn='verbinden',laatste=0,gestopt=false;
  let onderweg='',weg=null,terugmelding=null,verstuurd=0,start=0,controle;
  function verbinding(){
    const goed=lijn==='online'&&naam&&laatste&&Date.now()-laatste<13000;
    const opstart=!laatste;
    const fout=lijn==='offline'||(naam&&!goed&&Date.now()-(laatste||start)>=(opstart?30000:13000));
    const toestand=goed?'goed':fout?'fout':'wacht';
    if($('verbinding').dataset.link!==toestand)$('verbinding').dataset.link=toestand;
    tekst('verbinding',goed?'Verbonden':fout?'Geen contact':naam?'Verbinden…':'Meespelen');
    $('opnieuw').hidden=!(fout&&naam&&!spel);
    if(naam&&!spel)tekst('toelichting',fout?'Geen reactie van de quizmaster. Controleer je internet en vraag of de quiz al openstaat.':
      opstart&&Date.now()-start>8000?'Verbinden duurt iets langer. Houd deze pagina open.':'We zoeken de quizmaster.');
  }
  function melding(label,titel,uitleg){
    document.body.classList.remove('speelt');
    $('vraagvak').hidden=true;$('bericht').hidden=false;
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
  function hallo(){
    if(!naam)return;
    if(terugmelding&&stuur(terugmelding))terugmelding=null;
    stuur({type:'hallo',naam,weg:document.hidden,ronde:spel?.ronde||''});
  }
  function aanmelden(voornaam='',fout=''){
    clearTimeout(controle);
    naam=voornaam;spel=null;laatste=0;onderweg='';weg=null;terugmelding=null;start=Date.now();
    try{if(naam)localStorage.setItem(sleutel,naam);else localStorage.removeItem(sleutel);}catch{}
    $('aanmelden').hidden=!!naam;$('speler').hidden=!naam;
    tekst('wie',naam);tekst('score','');tekst('fout',fout);
    melding('Even geduld','Hoi '+naam+'!','We zoeken de quizmaster.');
    $('bericht').hidden=!naam;
    verbinding();
    if(naam)hallo();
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
  function ontvang(m){
    if(gestopt||!m)return;
    if(m.type==='stop'){stop('De quiz is gestopt','Bedankt voor het meespelen!');return;}
    if(!naam)return;
    if(m.type==='fout'){aanmelden('',m.tekst||'Controleer je naam.');return;}
    if(m.type!=='spel'||!m.naam||!gelijk(naam,m.naam))return;
    // Dezelfde invoer behouden bij een nieuw klokbericht en tijdens het typen.
    const nieuw=$('vraagvak').hidden||spel?.ronde!==m.ronde||spel?.vraag!==m.vraag||spel?.opties?.join('\n')!==m.opties?.join('\n');
    spel=m;laatste=Date.now();
    clearTimeout(controle);controle=setTimeout(verbinding,13000);
    if(nieuw||m.ingevuld===onderweg||m.fase!=='open')onderweg='';
    tekst('wie',m.naam);tekst('score',m.score+(m.score===1?' punt':' punten'));
    verbinding();
    if(m.fase==='einde'){melding('Eindstand','Folle lok!', 'Je hebt '+m.score+(m.score===1?' punt':' punten')+'. Kijk op de tv voor de eindstand.');return;}
    if(m.fase==='wacht'){melding('✦  Fryslân  ✦','Je doet mee!','Kijk naar de tv. Zodra je kunt antwoorden, verschijnt de vraag hier.');return;}
    $('bericht').hidden=true;$('vraagvak').hidden=false;document.body.classList.add('speelt');
    tekst('categorie',m.categorie||'');tekst('nummer',/^\d+$/.test(m.nummer)?'Vraag '+m.nummer:m.nummer||'');
    tekst('vraag',m.vraag||'Kijk naar de tv.');
    if(nieuw){
      $('antwoord').value=m.ingevuld||'';
      $('opties').replaceChildren();
      (m.opties||[]).forEach((waarde,i)=>{
        const knop=document.createElement('button'),letter=document.createElement('b'),label=document.createElement('span');
        knop.type='button';knop.value=waarde;
        letter.textContent=String.fromCharCode(65+i);label.textContent=waarde;
        knop.append(letter,label);knop.onclick=()=>kies(waarde);
        $('opties').append(knop);
      });
      window.scrollTo(0,0);
    }
    $('opties').hidden=!m.opties?.length;
    $('vrij').hidden=!!m.opties?.length||m.fase!=='open';
    tijd();ontvangst();
  }
  function verlaat(){
    if(!naam||spel?.fase!=='open'||weg||gestopt)return;
    weg={ronde:spel.ronde,vanaf:Date.now()};
    stuur({type:'weg',ronde:weg.ronde});
  }
  function terug(){
    if(!naam||gestopt||document.hidden)return;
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
    aanmelden(naam);
  };
  $('wijzig').onclick=()=>{
    verlaat();$('naam').value=naam;aanmelden();$('naam').focus();$('naam').select();
  };
  $('vrij').onsubmit=e=>{
    e.preventDefault();
    const antwoord=$('antwoord').value.trim();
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

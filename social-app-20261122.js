'use strict';
// Same origin, same Firebase identity and approval. Installation grants no access.
window.lebenarAppMode=new URLSearchParams(location.search).get('app')==='1';
if(window.lebenarAppMode){
 document.body.classList.add('social-app');
 document.querySelector('#app-person').hidden=false;
 document.querySelector('.nav-label').textContent='TU COMUNIDAD';
 document.querySelector('.brand').href='#comunidad';
 document.querySelector('.sidebar-bottom').innerHTML='<a href="/">Volver al sitio de LEBENAR®</a><small>Crecer ayudando a crecer</small>';
 document.querySelector('.app-open').hidden=true;
 const box=document.querySelector('#app-install'),button=document.querySelector('#app-install-button'),message=document.querySelector('#app-install-message');
 const standalone=matchMedia('(display-mode: standalone)');let prompt=null;
 function update(){box.hidden=standalone.matches||navigator.standalone===true;}
 update();standalone.addEventListener?.('change',update);
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();prompt=e;button.textContent='Instalar app';update();});
 window.addEventListener('appinstalled',()=>{box.hidden=true;prompt=null;});
 button.addEventListener('click',async()=>{
  if(!prompt){message.textContent='En Chrome de Android, abrí el menú del navegador y elegí «Instalar aplicación» o «Agregar a pantalla principal». En iPhone, usá Compartir → Agregar a inicio. Necesitás conexión para usar la comunidad.';return;}
  const request=prompt;prompt=null;button.disabled=true;
  try{await request.prompt();const choice=await request.userChoice;message.textContent=choice.outcome==='accepted'?'Instalación solicitada. Tus permisos de acceso se conservan.':'Podés seguir usando la comunidad desde este navegador.';}catch{message.textContent='Podés instalar desde el menú del navegador o continuar en la web.';}finally{button.disabled=false;}
 });
}

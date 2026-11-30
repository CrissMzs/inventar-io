'use strict';
// Solo decide la presentación. La autenticación y los permisos son independientes del dispositivo.
try{const tema=localStorage.getItem('inventar-io.tema-visual');if(tema==='oscuro'||tema==='claro')document.documentElement.dataset.tema=tema;}catch{}
const ua=navigator.userAgent||'';
const movil=navigator.userAgentData?.mobile===true||/Android|iPhone|iPad|iPod|Mobile|Windows Phone|BlackBerry|Opera Mini/i.test(ua)||(/Macintosh/i.test(ua)&&navigator.maxTouchPoints>1);
location.replace((movil?'/movil':'/escritorio/')+location.hash);

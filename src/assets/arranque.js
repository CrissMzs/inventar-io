// Cache visual exclusivamente; la preferencia definitiva se lee de AppData.
      try {
        const tema = localStorage.getItem('inventar-io.tema-visual');
        if (tema === 'oscuro' || tema === 'claro') document.documentElement.dataset.tema = tema;
      } catch {}
window.addEventListener('DOMContentLoaded',()=>{
// Mensajes ambientales mientras Angular está arrancando; nunca retrasar la interfaz.
      (() => {
        const texto = document.getElementById('io-arranque-texto');
        if (!texto) return;
        const mensajes = ['Iniciando Inventar-IO…','Cargando el inventario desde disco…','Preparando el catálogo de productos…','Ajustando reportes en tiempo real…','Organizando el Dashboard…'];
        let indice = 0;
        const timer = setInterval(() => {
          if (!texto.isConnected) { clearInterval(timer); return; }
          texto.textContent = mensajes[++indice % mensajes.length];
        }, 950);
      })();
});

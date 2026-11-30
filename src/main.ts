import { bootstrapApplication } from "@angular/platform-browser";
import { AppComponent } from "./app/app.component";
import { appConfig } from "./app/app.config";

bootstrapApplication(AppComponent, appConfig).catch((err) => {
  console.error(err);
  // No dejar un indicador infinito cuando falla el arranque.
  const root = document.querySelector('app-root');
  if (!root) return;
  const aviso = document.createElement('div');
  aviso.className = 'io-arranque';
  aviso.setAttribute('role', 'alert');
  aviso.textContent = 'No fue posible iniciar Inventar-IO. Cierra y vuelve a abrir la aplicación.';
  root.replaceChildren(aviso);
});

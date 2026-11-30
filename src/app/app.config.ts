import { inicializarInventarDisco } from './services/inicializar-disco';
import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
} from "@angular/core";
import { provideRouter, withHashLocation } from '@angular/router';

import { routes } from "./app.routes";

export const appConfig: ApplicationConfig = {
  providers: [
    inicializarInventarDisco(), provideBrowserGlobalErrorListeners(), provideRouter(routes, withHashLocation())],
};

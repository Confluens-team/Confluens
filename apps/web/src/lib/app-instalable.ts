import { useEffect } from 'react';

// La app instalable es solo el panel del personal (13/12/2026). El manifest tiene scope /admin y
// sus etiquetas se agregan al <head> solo en el panel y en el acceso del personal: así el sitio
// público no se ofrece para instalar (en iPhone, «Agregar a inicio» desde la landing abría el
// panel) y Chrome no abre en la app los enlaces de la landing que se tocan en el navegador.

// true si la web corre como app instalada (ventana propia, sin barra del navegador).
export function enLaAppInstalada(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

const ETIQUETAS: { tag: 'link' | 'meta'; atributos: Record<string, string> }[] = [
  { tag: 'link', atributos: { rel: 'manifest', href: '/manifest.webmanifest' } },
  { tag: 'link', atributos: { rel: 'apple-touch-icon', href: '/app/apple-touch-icon.png' } },
  { tag: 'meta', atributos: { name: 'apple-mobile-web-app-title', content: 'Confluens' } },
  { tag: 'meta', atributos: { name: 'mobile-web-app-capable', content: 'yes' } },
  { tag: 'meta', atributos: { name: 'apple-mobile-web-app-capable', content: 'yes' } },
];

export function useEtiquetasDeLaApp() {
  useEffect(() => {
    const agregadas = ETIQUETAS.map(({ tag, atributos }) => {
      const elemento = document.createElement(tag);
      for (const [nombre, valor] of Object.entries(atributos)) elemento.setAttribute(nombre, valor);
      elemento.dataset['appInstalable'] = '';
      document.head.appendChild(elemento);
      return elemento;
    });
    return () => agregadas.forEach((elemento) => elemento.remove());
  }, []);
}

// Desde la app, el sitio público se abre en el navegador: adentro de la app no había cómo volver.
export function abrirSitioPublico(navegar: () => void) {
  if (enLaAppInstalada()) window.open('/', '_blank', 'noopener');
  else navegar();
}

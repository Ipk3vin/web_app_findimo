import { afterNextRender, Component, DestroyRef, ElementRef, inject, input, OnChanges, output, signal, viewChild } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Coordenadas } from '../../models/propiedad.model';
import { ORIGEN_API } from '../../services/origen-api';

interface PuntoMapa {
  lat: number;
  lng: number;
}

interface EventoMapa {
  latLng?: { lat(): number; lng(): number } | null;
}

interface MapaGoogle {
  setCenter(punto: PuntoMapa): void;
  setZoom(zoom: number): void;
  addListener(evento: string, escuchar: (evento: EventoMapa) => void): { remove(): void };
}

interface MarcadorGoogle {
  map: MapaGoogle | null;
  position: PuntoMapa;
  addListener(evento: string, escuchar: (evento: EventoMapa) => void): { remove(): void };
}

interface ApiGoogleMaps {
  Map: new (elemento: HTMLElement, opciones: {
    center: PuntoMapa; zoom: number; mapId: string; clickableIcons: boolean;
  }) => MapaGoogle;
  marker: {
    AdvancedMarkerElement: new (opciones: {
      map: MapaGoogle; position: PuntoMapa; title: string; gmpDraggable: boolean;
    }) => MarcadorGoogle;
  };
}

type VentanaMapa = Window & {
  google?: { maps: ApiGoogleMaps };
  findimoMapaCargado?: () => void;
  gm_authFailure?: () => void;
};

let cargaApi: Promise<ApiGoogleMaps> | undefined;

function cargarGoogleMaps(clave: string): Promise<ApiGoogleMaps> {
  if (cargaApi) return cargaApi;

  cargaApi = new Promise<ApiGoogleMaps>((resolve, reject) => {
    const ventana = window as VentanaMapa;
    const script = document.createElement('script');
    const url = new URL('https://maps.googleapis.com/maps/api/js');
    url.search = new URLSearchParams({
      key: clave, callback: 'findimoMapaCargado', loading: 'async',
      libraries: 'marker', language: 'es', region: 'PE'
    }).toString();

    const fallar = () => {
      delete ventana.findimoMapaCargado;
      script.remove();
      reject(new Error('Google Maps no se pudo cargar.'));
    };
    ventana.findimoMapaCargado = () => {
      delete ventana.findimoMapaCargado;
      const api = ventana.google?.maps;
      if (api?.Map && api.marker?.AdvancedMarkerElement) resolve(api);
      else fallar();
    };
    ventana.gm_authFailure = () => {
      window.dispatchEvent(new Event('findimoMapaSinAcceso'));
      fallar();
    };
    script.src = url.toString();
    script.async = true;
    script.onerror = fallar;
    document.head.append(script);
  }).catch(error => {
    cargaApi = undefined;
    throw error;
  });

  return cargaApi;
}

@Component({
  selector: 'app-mapa-vivienda',
  template: `
    <div #lienzo class="mapa" [hidden]="!!error()" aria-label="Mapa de la vivienda"></div>
    @if (error()) {
      <p role="status">{{ error() }}</p>
    }
  `,
  styles: `
    :host { display: block; }
    .mapa { height: var(--altura-mapa-vivienda, 300px); border: 1px solid #dbe4ef; border-radius: 12px; background: #eef3f8; overflow: hidden; }
    p { margin: .5rem 0 0; color: #52647a; }
  `
})
export class MapaViviendaComponent implements OnChanges {
  readonly ubicacion = input<Coordenadas | null>(null);
  readonly editable = input(false);
  readonly ubicacionChange = output<Coordenadas>();
  readonly error = signal('');
  private readonly lienzo = viewChild.required<ElementRef<HTMLDivElement>>('lienzo');
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private api?: ApiGoogleMaps;
  private mapa?: MapaGoogle;
  private marcador?: MarcadorGoogle;
  private readonly centroLima = { lat: -12.0464, lng: -77.0428 };
  private readonly escuchas: { remove(): void }[] = [];

  constructor() {
    afterNextRender(() => void this.iniciarMapa());
    this.destroyRef.onDestroy(() => {
      this.escuchas.forEach(escucha => escucha.remove());
      if (this.marcador) this.marcador.map = null;
    });
  }

  ngOnChanges(): void {
    this.actualizarMarcador();
  }

  private async iniciarMapa(): Promise<void> {
    const mostrarError = () => this.error.set('No se pudo cargar Google Maps.');
    window.addEventListener('findimoMapaSinAcceso', mostrarError);
    this.destroyRef.onDestroy(() => window.removeEventListener('findimoMapaSinAcceso', mostrarError));

    try {
      const config = await firstValueFrom(this.http.get<{ clave: string; idMapa: string }>(
        `${ORIGEN_API}/api/propiedades/mapa`
      ));
      if (this.destroyRef.destroyed) return;
      if (!config.clave.trim()) {
        this.error.set('Google Maps aún no está configurado.');
        return;
      }

      this.api = await cargarGoogleMaps(config.clave.trim());
      if (this.destroyRef.destroyed || this.error()) return;
      this.mapa = new this.api.Map(this.lienzo().nativeElement, {
        center: this.puntoGuardado() ?? this.centroLima,
        zoom: this.ubicacion() ? 17 : 11,
        mapId: config.idMapa,
        clickableIcons: false
      });
      if (this.editable()) {
        this.escuchas.push(this.mapa.addListener('click', evento => this.seleccionar(evento)));
      }
      this.actualizarMarcador();
    } catch {
      if (!this.destroyRef.destroyed) mostrarError();
    }
  }

  private puntoGuardado(): PuntoMapa | undefined {
    const ubicacion = this.ubicacion();
    return ubicacion ? { lat: ubicacion.latitud, lng: ubicacion.longitud } : undefined;
  }

  private actualizarMarcador(): void {
    const punto = this.puntoGuardado();
    if (!this.api || !this.mapa || !punto) return;
    if (this.marcador) {
      this.marcador.position = punto;
    } else {
      this.marcador = new this.api.marker.AdvancedMarkerElement({
        map: this.mapa, position: punto, title: 'Ubicación de la vivienda', gmpDraggable: this.editable()
      });
      if (this.editable()) {
        this.escuchas.push(this.marcador.addListener('dragend', evento => this.seleccionar(evento)));
      }
    }
    if (!this.editable()) this.mapa.setZoom(17);
    this.mapa.setCenter(punto);
  }

  private seleccionar(evento: EventoMapa): void {
    if (!evento.latLng) return;
    this.ubicacionChange.emit({ latitud: evento.latLng.lat(), longitud: evento.latLng.lng() });
  }
}

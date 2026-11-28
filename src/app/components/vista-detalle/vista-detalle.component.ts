import { FotoViviendaComponent } from '../foto-vivienda/foto-vivienda.component';
import { Component, ViewEncapsulation, Input, Output, EventEmitter, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Coordenadas, OpcionPropiedad, Propiedad, TIPOS_ENTORNO } from '../../models/propiedad.model';
import { Resena } from '../../models/resena.model';

import { MapaViviendaComponent } from '../mapa-vivienda/mapa-vivienda.component';

@Component({
  selector: 'app-vista-detalle',
  standalone: true,
  imports: [FotoViviendaComponent, CommonModule, MapaViviendaComponent],
  encapsulation: ViewEncapsulation.None,
  templateUrl: './vista-detalle.component.html',
  styleUrl: './vista-detalle.component.css'
})
export class VistaDetalleComponent implements OnChanges {
  readonly tiposEntorno = TIPOS_ENTORNO;

  @Input() propiedadSeleccionada: Propiedad | null = null;
  @Input() resenasPropiedadSeleccionada: Resena[] = [];
  @Input() resenasArrendadorSeleccionado: Resena[] = [];
  @Input() cargandoResenasArrendador = true;
  @Input() errorResenasArrendador = false;
  @Input() cargandoResenasPropiedad = true;
  @Input() errorResenasPropiedad = false;
  @Input() propiedadesRecomendadas: Propiedad[] = [];
  @Input() catalogoServicios: OpcionPropiedad[] = [];

  @Output() toggleFavorito = new EventEmitter<Propiedad>();
  @Input() puedeSolicitarAlquiler = true;
  @Output() reservaInmediata = new EventEmitter<void>();
  @Input() solicitandoAlquiler = false;
  @Output() irAComparacion = new EventEmitter<void>();
  @Output() verDetalles = new EventEmitter<Propiedad>();
  @Output() mostrarToast = new EventEmitter<{ mensaje: string; tipo: 'success' | 'error' | 'info' }>();

  ubicacion: Coordenadas | null = null;
  fotoActiva?: string;
  private fotosOcultas = new Set<string>();

  get serviciosVivienda(): string[] {
    const propiedad = this.propiedadSeleccionada;
    const servicios = this.catalogoServicios
      .filter(servicio => propiedad?.idsServicios?.includes(servicio.id))
      .map(servicio => servicio.nombre);
    return [...new Set([...servicios, ...(propiedad?.serviciosPersonalizados ?? [])])];
  }

  get calificacionVivienda(): number | null {
    if (this.cargandoResenasPropiedad || this.errorResenasPropiedad) {
      return this.propiedadSeleccionada?.calificacion ?? null;
    }
    return this.promedioResenas(this.resenasPropiedadSeleccionada);
  }

  get totalResenasVivienda(): number {
    if (this.cargandoResenasPropiedad || this.errorResenasPropiedad) {
      return this.propiedadSeleccionada?.totalResenas ?? 0;
    }
    return this.resenasPropiedadSeleccionada.length;
  }

  promedioResenas(resenas: Resena[]): number | null {
    return resenas.length
      ? resenas.reduce((suma, resena) => suma + resena.calificacion, 0) / resenas.length
      : null;
  }

  get fotos(): string[] {
    return [...new Set(this.propiedadSeleccionada?.imagenesGaleria ?? [])].filter(foto => !this.fotosOcultas.has(foto));
  }

  get fotoVisible(): string | undefined {
    const fotos = this.fotos;
    return fotos.find(foto => foto === this.fotoActiva) ?? fotos[0];
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['propiedadSeleccionada']) {
      const vivienda = this.propiedadSeleccionada;
      this.ubicacion = vivienda?.latitud != null && vivienda.longitud != null
        ? { latitud: vivienda.latitud, longitud: vivienda.longitud }
        : null;
      this.fotoActiva = undefined;
      this.fotosOcultas.clear();
    }
  }

  ocultarFoto(foto: string): void {
    this.fotosOcultas.add(foto);
  }

  async compartir(): Promise<void> {
    if (!this.propiedadSeleccionada) return;
    const url = new URL(window.location.href);
    url.searchParams.set('propiedad', String(this.propiedadSeleccionada.idPropiedad));
    url.hash = 'detalle';

    try {
      await navigator.clipboard.writeText(url.href);
      this.mostrarToast.emit({ mensaje: 'Enlace copiado al portapapeles.', tipo: 'success' });
    } catch {
      this.mostrarToast.emit({ mensaje: 'No se pudo copiar el enlace.', tipo: 'error' });
    }
  }
}

import { ORIGEN_API } from './origen-api';
import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';

export type EstadoReserva = 'PENDIENTE' | 'CONFIRMADA' | 'RECHAZADA' | 'FINALIZADA';
export type SituacionSolicitud = 'PENDIENTE' | 'ACEPTADA' | 'CANCELADA';

export interface PerfilEstudianteChat {
  nombre: string;
  universidad?: string | null;
  resenas?: { id: number; calificacion: number; comentario: string | null; fecha: string | null }[];
}

export interface Conversacion {
  idSolicitud: number;
  idPropiedad: number;
  vivienda: string;
  distrito: string;
  contacto: string;
  situacion: SituacionSolicitud;
  arrendador: boolean;
  reserva?: EstadoReserva | null;
  reservaSolicitadaPorMi?: boolean;
  reservaFinalizadaEn?: string | null;
  resenaRegistrada?: boolean;
  resenaViviendaRegistrada?: boolean;
}

export interface Mensaje {
  idMensaje: number;
  propio: boolean;
  texto: string;
  fecha: string;
}

@Injectable({ providedIn: 'root' })
export class MensajesService {
  private readonly http = inject(HttpClient);
  private readonly url = `${ORIGEN_API}/api/mensajes`;

  listar(cuenta: number) {
    return this.http.get<Conversacion[]>(this.rutaCuenta(cuenta), { withCredentials: true });
  }

  perfilEstudiante(cuenta: number, solicitud: number) {
    return this.http.get<PerfilEstudianteChat>(`${this.rutaCuenta(cuenta)}/${solicitud}/estudiante`,
      { withCredentials: true });
  }

  gestionarReserva(cuenta: number, solicitud: number, estado: EstadoReserva) {
    return this.http.put<Conversacion>(`${this.rutaCuenta(cuenta)}/${solicitud}/reserva`, { estado },
      { withCredentials: true });
  }

  finalizarAlquiler(cuenta: number, solicitud: number, codigo: string) {
    return this.http.put<Conversacion>(`${this.rutaCuenta(cuenta)}/${solicitud}/finalizar-alquiler`, { codigo },
      { withCredentials: true });
  }

  dejarResena(cuenta: number, solicitud: number, destino: 'estudiante' | 'arrendador' | 'vivienda', calificacion: number, comentario: string) {
    return this.http.post<Conversacion>(`${this.rutaCuenta(cuenta)}/${solicitud}/resena-${destino}`, { calificacion, comentario },
      { withCredentials: true });
  }

  leer(cuenta: number, solicitud: number) {
    return this.http.get<Mensaje[]>(`${this.rutaCuenta(cuenta)}/${solicitud}`, { withCredentials: true });
  }

  enviar(cuenta: number, solicitud: number, texto: string) {
    return this.http.post<Mensaje>(`${this.rutaCuenta(cuenta)}/${solicitud}`, { texto }, { withCredentials: true });
  }

  private rutaCuenta(cuenta: number): string {
    return `${this.url}/cuenta/${cuenta}`;
  }
}

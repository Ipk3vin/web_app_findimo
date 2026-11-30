import { ORIGEN_API } from '../../services/origen-api';
import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, input, output, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

const SECCIONES = [
  { id: 'resumen', titulo: 'Resumen', columnas: [] },
  { id: 'usuarios', titulo: 'Usuarios', columnas: [
    ['id', 'ID'], ['nombre', 'Nombre'], ['correo', 'Correo'], ['rol', 'Rol'], ['estado', 'Estado']
  ] },
  { id: 'propiedades', titulo: 'Propiedades', columnas: [
    ['id', 'ID'], ['titulo', 'Vivienda'], ['distrito', 'Distrito'], ['precio', 'Precio (S/)'], ['estado', 'Estado']
  ] },
  { id: 'alquileres', titulo: 'Alquileres', columnas: [
    ['id', 'ID'], ['titulo', 'Vivienda'], ['estudiante', 'Estudiante'],
    ['estado', 'Estado'], ['fecha', 'Fecha']
  ] },
  { id: 'resenas', titulo: 'Reseñas', columnas: [
    ['nombre', 'Nombre'], ['comentario', 'Comentario'], ['calificacion', 'Nota / 5'], ['estado', 'Estado']
  ] },
  { id: 'auditoria', titulo: 'Auditoría', columnas: [
    ['id', 'ID de auditoría'], ['fecha', 'Fecha y hora'],
    ['id_usuario_editar', 'ID de quien editó'],
    ['datos_anteriores', 'Datos anteriores'], ['datos_nuevos', 'Datos nuevos'], ['estado', 'Estado']
  ] },
  { id: 'crear-administrador', titulo: 'Crear administrador', columnas: [] }
] as const;

type Seccion = typeof SECCIONES[number];
type Fila = Record<string, string | number | boolean | null> & { id?: number };
interface PaginaAdministracion {
  filas: Fila[];
  haySiguiente: boolean;
}

@Component({
  selector: 'app-vista-admin',
  templateUrl: './vista-admin.component.html',
  styleUrl: './vista-admin.component.css'
})
export class VistaAdminComponent implements OnInit {
  readonly nombre = input.required<string>();
  readonly idCuenta = input.required<number>();
  readonly salir = output<void>();
  readonly secciones = SECCIONES;
  readonly cuentaContrasena = signal<number | null>(null);
  readonly seccion = signal<Seccion>(SECCIONES[0]);
  readonly pagina = signal(0);
  readonly busqueda = signal('');
  readonly datos = signal<PaginaAdministracion | null>(null);
  readonly cargando = signal(false);
  readonly error = signal('');
  readonly guardandoCambios = signal(false);
  readonly mensajeEstado = signal('');
  readonly accesoDenegado = signal(false);

  private readonly http = inject(HttpClient);
  private readonly referenciaDeDestruccion = inject(DestroyRef);

  panelOcupado(): boolean {
    return this.cargando() || this.guardandoCambios() || this.accesoDenegado();
  }

  ngOnInit(): void {
    this.cargar(this.seccion());
  }

  cargar(seccion: Seccion, pagina = 0, buscar = ''): void {
    if (this.panelOcupado()) {
      return;
    }
    this.mensajeEstado.set('');
    this.cerrarCambioContrasena();
    this.seccion.set(seccion);
    this.pagina.set(pagina);
    this.busqueda.set(buscar.trim());
    this.datos.set(null);
    this.error.set('');
    if (seccion.id === 'crear-administrador') {
      return;
    }

    this.cargando.set(true);
    this.http.get<PaginaAdministracion>(`${ORIGEN_API}/api/admin/${seccion.id}`, {
      withCredentials: true, params: { pagina, buscar: this.busqueda() }
    }).pipe(
      takeUntilDestroyed(this.referenciaDeDestruccion)
    ).subscribe({
      next: datos => {
        this.datos.set(datos);
        this.cargando.set(false);
      },
      error: error => {
        this.cargando.set(false);
        this.accesoDenegado.set(error.status === 401 || error.status === 403);
        if (this.accesoDenegado()) {
          this.error.set('Tu sesión ya no tiene acceso al panel. Cierra sesión e ingresa de nuevo.');
        } else if (error.status === 0) {
          this.error.set('No se pudo conectar con el servidor. Comprueba que esté iniciado y reintenta.');
        } else {
          this.error.set('No se pudo cargar esta sección.');
        }
      }
    });
  }

  esSeccionUsuarios(): boolean {
    return this.seccion().id === 'usuarios';
  }

  crearAdministrador(formulario: HTMLFormElement, correo: string, contrasena: string): void {
    if (this.panelOcupado()) {
      return;
    }
    const solicitud = this.http.post<void>(`${ORIGEN_API}/api/admin/administradores`,
      { correo, contrasena }, { withCredentials: true });
    this.guardarCambio(solicitud, 'Administrador creado.', 'El correo debe contener un @ y la contraseña debe tener al menos seis dígitos.',
      () => formulario.reset());
  }

  cerrarCambioContrasena(): void {
    this.cuentaContrasena.set(null);
  }

  cambiarContrasena(identificadorUsuario: number | undefined, contrasena: string, confirmacion: string): void {
    if (identificadorUsuario === undefined || this.panelOcupado()) {
      return;
    }
    const solicitud = this.http.patch<void>(`${ORIGEN_API}/api/admin/usuarios/${identificadorUsuario}/contrasena`,
      { contrasena, confirmacion }, { withCredentials: true });
    this.guardarCambio(solicitud, 'Contraseña guardada.', 'Escribe la misma contraseña en ambos campos. Debe tener al menos seis dígitos.',
      () => this.cerrarCambioContrasena());
  }

  cambiarEstado(identificadorUsuario: number | undefined, activo: boolean): void {
    if (identificadorUsuario === undefined || this.panelOcupado()) {
      return;
    }
    if (identificadorUsuario === this.idCuenta()) {
      return;
    }
    const solicitud = this.http.patch<void>(`${ORIGEN_API}/api/admin/usuarios/${identificadorUsuario}/estado`,
      { activo }, { withCredentials: true });
    this.guardarCambio(solicitud, 'Estado guardado.', 'No se pudo cambiar el estado.',
      () => this.cargar(this.seccion(), this.pagina(), this.busqueda()));
  }

  private guardarCambio(solicitud: Observable<void>, mensajeExito: string, mensajeValidacion: string,
    alGuardar: () => void): void {
    this.error.set('');
    this.mensajeEstado.set('');
    this.guardandoCambios.set(true);
    solicitud.pipe(takeUntilDestroyed(this.referenciaDeDestruccion)).subscribe({
      next: () => {
        this.guardandoCambios.set(false);
        alGuardar();
        this.mensajeEstado.set(mensajeExito);
      },
      error: error => {
        this.guardandoCambios.set(false);
        this.accesoDenegado.set(error.status === 401 || error.status === 403);
        if (this.accesoDenegado()) {
          this.mensajeEstado.set('Tu sesión ya no tiene acceso al panel.');
        } else if (error.status === 400) {
          this.mensajeEstado.set(mensajeValidacion);
        } else if (error.status === 409 && this.seccion().id === 'crear-administrador') {
          this.mensajeEstado.set('El correo ya está registrado.');
        } else {
          this.mensajeEstado.set('No se pudo guardar el cambio.');
        }
      }
    });
  }

  mostrarCelda(fila: Fila, nombreColumna: string): string | number {
    const valor = fila[nombreColumna];
    if (nombreColumna === 'rol' && valor === 'ADMINISTRADOR') {
      return 'Administrador';
    }
    if (nombreColumna === 'fecha' && typeof valor === 'string') {
      if (this.seccion().id === 'auditoria') {
        return valor.replace('T', ' ');
      }
      return valor.slice(0, 10).split('-').reverse().join('/');
    }
    if (typeof valor === 'boolean') {
      if (nombreColumna === 'estado' && this.seccion().id === 'resenas') {
        if (valor) {
          return 'Visible';
        }
        return 'Oculta';
      }
      if (nombreColumna === 'estado' && this.esSeccionUsuarios()) {
        if (valor) {
          return 'Activa';
        }
        return 'Inactiva';
      }
      return String(valor);
    }
    if (valor === null || valor === undefined) {
      return '—';
    }
    return valor;
  }
}

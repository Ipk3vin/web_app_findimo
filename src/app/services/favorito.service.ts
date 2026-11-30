import { ORIGEN_API } from './origen-api';
import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';

@Injectable({ providedIn: 'root' })
export class FavoritoService {
  private readonly http = inject(HttpClient);
  private readonly url = `${ORIGEN_API}/api/usuarios/favoritos/cuenta`;

  listar(cuenta: number) {
    return this.http.get<number[]>(`${this.url}/${cuenta}`, { withCredentials: true });
  }

  guardar(cuenta: number, propiedad: number, activo: boolean) {
    return this.http.put<void>(`${this.url}/${cuenta}/${propiedad}`, null, {
      withCredentials: true,
      params: { activo }
    });
  }
}

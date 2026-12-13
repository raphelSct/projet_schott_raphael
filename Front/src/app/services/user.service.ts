import { HttpClient, HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthResult, Credentials, NewUser, User } from '../models/user';

// Calls to the users API. Who is logged in is kept by the NGXS store (AuthState), not here
@Injectable({ providedIn: 'root' })
export class UserService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/users`;

  signUp(newUser: NewUser): Observable<AuthResult> {
    return this.http.post<User>(this.url, newUser, { observe: 'response' }).pipe(
      // HTTP errors first: the error of toAuthResult (token missing) already has its own message
      catchError((error: HttpErrorResponse) =>
        throwError(() => new Error(errorMessage(error, "L'inscription a échoué", { 409: 'Ce login ou cet email est déjà utilisé.' }))),
      ),
      map(toAuthResult),
    );
  }

  // The API checks the password and answers with the user and a token
  login(credentials: Credentials): Observable<AuthResult> {
    return this.http.post<User>(`${this.url}/login`, credentials, { observe: 'response' }).pipe(
      catchError((error: HttpErrorResponse) =>
        throwError(() => new Error(errorMessage(error, 'La connexion a échoué', { 401: 'Login ou mot de passe incorrect.' }))),
      ),
      map(toAuthResult),
    );
  }

  getAll(): Observable<User[]> {
    return this.http.get<User[]>(this.url);
  }

  // The API answers 204 No Content: there is nothing to read in the response
  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }
}

// The token is in the "Authorization: Bearer <token>" header of the response, not in its body
function toAuthResult(response: HttpResponse<User>): AuthResult {
  const token = response.headers.get('Authorization')?.replace(/^Bearer /i, '');
  if (!response.body || !token) {
    throw new Error("Réponse inattendue de l'API : le jeton de connexion est absent.");
  }
  return { user: response.body, token };
}

// Turns the HTTP error into a message to display (in French): components do not need to know HTTP status codes
function errorMessage(error: HttpErrorResponse, failure: string, byStatus: Record<number, string> = {}): string {
  if (error.status === 0) {
    return "Impossible de joindre l'API. Vérifiez qu'elle est bien démarrée.";
  }
  if (byStatus[error.status]) {
    return byStatus[error.status];
  }
  // 400: the API explains what is wrong with the data, in French
  if (error.status === 400 && typeof error.error?.message === 'string') {
    return error.error.message;
  }
  return `${failure} (erreur ${error.status}). Réessayez plus tard.`;
}

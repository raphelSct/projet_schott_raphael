import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { Store } from '@ngxs/store';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { ToastService } from '../services/toast.service';
import { Logout } from '../store/auth.actions';
import { AuthState } from '../store/auth.state';

// Signup and login are the only requests that do not need a token: they are how one gets it
function isPublicRequest(method: string, url: string): boolean {
  return method === 'POST' && (url === `${environment.apiUrl}/users` || url === `${environment.apiUrl}/users/login`);
}

// Sends the token in "Authorization: Bearer <token>" with every request to the API, in one place
// (the services do not know about it). When the API answers 401, the session is over: back to the login page.
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const store = inject(Store);
  const router = inject(Router);
  const toastService = inject(ToastService);

  // Only our API gets the token, never another site
  if (!request.url.startsWith(environment.apiUrl) || isPublicRequest(request.method, request.url)) {
    return next(request);
  }

  const token = store.selectSnapshot(AuthState.token);
  const authorized = token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request;

  return next(authorized).pipe(
    catchError((error: HttpErrorResponse) => {
      // Expired or missing token. Only the first of several simultaneous requests ends the session
      if (error.status === 401 && store.selectSnapshot(AuthState.isAuthenticated)) {
        const returnUrl = router.url;
        store.dispatch(new Logout()).subscribe(() => {
          toastService.error('Votre session a expiré. Reconnectez-vous.');
          router.navigate(['/login'], { queryParams: { returnUrl } });
        });
      }
      return throwError(() => error);
    }),
  );
};

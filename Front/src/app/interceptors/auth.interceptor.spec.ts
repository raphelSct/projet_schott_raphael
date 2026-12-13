import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Store, provideStore } from '@ngxs/store';
import { environment } from '../../environments/environment';
import { ToastService } from '../services/toast.service';
import { Login } from '../store/auth.actions';
import { AuthState } from '../store/auth.state';
import { authInterceptor } from './auth.interceptor';

@Component({ template: '' })
class Page {}

const pollutionsUrl = `${environment.apiUrl}/pollutions`;

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let store: Store;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideStore([AuthState]),
        provideRouter([
          { path: 'login', component: Page },
          { path: 'pollutions', component: Page },
        ]),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    store = TestBed.inject(Store);
    router = TestBed.inject(Router);
  });

  afterEach(() => backend.verify());

  const logIn = () => store.dispatch(new Login({ email: 'alice@example.test', name: 'Alice Dupont', token: 'jwt.of.alice' }));

  it('adds the token to the requests to the API', () => {
    logIn();

    http.get(pollutionsUrl).subscribe();

    expect(backend.expectOne(pollutionsUrl).request.headers.get('Authorization')).toBe('Bearer jwt.of.alice');
  });

  it('adds nothing when there is no token', () => {
    http.get(pollutionsUrl).subscribe({ error: () => undefined });

    expect(backend.expectOne(pollutionsUrl).request.headers.has('Authorization')).toBe(false);
  });

  it('never sends the token to another site', () => {
    logIn();

    http.get('https://example.com/photo.jpg').subscribe();

    expect(backend.expectOne('https://example.com/photo.jpg').request.headers.has('Authorization')).toBe(false);
  });

  it('does not send the token with the login and the signup, which are public', () => {
    logIn();

    http.post(`${environment.apiUrl}/users/login`, {}).subscribe();
    http.post(`${environment.apiUrl}/users`, {}).subscribe();

    for (const request of backend.match(() => true)) {
      expect(request.request.headers.has('Authorization')).toBe(false);
    }
  });

  it('sends the token with the other requests on users', () => {
    logIn();

    http.get(`${environment.apiUrl}/users`).subscribe();

    expect(backend.expectOne(`${environment.apiUrl}/users`).request.headers.get('Authorization')).toBe('Bearer jwt.of.alice');
  });

  describe('when the API answers 401', () => {
    it('ends the session, says why, and goes to the login page remembering where the user was', async () => {
      logIn();
      await router.navigateByUrl('/pollutions');

      http.get(pollutionsUrl).subscribe({ error: () => undefined });
      backend.expectOne(pollutionsUrl).flush({ message: 'Le jeton a expiré.' }, { status: 401, statusText: 'Unauthorized' });
      await new Promise((resolve) => setTimeout(resolve));

      expect(store.selectSnapshot(AuthState.isAuthenticated)).toBe(false);
      expect(store.selectSnapshot(AuthState.token)).toBeNull();
      expect(router.url).toBe('/login?returnUrl=%2Fpollutions');
      expect(TestBed.inject(ToastService).toasts()).toEqual([
        expect.objectContaining({ kind: 'error', message: 'Votre session a expiré. Reconnectez-vous.' }),
      ]);
    });

    it('also ends a session saved before the tokens existed (no token to send)', async () => {
      store.reset({ auth: { user: { id: 1, email: 'a@example.test', name: 'A', role: 'user' }, token: undefined, isAuthenticated: true } });

      http.get(pollutionsUrl).subscribe({ error: () => undefined });
      backend.expectOne(pollutionsUrl).flush(null, { status: 401, statusText: 'Unauthorized' });
      await new Promise((resolve) => setTimeout(resolve));

      expect(store.selectSnapshot(AuthState.isAuthenticated)).toBe(false);
    });

    it('does not warn twice when several requests fail together', async () => {
      logIn();

      http.get(pollutionsUrl).subscribe({ error: () => undefined });
      http.get(`${pollutionsUrl}/1`).subscribe({ error: () => undefined });
      for (const request of backend.match(() => true)) {
        request.flush(null, { status: 401, statusText: 'Unauthorized' });
      }
      await new Promise((resolve) => setTimeout(resolve));

      expect(TestBed.inject(ToastService).toasts()).toHaveLength(1);
    });

    it('lets the error through to the caller', () => {
      logIn();
      let status: number | undefined;

      http.get(pollutionsUrl).subscribe({ error: (error) => (status = error.status) });
      backend.expectOne(pollutionsUrl).flush(null, { status: 401, statusText: 'Unauthorized' });

      expect(status).toBe(401);
    });

    it('does not end anything for a wrong password at login (a 401 as well)', () => {
      logIn();

      http.post(`${environment.apiUrl}/users/login`, {}).subscribe({ error: () => undefined });
      backend.expectOne(`${environment.apiUrl}/users/login`).flush(null, { status: 401, statusText: 'Unauthorized' });

      expect(store.selectSnapshot(AuthState.isAuthenticated)).toBe(true);
    });
  });
});

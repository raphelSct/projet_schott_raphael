import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../environments/environment';
import { AuthResult, NewUser, User } from '../models/user';
import { UserService } from './user.service';

const newUser: NewUser = {
  username: 'adupont',
  password: 'motdepasse',
  lastName: 'Dupont',
  firstName: 'Alice',
  email: 'alice.dupont@example.com',
};
const alice: User = { id: 'abc', username: 'adupont', lastName: 'Dupont', firstName: 'Alice', email: 'alice.dupont@example.com' };

describe('UserService', () => {
  let service: UserService;
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/users`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(UserService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  // Starts a signup and returns the error message received after the given response
  function signUpMessageAfter(status: number, body: object | null = null): string | undefined {
    let message: string | undefined;
    service.signUp(newUser).subscribe({ error: (e: Error) => (message = e.message) });
    http.expectOne(url).flush(body, { status, statusText: 'Error' });
    return message;
  }

  describe('signUp', () => {
    it('sends the signup as a POST to the environment URL and returns the new user with its token', () => {
      let result: AuthResult | undefined;

      service.signUp(newUser).subscribe((r) => (result = r));

      const request = http.expectOne(url);
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual(newUser);
      request.flush(alice, { headers: { Authorization: 'Bearer jwt.of.alice' } });
      expect(result).toEqual({ user: alice, token: 'jwt.of.alice' });
    });

    it('returns a readable message when the API cannot be reached', () => {
      let message: string | undefined;

      service.signUp(newUser).subscribe({ error: (e: Error) => (message = e.message) });

      http.expectOne(url).error(new ProgressEvent('error'), { status: 0 });
      expect(message).toContain("Impossible de joindre l'API");
    });

    it('reports a username or email already in use', () => {
      expect(signUpMessageAfter(409)).toBe('Ce login ou cet email est déjà utilisé.');
    });

    it("shows the API's explanation for invalid data", () => {
      expect(signUpMessageAfter(400, { message: "Le format de l'email est invalide." })).toBe("Le format de l'email est invalide.");
    });
  });

  describe('login', () => {
    it('logs in with a POST of the credentials and returns the user with the token of the Authorization header', () => {
      let result: AuthResult | undefined;
      service.login({ username: 'adupont', password: 'motdepasse' }).subscribe((r) => (result = r));

      const request = http.expectOne(`${url}/login`);
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({ username: 'adupont', password: 'motdepasse' });
      request.flush(alice, { headers: { Authorization: 'Bearer jwt.of.alice' } });
      expect(result).toEqual({ user: alice, token: 'jwt.of.alice' });
    });

    it('fails clearly when the API does not send the token (for example, a CORS configuration that hides the header)', () => {
      let message: string | undefined;
      service.login({ username: 'adupont', password: 'motdepasse' }).subscribe({ error: (e: Error) => (message = e.message) });

      http.expectOne(`${url}/login`).flush(alice);

      expect(message).toContain('le jeton de connexion est absent');
    });

    it('reports wrong credentials', () => {
      let message: string | undefined;

      service.login({ username: 'adupont', password: 'mauvais' }).subscribe({ error: (e: Error) => (message = e.message) });
      http.expectOne(`${url}/login`).flush(null, { status: 401, statusText: 'Unauthorized' });

      expect(message).toBe('Login ou mot de passe incorrect.');
    });
  });

  it('gets the list of users with a GET', () => {
    let result: User[] | undefined;

    service.getAll().subscribe((u) => (result = u));

    const request = http.expectOne(url);
    expect(request.request.method).toBe('GET');
    request.flush([alice]);
    expect(result).toEqual([alice]);
  });

  it('deletes a user with a DELETE on its id', () => {
    service.delete('abc').subscribe();

    expect(http.expectOne(`${url}/abc`).request.method).toBe('DELETE');
  });
});

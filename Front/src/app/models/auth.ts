// Logged-in user kept in the store. The profile is simulated: the name and email are the ones of the account,
// the id and the role are made up. The real proof of identity is the token (see AuthStateModel).
export interface UserProfile {
  id: number;
  email: string;
  name: string; // "nom" in the exercise: the code is written in English
  role: string;
}

export interface AuthStateModel {
  user: UserProfile | null;
  // JWT given by the API at login, sent back in the Authorization header of every request (see authInterceptor).
  // Kept in localStorage with the rest of the state: simple, but readable by any script of the page.
  token: string | null;
  isAuthenticated: boolean;
}

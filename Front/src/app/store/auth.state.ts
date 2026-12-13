import { Injectable } from '@angular/core';
import { Action, Selector, State, StateContext } from '@ngxs/store';
import { AuthStateModel, UserProfile } from '../models/auth';
import { Login, Logout } from './auth.actions';

const defaults: AuthStateModel = { user: null, token: null, isAuthenticated: false };

// Who is logged in. Saved in localStorage by the storage plugin (see app.config.ts), so it survives a page reload.
@State<AuthStateModel>({ name: 'auth', defaults })
@Injectable()
export class AuthState {
  @Selector()
  static user(state: AuthStateModel): UserProfile | null {
    return state.user;
  }

  // Read by the interceptor, which sends it to the API
  @Selector()
  static token(state: AuthStateModel): string | null {
    return state.token;
  }

  @Selector()
  static isAuthenticated(state: AuthStateModel): boolean {
    return state.isAuthenticated;
  }

  // Name to display for the logged-in user
  @Selector()
  static username(state: AuthStateModel): string | null {
    return state.user?.name ?? null;
  }

  @Action(Login)
  login(context: StateContext<AuthStateModel>, { payload }: Login): void {
    const { token, ...profile } = payload;
    context.patchState({ user: { id: 1, ...profile, role: 'user' }, token, isAuthenticated: true });
  }

  @Action(Logout)
  logout(context: StateContext<AuthStateModel>): void {
    context.setState(defaults);
  }
}

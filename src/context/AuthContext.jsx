/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useState } from 'react';

const AuthContext = createContext(null);
const AUTH_STORAGE_KEY = 'edutracker_auth';
const API_URL = 'http://localhost:3000/api';

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [auth, setAuth] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY));
    } catch {
      return null;
    }
  });

  const authenticate = async (path, payload) => {
    const response = await fetch(`${API_URL}/auth/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Authentication failed.');
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(data));
    setAuth(data);
  };

  const login = (identifier, password) => authenticate('login', { identifier, email: identifier, password });
  const register = (name, email, password) => authenticate('register', { name, email, password });

  const continueAsGuest = () => {
    const guestAuth = {
      guest: true,
      user: { id: 'guest', name: 'Guest' },
    };
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(guestAuth));
    setAuth(guestAuth);
  };

  const logout = async () => {
    if (auth?.token) {
      await fetch(`${API_URL}/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${auth.token}` },
      }).catch(() => {});
    }
    localStorage.removeItem(AUTH_STORAGE_KEY);
    setAuth(null);
  };

  return (
    <AuthContext.Provider value={{ auth, user: auth?.user || null, login, register, continueAsGuest, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogIn, UserPlus, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const Login = () => {
  const { login, register, continueAsGuest } = useAuth();
  const navigate = useNavigate();
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [userId, setUserId] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (isRegister) await register(userId, name, email, password);
      else await login(identifier, password);
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-surface/70 backdrop-blur-xl border border-white/10 rounded-3xl p-8 shadow-2xl">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
            EduTracker
          </h1>
          <p className="text-gray-400 mt-2">{isRegister ? 'Create your account' : 'Sign in to your account'}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {isRegister && (
            <>
              <div>
                <label className="block text-sm text-gray-400 mb-1" htmlFor="userId">User ID</label>
                <input id="userId" value={userId} onChange={e => setUserId(e.target.value)} required autoComplete="username" pattern="[A-Za-z0-9_-]+" title="Use letters, numbers, underscores, or hyphens." className="w-full bg-black/30 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-primary" />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1" htmlFor="name">Name</label>
                <input id="name" value={name} onChange={e => setName(e.target.value)} required className="w-full bg-black/30 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-primary" />
              </div>
            </>
          )}
          {isRegister ? (
            <div>
              <label className="block text-sm text-gray-400 mb-1" htmlFor="email">Email</label>
              <input id="email" type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" className="w-full bg-black/30 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-primary" />
            </div>
          ) : (
            <div>
              <label className="block text-sm text-gray-400 mb-1" htmlFor="identifier">User ID or Email</label>
              <input id="identifier" type="text" value={identifier} onChange={e => setIdentifier(e.target.value)} required autoComplete="username" className="w-full bg-black/30 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-primary" />
            </div>
          )}
          <div>
            <label className="block text-sm text-gray-400 mb-1" htmlFor="password">Password</label>
            <input id="password" type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={6} className="w-full bg-black/30 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-white/10" />
          </div>
          {error && <p role="alert" className="text-red-400 text-sm">{error}</p>}
          <button type="submit" disabled={submitting} className="w-full bg-primary hover:bg-primary/80 disabled:opacity-60 text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2">
            {isRegister ? <UserPlus size={18} /> : <LogIn size={18} />}
            {submitting ? 'Please wait...' : isRegister ? 'Create Account' : 'Sign In'}
          </button>
        </form>

        <button type="button" onClick={() => { setIsRegister(v => !v); setError(''); }} className="w-full mt-4 text-sm text-primary hover:text-accent">
          {isRegister ? 'Already have an account? Sign in' : "Don't have an account? Create one"}
        </button>

        <div className="flex items-center gap-3 my-5">
          <div className="flex-1 h-px bg-white/10" />
          <span className="text-xs text-gray-500 uppercase">or</span>
          <div className="flex-1 h-px bg-white/10" />
        </div>

        <button
          type="button"
          onClick={() => {
            continueAsGuest();
            navigate('/dashboard');
          }}
          className="w-full border border-white/10 hover:bg-white/5 text-gray-200 py-3 rounded-xl font-bold flex items-center justify-center gap-2"
        >
          <UserRound size={18} />
          Continue as Guest
        </button>
      </div>
    </div>
  );
};

export default Login;

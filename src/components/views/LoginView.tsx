import React, { useState } from 'react';
import { useApp } from '../../store/AppContext.tsx';

export const LoginView: React.FC = () => {
  const { signIn, loginError } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localErr, setLocalErr] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setLocalErr('Enter your email and password');
      return;
    }
    setLocalErr('');
    setIsLoading(true);
    try {
      const ok = await signIn(email.trim(), password);
      if (!ok) {
        setLocalErr('Wrong email or password');
      }
    } catch {
      setLocalErr('No connection. Try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div id="loginView">
      <div className="card login">
        <div className="lg">
          <svg viewBox="0 0 48 48">
            <circle cx="24" cy="24" r="23" fill="#3B82F6" />
            <path
              d="M24 9c5 7 10 12 10 18a10 10 0 0 1-20 0c0-6 5-11 10-18z"
              fill="#fff"
            />
            <path
              d="M19 28a5 5 0 0 0 5 5"
              stroke="#3B82F6"
              strokeWidth="2.4"
              fill="none"
              strokeLinecap="round"
            />
          </svg>
        </div>
        <h2>Sign in</h2>
        <div className="msg">
          Use the account given to you by the administrator
        </div>

        <form onSubmit={handleSubmit}>
          <label htmlFor="em">Email</label>
          <input
            id="em"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={isLoading}
            autoFocus
          />

          <label htmlFor="pw">Password</label>
          <input
            id="pw"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={isLoading}
          />

          <button
            type="submit"
            className="main"
            id="loginBtn"
            disabled={isLoading}
          >
            {isLoading ? 'Signing in…' : 'Sign in'}
          </button>

          <div className="msg err" id="loginErr">
            {localErr || loginError}
          </div>
        </form>
      </div>
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';

export default function GoogleSignInButton({ text = 'continue_with', onError, onSuccess }) {
  const { loginWithGoogle } = useAuth();
  const googleBtnRef = useRef(null);
  const [clientId, setClientId] = useState('');
  const [allowDevFallback, setAllowDevFallback] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Fetch configured Google Client ID from backend
    fetch('/api/auth/google-client-id')
      .then(res => res.json())
      .then(data => {
        if (data.clientId) {
          setClientId(data.clientId);
        }
        setAllowDevFallback(Boolean(data.allowDevFallback));
      })
      .catch(err => console.warn('Could not fetch google client id:', err));
  }, []);

  useEffect(() => {
    if (!clientId) return;

    // Check if Google GSI SDK is ready
    const initGsi = () => {
      if (window.google?.accounts?.id && googleBtnRef.current) {
        try {
          window.google.accounts.id.initialize({
            client_id: clientId,
            callback: handleCredentialResponse
          });

          window.google.accounts.id.renderButton(googleBtnRef.current, {
            theme: 'outline',
            size: 'large',
            width: 320,
            text: text,
            shape: 'rectangular',
            logo_alignment: 'left'
          });
        } catch (e) {
          console.warn('GSI render error:', e);
        }
      } else {
        setTimeout(initGsi, 200);
      }
    };

    initGsi();
  }, [clientId, text]);

  const handleCredentialResponse = async (response) => {
    if (!response.credential) return;
    setLoading(true);
    try {
      await loginWithGoogle(response.credential);
      if (onSuccess) onSuccess();
    } catch (err) {
      console.error('Google login failed:', err);
      if (onError) onError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Fallback demo login strictly limited to local dev when GOOGLE_CLIENT_ID is not configured
  const handleFallbackClick = async () => {
    if (!allowDevFallback) {
      if (onError) onError('Google Sign-In is not configured on this deployment. Please use username/password or Guest mode.');
      return;
    }
    setLoading(true);
    try {
      // Create a standard base64 encoded JWT structure for dev environment
      const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
      const payload = btoa(JSON.stringify({
        sub: 'google_' + Math.floor(10000000 + Math.random() * 90000000),
        email: 'alex.candidate@gmail.com',
        name: 'Alex Johnson',
        picture: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop&crop=face'
      }));
      const mockJwt = `${header}.${payload}.signature`;

      await loginWithGoogle(mockJwt);
      if (onSuccess) onSuccess();
    } catch (err) {
      if (onError) onError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="google-auth-container">
      {/* If Google Client ID is configured, render official Google button */}
      {clientId ? (
        <div ref={googleBtnRef} className="google-gsi-wrapper"></div>
      ) : (
        /* Fallback button when client ID is not yet provided in .env */
        <button
          type="button"
          onClick={handleFallbackClick}
          disabled={loading}
          className="google-custom-btn"
          title="Sign in with Google Account (Dev Mode)"
        >
          <svg className="google-icon" viewBox="0 0 24 24" width="20" height="20">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
          </svg>
          <span>{loading ? 'Signing in with Google...' : 'Continue with Google'}</span>
        </button>
      )}
    </div>
  );
}


import {
  createContext,
  useContext,
  useEffect,
  useState,
} from 'react';

import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const savedUser = localStorage.getItem('opspulse_user');
    return savedUser ? JSON.parse(savedUser) : null;
  });

  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const restoreSession = async () => {
      const token = localStorage.getItem('opspulse_token');

      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const response = await api.get('/auth/me');
        setUser(response.data.user);
        localStorage.setItem(
          'opspulse_user',
          JSON.stringify(response.data.user)
        );
      } catch {
        localStorage.removeItem('opspulse_token');
        localStorage.removeItem('opspulse_user');
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    restoreSession();
  }, []);

  const login = async (email, password) => {
    const response = await api.post('/auth/login', {
      email,
      password,
    });

    const { user, token } = response.data;

    localStorage.setItem('opspulse_token', token);
    localStorage.setItem('opspulse_user', JSON.stringify(user));

    setUser(user);
    return user;
  };

  const logout = () => {
    localStorage.removeItem('opspulse_token');
    localStorage.removeItem('opspulse_user');
    setUser(null);
  };

  const value = {
  user,
  loading,
  login,
  logout,
  isAdmin: user?.role?.toLowerCase() === 'admin',
  isDevOps: user?.role?.toLowerCase() === 'devops engineer',
  isDeveloper: user?.role?.toLowerCase() === 'developer',
};

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }

  return context;
}

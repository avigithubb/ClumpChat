import { createContext, useCallback, useContext, useEffect, useState } from "react";
import api from "../api/client";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => localStorage.getItem("clumpchat_token") || null);
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem("clumpchat_user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(Boolean(localStorage.getItem("clumpchat_token")));

  const persistAuth = useCallback((nextToken, nextUser) => {
    setToken(nextToken);
    setUser(nextUser);
    if (nextToken && nextUser) {
      localStorage.setItem("clumpchat_token", nextToken);
      localStorage.setItem("clumpchat_user", JSON.stringify(nextUser));
    } else {
      localStorage.removeItem("clumpchat_token");
      localStorage.removeItem("clumpchat_user");
    }
  }, []);

  useEffect(() => {
    const verifySession = async () => {
      const storedToken = localStorage.getItem("clumpchat_token");
      if (!storedToken) {
        setLoading(false);
        return;
      }
      try {
        const { data } = await api.get("/auth/me");
        persistAuth(storedToken, data.user);
      } catch {
        persistAuth(null, null);
      } finally {
        setLoading(false);
      }
    };

    verifySession();
  }, [persistAuth]);

  useEffect(() => {
    const handleUnauthorized = () => {
      persistAuth(null, null);
    };
    window.addEventListener("clumpchat:unauthorized", handleUnauthorized);
    return () => window.removeEventListener("clumpchat:unauthorized", handleUnauthorized);
  }, [persistAuth]);

  const register = useCallback(
    async ({ name, username, email, password }) => {
      const { data } = await api.post("/auth/register", { name, username, email, password });
      persistAuth(data.token, data.user);
      return data.user;
    },
    [persistAuth]
  );

  const login = useCallback(
    async ({ identifier, password }) => {
      const { data } = await api.post("/auth/login", { identifier, password });
      persistAuth(data.token, data.user);
      return data.user;
    },
    [persistAuth]
  );

  const googleLogin = useCallback(
    async (credential) => {
      const { data } = await api.post("/auth/google", { credential });
      persistAuth(data.token, data.user);
      return data.user;
    },
    [persistAuth]
  );

  const logout = useCallback(async () => {
    try {
      if (token) {
        await api.post("/auth/logout");
      }
    } catch {
      // Ignore network errors during logout so local session always clears
    } finally {
      persistAuth(null, null);
    }
  }, [token, persistAuth]);

  const updateProfile = useCallback(
    async (payload) => {
      const { data } = await api.put("/auth/profile", payload);
      persistAuth(token, data.user);
      return data.user;
    },
    [token, persistAuth]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(token && user),
        register,
        login,
        googleLogin,
        logout,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
};

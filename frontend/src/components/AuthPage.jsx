import { useState } from "react";
import {
  MessageSquareText,
  Mail,
  Lock,
  User,
  AtSign,
  KeyRound,
  Eye,
  EyeOff,
  Loader2,
  Sun,
  Moon,
  ShieldCheck,
  Zap,
  Users,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { extractErrorMessage } from "../api/client";

const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#EA4335"
      d="M12 10.2v3.9h5.5c-.24 1.25-.96 2.31-2.04 3.02l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.48 0-.72-.06-1.42-.19-2.08H12z"
    />
    <path
      fill="#34A853"
      d="M12 22c2.7 0 4.97-.9 6.62-2.42l-3.3-2.56c-.9.6-2.05.96-3.32.96-2.55 0-4.71-1.72-5.48-4.04H3.1v2.64A9.99 9.99 0 0 0 12 22z"
    />
    <path
      fill="#4A90E2"
      d="M6.52 13.94A5.98 5.98 0 0 1 6.2 12c0-.68.12-1.34.32-1.94V7.42H3.1A9.99 9.99 0 0 0 2 12c0 1.61.39 3.13 1.1 4.58l3.42-2.64z"
    />
    <path
      fill="#FBBC05"
      d="M12 6.02c1.47 0 2.79.5 3.83 1.5l2.87-2.87C16.96 3.02 14.7 2 12 2A9.99 9.99 0 0 0 3.1 7.42l3.42 2.64C7.29 7.74 9.45 6.02 12 6.02z"
    />
  </svg>
);

const AuthPage = () => {
  const { login, register, googleLogin } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [mode, setMode] = useState("login");

  // Separate controlled states so Login and Create Account never bleed into each other
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  const [regName, setRegName] = useState("");
  const [regUsername, setRegUsername] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regConfirmPassword, setRegConfirmPassword] = useState("");
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegConfirmPassword, setShowRegConfirmPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const resetAllFields = () => {
    setLoginIdentifier("");
    setLoginPassword("");
    setShowLoginPassword(false);
    setRegName("");
    setRegUsername("");
    setRegEmail("");
    setRegPassword("");
    setRegConfirmPassword("");
    setShowRegPassword(false);
    setShowRegConfirmPassword(false);
    setError("");
    setInfo("");
  };

  const switchMode = (nextMode) => {
    resetAllFields();
    setMode(nextMode);
  };

  const handleGenerateStrongPassword = () => {
    const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    const lower = "abcdefghijkmnpqrstuvwxyz";
    const digits = "23456789";
    const symbols = "!@#$%^&*-_+=?";
    const all = upper + lower + digits + symbols;

    const pick = (chars) => {
      const arr = new Uint32Array(1);
      crypto.getRandomValues(arr);
      return chars[arr[0] % chars.length];
    };

    const required = [pick(upper), pick(lower), pick(digits), pick(symbols)];
    for (let i = required.length; i < 14; i += 1) {
      required.push(pick(all));
    }

    // Shuffle using Fisher-Yates
    for (let i = required.length - 1; i > 0; i -= 1) {
      const arr = new Uint32Array(1);
      crypto.getRandomValues(arr);
      const j = arr[0] % (i + 1);
      [required[i], required[j]] = [required[j], required[i]];
    }

    const generated = required.join("");
    setRegPassword(generated);
    setRegConfirmPassword(generated);
    setShowRegPassword(true);
    setShowRegConfirmPassword(true);
    setError("");
  };

  const handleGoogleOAuth = () => {
    setError("");
    setInfo("");
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

    if (!clientId) {
      setInfo(
        "Add VITE_GOOGLE_CLIENT_ID (frontend) and GOOGLE_CLIENT_ID (backend) to your .env files to enable Google Sign-In."
      );
      return;
    }

    if (!window.google?.accounts?.id) {
      setError("Google Sign-In script is still loading. Please try again in a moment.");
      return;
    }

    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: async (response) => {
        if (!response?.credential) {
          setError("Google Sign-In did not return a credential.");
          return;
        }
        setSubmitting(true);
        try {
          await googleLogin(response.credential);
        } catch (err) {
          setError(extractErrorMessage(err, "Google Sign-In failed."));
        } finally {
          setSubmitting(false);
        }
      },
    });

    window.google.accounts.id.prompt((notification) => {
      if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
        setInfo("If the Google popup was blocked or dismissed, allow popups and try again.");
      }
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setInfo("");

    if (mode === "login") {
      if (!loginIdentifier.trim()) {
        setError("Please enter your email or username.");
        return;
      }
      if (!loginPassword) {
        setError("Please enter your password.");
        return;
      }

      setSubmitting(true);
      try {
        await login({
          identifier: loginIdentifier.trim(),
          password: loginPassword,
        });
      } catch (err) {
        setError(extractErrorMessage(err, "Authentication failed. Please try again."));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Create Account validation
    if (regName.trim().length < 2) {
      setError("Full name must be at least 2 characters.");
      return;
    }
    const cleanUsername = regUsername.trim().toLowerCase();
    if (cleanUsername && (cleanUsername.length < 3 || !/^[a-z0-9_.]+$/.test(cleanUsername))) {
      setError(
        "Username must be at least 3 characters and use only letters, numbers, dots, or underscores."
      );
      return;
    }
    if (!regEmail.trim() || !regEmail.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    const strongPasswordRegex = /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
    if (!strongPasswordRegex.test(regPassword)) {
      setError(
        "Password must be at least 8 characters and include at least one uppercase letter, one number, and one special character."
      );
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setError("Passwords do not match. Please re-enter your password.");
      return;
    }

    setSubmitting(true);
    try {
      await register({
        name: regName.trim(),
        ...(cleanUsername ? { username: cleanUsername } : {}),
        email: regEmail.trim(),
        password: regPassword,
      });
    } catch (err) {
      setError(extractErrorMessage(err, "Registration failed. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <button
        type="button"
        className="icon-btn auth-theme-toggle"
        onClick={toggleTheme}
        title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
        aria-label="Toggle theme"
      >
        {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
      </button>

      <div className="auth-container">
        <div className="auth-hero">
          <div className="brand-badge">
            <MessageSquareText size={26} />
            <span>ClumpChat</span>
          </div>
          <h1>Real-time messaging, built for speed and clarity.</h1>
          <p>
            Connect instantly with teammates and friends. Built with React, Node.js, Express,
            MongoDB, Socket.IO, and JWT authentication.
          </p>

          <ul className="auth-highlights">
            <li>
              <Zap size={18} />
              <span>Instant delivery, read receipts &amp; typing indicators</span>
            </li>
            <li>
              <Users size={18} />
              <span>One-to-one messaging, group chats &amp; file sharing</span>
            </li>
            <li>
              <ShieldCheck size={18} />
              <span>Salted bcrypt password hashing &amp; JWT sessions</span>
            </li>
          </ul>
        </div>

        <div className="auth-card">
          <div className="auth-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={`auth-tab ${mode === "login" ? "active" : ""}`}
              onClick={() => switchMode("login")}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              className={`auth-tab ${mode === "register" ? "active" : ""}`}
              onClick={() => switchMode("register")}
            >
              Create Account
            </button>
          </div>

          <div className="auth-heading">
            <h2>{mode === "login" ? "Welcome back" : "Join ClumpChat"}</h2>
            <p>
              {mode === "login"
                ? "Sign in with your email or username to continue."
                : "Register in seconds and start chatting in real time."}
            </p>
          </div>

          {error && (
            <div className="form-alert error" role="alert">
              {error}
            </div>
          )}

          {info && (
            <div className="form-alert success" role="status">
              {info}
            </div>
          )}

          {mode === "login" ? (
            <form key="login-form" onSubmit={handleSubmit} className="auth-form" autoComplete="off" noValidate>
              <div className="form-group">
                <label htmlFor="login-identifier">Email or Username</label>
                <div className="input-with-icon">
                  <Mail size={17} />
                  <input
                    id="login-identifier"
                    name="loginIdentifier"
                    type="text"
                    placeholder="you@example.com or username"
                    value={loginIdentifier}
                    onChange={(e) => setLoginIdentifier(e.target.value)}
                    autoComplete="off"
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="login-password">Password</label>
                <div className="input-with-icon">
                  <Lock size={17} />
                  <input
                    id="login-password"
                    name="loginPassword"
                    type={showLoginPassword ? "text" : "password"}
                    placeholder="Enter password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    autoComplete="new-password"
                    required
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowLoginPassword((prev) => !prev)}
                    aria-label={showLoginPassword ? "Hide password" : "Show password"}
                  >
                    {showLoginPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <button type="submit" className="btn-primary auth-submit" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 size={17} className="spin" />
                    Signing in...
                  </>
                ) : (
                  "Sign In"
                )}
              </button>
            </form>
          ) : (
            <form key="register-form" onSubmit={handleSubmit} className="auth-form" autoComplete="off" noValidate>
              <div className="form-group">
                <label htmlFor="reg-name">Full Name</label>
                <div className="input-with-icon">
                  <User size={17} />
                  <input
                    id="reg-name"
                    name="regName"
                    type="text"
                    placeholder="e.g. Aarav Sharma"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    autoComplete="off"
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="reg-username">Username (optional)</label>
                <div className="input-with-icon">
                  <AtSign size={17} />
                  <input
                    id="reg-username"
                    name="regUsername"
                    type="text"
                    placeholder="Optional — e.g. aarav_sharma"
                    value={regUsername}
                    onChange={(e) => setRegUsername(e.target.value)}
                    autoComplete="off"
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="reg-email">Email Address</label>
                <div className="input-with-icon">
                  <Mail size={17} />
                  <input
                    id="reg-email"
                    name="regEmail"
                    type="email"
                    placeholder="you@example.com"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    autoComplete="off"
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <div className="label-with-action">
                  <label htmlFor="reg-password">Password</label>
                  <button
                    type="button"
                    className="generate-pw-btn"
                    onClick={handleGenerateStrongPassword}
                    title="Generate strong password"
                    aria-label="Generate strong password"
                  >
                    <KeyRound size={12} />
                    <span>Generate strong password</span>
                  </button>
                </div>
                <div className="input-with-icon">
                  <Lock size={17} />
                  <input
                    id="reg-password"
                    name="regPassword"
                    type={showRegPassword ? "text" : "password"}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    autoComplete="off"
                    required
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowRegPassword((prev) => !prev)}
                    aria-label={showRegPassword ? "Hide password" : "Show password"}
                  >
                    {showRegPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="reg-confirm-password">Confirm Password</label>
                <div className="input-with-icon">
                  <Lock size={17} />
                  <input
                    id="reg-confirm-password"
                    name="regConfirmPassword"
                    type={showRegConfirmPassword ? "text" : "password"}
                    placeholder="Re-enter your password"
                    value={regConfirmPassword}
                    onChange={(e) => setRegConfirmPassword(e.target.value)}
                    autoComplete="off"
                    required
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowRegConfirmPassword((prev) => !prev)}
                    aria-label={showRegConfirmPassword ? "Hide password" : "Show password"}
                  >
                    {showRegConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <button type="submit" className="btn-primary auth-submit" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 size={17} className="spin" />
                    Creating account...
                  </>
                ) : (
                  "Create Account"
                )}
              </button>
            </form>
          )}

          <div className="auth-divider">
            <span>or</span>
          </div>

          <button type="button" className="btn-google" onClick={handleGoogleOAuth}>
            <GoogleIcon />
            <span>Continue with Google</span>
          </button>

          <p className="auth-switch-hint">
            {mode === "login" ? "New to ClumpChat? " : "Already have an account? "}
            <button
              type="button"
              className="link-btn"
              onClick={() => switchMode(mode === "login" ? "register" : "login")}
            >
              {mode === "login" ? "Create an account" : "Sign in instead"}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
};

export default AuthPage;

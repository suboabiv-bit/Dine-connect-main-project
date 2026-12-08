
import { useState } from "react";
import "./login.css";
import { API_BASE_URL, apiFetch as fetch } from "../../config/api";

function LoginPage({
  onBack,
  onSuccess,
  loginRole = "admin",
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isKitchen = loginRole === "kitchen";
  const pageTitle = isKitchen ? "Kitchen Staff Login" : "Admin Login";

  const handleLogin = async (event) => {
    event.preventDefault();

    setError("");
    setSubmitting(true);

    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          username: username.trim(),
          password,
          role: loginRole,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Invalid username or password.");
      }

      if (result.user?.role !== loginRole) {
        throw new Error("You are not authorized to access this login.");
      }

      onSuccess(result.user);
    } catch (loginError) {
      setError(
        loginError.message || "Unable to sign in. Please try again."
      );
      setPassword("");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">

        <h1>DineConnect</h1>

        <p>
          {isKitchen
            ? "KITCHEN MANAGEMENT PORTAL"
            : "ADMIN MANAGEMENT PORTAL"}
        </p>

        <h2>{pageTitle}</h2>

        <p>Please login to continue.</p>

        <form onSubmit={handleLogin}>

          <div className="form-group">
            <label>Username</label>

            <input
              type="text"
              placeholder="Enter your username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label>Password</label>

            <div className="password-field">
              <input
                type={showPassword ? "text" : "password"}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />

              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          {error && (
            <p className="error-message">{error}</p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="login-button"
          >
            {submitting ? "Logging in..." : "Login"}
          </button>

        </form>

        <button
          type="button"
          onClick={onBack}
          className="back-button"
        >
          Back
        </button>

      </div>
    </div>
  );
}

export default LoginPage;

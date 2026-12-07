// Pantalla de login del panel (spec-06 E3): mismos textos, campos y estilos que tenía App. El estado y el envío viven
// en useLogin.
import React from 'react';
import type { LoginFieldProps, LoginFormProps } from '../../types/auth.types';

/** Campo con su etiqueta (usuario o contraseña). */
const LoginField: React.FC<LoginFieldProps> = ({ label, type, value, onChange, autoComplete, disabled }) => (
  <div style={{ display: 'grid', gap: '6px' }}>
    <label style={{ fontSize: '12px', color: '#576071' }}>{label}</label>
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      autoComplete={autoComplete}
      required
      disabled={disabled}
      style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #dfe3ea' }}
    />
  </div>
);

/** Formulario centrado: usuario, contraseña, mensaje de error y botón (bloqueado mientras carga o en espera). */
export const LoginForm: React.FC<LoginFormProps> = ({ login }) => {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void login.submit();
  };

  return (
    <div className="app-container" style={{ alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
      <form
        onSubmit={handleSubmit}
        style={{ width: '100%', maxWidth: '420px', border: '1px solid #e6e8ee', borderRadius: '12px', padding: '18px', background: 'white' }}
      >
        <div style={{ fontSize: '20px', fontWeight: 700, marginBottom: '6px' }}>Login</div>
        <div style={{ color: '#576071', marginBottom: '14px' }}>Ingresa tus credenciales para continuar</div>
        <div style={{ display: 'grid', gap: '10px' }}>
          <LoginField label="Usuario" type="text" value={login.username} onChange={login.setUsername} autoComplete="username" disabled={login.loading} />
          <LoginField label="Contraseña" type="password" value={login.password} onChange={login.setPassword} autoComplete="current-password" disabled={login.loading} />
        </div>
        {login.error && <div style={{ marginTop: '12px', color: '#b00020', fontSize: '14px' }}>{login.error}</div>}
        <button
          type="submit"
          disabled={login.blocked}
          style={{ marginTop: '14px', width: '100%', padding: '10px 12px', borderRadius: '10px', border: 'none', background: '#008069', color: 'white', fontWeight: 700, cursor: login.blocked ? 'not-allowed' : 'pointer' }}
        >
          {login.loading ? 'Ingresando...' : 'Login'}
        </button>
      </form>
    </div>
  );
};

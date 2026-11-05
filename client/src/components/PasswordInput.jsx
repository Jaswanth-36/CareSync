import { useState } from 'react';
import Icon from './Icon';

// Password field with a show / hide button. Pass any normal <input> props (value, onChange, placeholder, ...).
export default function PasswordInput({ className = '', ...props }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="pw-field">
      <input {...props} className={`input ${className}`} type={visible ? 'text' : 'password'} />
      <button
        type="button"
        className="pw-toggle"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        title={visible ? 'Hide password' : 'Show password'}
      >
        <Icon name={visible ? 'eyeoff' : 'eye'} size={20} />
      </button>
    </div>
  );
}

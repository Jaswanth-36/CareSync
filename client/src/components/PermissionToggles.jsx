import { PERMISSIONS } from '../utils/labels';

export default function PermissionToggles({ value, onChange, disabled = false }) {
  return (
    <div className="perms">
      {PERMISSIONS.map(([key, label, desc]) => (
        <label key={key} className={`perm ${disabled ? 'off' : ''}`}>
          <input type="checkbox" checked={!!value[key]} disabled={disabled} onChange={(e) => onChange({ ...value, [key]: e.target.checked })} />
          <span><b>{label}</b><small>{desc}</small></span>
        </label>
      ))}
    </div>
  );
}

import { assetUrl } from '../api/client';

const COLORS = ['#14b8a6', '#6366f1', '#f59e0b', '#ec4899', '#0ea5e9', '#22c55e', '#a855f7', '#ef4444'];

export default function Avatar({ user, size = 40, ring = false }) {
  const name = user?.name || '?';
  const color = COLORS[(name.charCodeAt(0) + name.length) % COLORS.length];
  const style = { width: size, height: size, fontSize: size * 0.42 };
  const inner = user?.avatar ? (
    <img className="avatar" style={style} src={assetUrl(user.avatar)} alt={name} loading="lazy" />
  ) : (
    <span className="avatar" style={{ ...style, background: color }} aria-label={name}>
      {name.charAt(0).toUpperCase()}
    </span>
  );
  return ring ? <span className="avatar-ring">{inner}</span> : inner;
}

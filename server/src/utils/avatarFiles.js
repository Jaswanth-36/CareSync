const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', '..', 'uploads');

// Deletes a previously uploaded avatar. Only touches files that live inside the uploads folder.
exports.removeAvatarFile = (avatarPath) => {
  if (!avatarPath || !String(avatarPath).startsWith('/uploads/')) return;
  const file = path.join(dir, path.basename(avatarPath));
  fs.unlink(file, () => {}); // ignore "already gone"
};

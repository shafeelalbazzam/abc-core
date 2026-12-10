export const DEFAULT_AVATAR_URL = '/default-character-avatar.svg';

export const getProfileAvatar = (avatar) =>
  typeof avatar === 'string' && avatar.trim() ? avatar.trim() : DEFAULT_AVATAR_URL;

export const handleProfileAvatarError = (event) => {
  const image = event.currentTarget;
  image.onerror = null;
  image.src = DEFAULT_AVATAR_URL;
};

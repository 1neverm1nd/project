export { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

// Generate login URL at runtime so redirect URI reflects the current origin.
export const getLoginUrl = () => {
  // Добавляем значения по умолчанию (fallback), чтобы URL не был пустым
  const oauthPortalUrl =
    import.meta.env.VITE_OAUTH_PORTAL_URL || "http://localhost:3000";
  const appId = import.meta.env.VITE_APP_ID || "default_app";

  const redirectUri = `${window.location.origin}/api/oauth/callback`;
  const state = btoa(redirectUri);

  try {
    // Пытаемся создать URL
    const url = new URL(`${oauthPortalUrl}/app-auth`);
    url.searchParams.set("appId", appId);
    url.searchParams.set("redirectUri", redirectUri);
    url.searchParams.set("state", state);
    url.searchParams.set("type", "signIn");

    return url.toString();
  } catch (e) {
    // Если всё равно ошибка, просто возвращаем заглушку, чтобы сайт не падал
    console.warn("OAuth URL configuration missing, using fallback");
    return `${window.location.origin}/login`;
  }
};

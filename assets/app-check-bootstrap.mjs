export async function bootstrapAppCheck(app, siteKey, loadSdk, warn = console.warn) {
  if (typeof siteKey !== 'string' || !siteKey.trim()) return 'not-configured';
  try {
    const { initializeAppCheck, ReCaptchaEnterpriseProvider } = await loadSdk();
    initializeAppCheck(app, {provider: new ReCaptchaEnterpriseProvider(siteKey.trim()), isTokenAutoRefreshEnabled: true});
    return 'initialized';
  } catch {
    warn('SpaTally App Check initialization failed; enforcement must remain disabled during rollout.');
    return 'failed';
  }
}

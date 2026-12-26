const local = import.meta.env.DEV && location.hostname === '127.0.0.1';
const productionTest = import.meta.env.PROD && location.href === 'https://hemu.krd/#rum-test';

if ((local && location.pathname === '/') || productionTest) {
  const applicationId = import.meta.env.VITE_DD_APPLICATION_ID;
  const clientToken = import.meta.env.VITE_DD_CLIENT_TOKEN;
  if (applicationId && clientToken) {
    void import('@datadog/browser-rum').then(({ datadogRum }) => {
      datadogRum.init({
        applicationId,
        clientToken,
        site: 'datadoghq.eu',
        service: 'hemu-web',
        env: productionTest ? 'prod' : 'local',
        version: import.meta.env.VITE_DD_VERSION || '1.0.0',
        sessionSampleRate: 100,
        sessionReplaySampleRate: 0,
        trackResources: true,
        trackUserInteractions: true,
        trackLongTasks: true,
        defaultPrivacyLevel: 'mask',
        trackAnonymousUser: false,
        ...(productionTest && { sessionPersistence: 'memory' as const }),
        beforeSend(event) {
          if (productionTest) {
            event.view.url = 'https://hemu.krd/';
            delete event.view.referrer;
          }
          return true;
        },
      });
    }).catch(() => {
      console.warn('Datadog RUM unavailable');
    });
  }
}

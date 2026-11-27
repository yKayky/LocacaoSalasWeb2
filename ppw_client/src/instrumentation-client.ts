import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.NODE_ENV,
  tracesSampleRate: 0.01,
  sampleRate: 1.0,
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpBodies: [],
    urlQueryParams: false,
    httpHeaders: {
      request: false,
      response: false,
    },
  },
});

export const onRouterTransitionStart =
  Sentry.captureRouterTransitionStart;

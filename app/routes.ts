import { type RouteConfig, index, layout, route } from '@react-router/dev/routes'

export default [
  layout('routes/shell.tsx', [
    index('routes/home.tsx'),
    route('cards', 'routes/cards.tsx'),
    route('settings', 'routes/settings.tsx'),
  ]),
  route('streak', 'routes/streak.tsx'),
  route('login', 'routes/login.tsx'),
  route('login/verify', 'routes/login-verify.tsx'),
  route('logout', 'routes/logout.ts'),
  route('admin', 'routes/admin.tsx'),
  route('cards/:id', 'routes/card-detail.tsx'),
  route('review', 'routes/review.tsx'),
  route('review/check', 'routes/review-check.ts'),
  route('practice', 'routes/practice.tsx'),
  route('learn', 'routes/learn.tsx'),
  route('audio/:id', 'routes/audio.ts'),
  route('export/:format', 'routes/export.ts'),
  route('theme', 'routes/theme.ts'),
  route('locale', 'routes/locale.ts'),
  route('reminder', 'routes/reminder.ts'),
] satisfies RouteConfig

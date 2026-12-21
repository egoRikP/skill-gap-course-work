import { send } from '../api';

/** Коди, з якими сервер повертає зі сторінки Google (параметр google). */
const ERRORS: Record<string, string> = {
  cancelled: 'Вхід через Google скасовано.',
  'email-taken':
    'Цю пошту вже використовує наявний профіль. Увійдіть до нього й підключіть Google у профілі.',
  'account-taken': 'Не вдалося підключити: цей акаунт Google уже використовує інший користувач.',
  'already-linked': 'До вашого профілю вже підключено інший акаунт Google.',
  'link-email-taken': 'Не вдалося підключити: пошту цього Google використовує інший профіль.',
  failed: 'Не вдалося завершити вхід через Google. Спробуйте ще раз.',
};

export function googleError(params: URLSearchParams): string | undefined {
  const code = params.get('google');
  return code && Object.hasOwn(ERRORS, code) ? ERRORS[code] : undefined;
}

/** Переходить на сторінку Google; назад браузер повертає сервер. */
export async function openGoogle(
  path: 'login' | 'register' | 'link',
  body: { from: string } | { password: string },
): Promise<void> {
  const { url } = await send<{ url: string }>('POST', `/auth/google/${path}`, body);
  location.assign(url);
}

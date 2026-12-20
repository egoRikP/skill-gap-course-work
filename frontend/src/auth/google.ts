import { send } from '../api';

/** Коди, з якими сервер повертає зі сторінки Google (параметр google). */
const ERRORS: Record<string, string> = {
  cancelled: 'Вхід через Google скасовано.',
  'email-taken': 'Акаунт із таким email уже є. Увійдіть за паролем і підключіть Google у профілі.',
  'account-taken':
    'Не вдалося підключити: цей акаунт Google уже використовує інший користувач або у вас підключено інший.',
  failed: 'Не вдалося завершити вхід через Google. Спробуйте ще раз.',
};

export function googleError(params: URLSearchParams): string | undefined {
  const code = params.get('google');
  return code && Object.hasOwn(ERRORS, code) ? ERRORS[code] : undefined;
}

/** Переходить на сторінку Google; назад браузер повертає сервер. */
export async function openGoogle(path: 'login' | 'link', body?: { from: string }): Promise<void> {
  const { url } = await send<{ url: string }>('POST', `/auth/google/${path}`, body);
  location.assign(url);
}

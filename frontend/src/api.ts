export async function checkHealth(signal?: AbortSignal): Promise<void> {
  const response = await fetch('/api/health', { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);

  const body: unknown = await response.json();
  const isOk =
    typeof body === 'object' && body !== null && 'status' in body && body.status === 'ok';
  if (!isOk) throw new Error('Неочікувана відповідь сервера');
}
